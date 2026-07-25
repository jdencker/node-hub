from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock
from uuid import uuid4

import pytest
from sqlalchemy.exc import IntegrityError

from app.db.session import DatabaseSessionManager
from app.db.tables import NodeDB, SensorDB
from app.domain.enums import SensorRole
from app.domain.exceptions import SensorSerialConflictError
from app.repositories.node_repository import NodeRepository

pytestmark = pytest.mark.asyncio


@pytest.fixture
def repository_context():
    node_id = uuid4()
    sensors = [
        SensorDB(
            id=uuid4(),
            node_id=node_id,
            role=SensorRole.rtd1,
            serial_number=None,
        ),
        SensorDB(
            id=uuid4(),
            node_id=node_id,
            role=SensorRole.rtd2,
            serial_number=None,
        ),
    ]
    node = NodeDB(
        id=node_id,
        name="test-node",
        network_address="node.test:8000",
        sensors=sensors,
    )

    ownership_result = Mock()
    ownership_result.all.return_value = []

    transaction = MagicMock()
    transaction.__aenter__ = AsyncMock()
    transaction.__aexit__ = AsyncMock(return_value=False)

    session = Mock()
    session.begin = Mock(return_value=transaction)
    session.scalar = AsyncMock(return_value=node)
    session.execute = AsyncMock(return_value=ownership_result)
    session.flush = AsyncMock()

    session_context = MagicMock()
    session_context.__aenter__ = AsyncMock(return_value=session)
    session_context.__aexit__ = AsyncMock(return_value=False)

    db_session_manager = Mock(spec=DatabaseSessionManager)
    db_session_manager.session_factory = Mock(return_value=session_context)

    return SimpleNamespace(
        repository=NodeRepository(db_session_manager),
        node=node,
        sensors=sensors,
        ownership_result=ownership_result,
        session=session,
        session_context=session_context,
        transaction=transaction,
        db_session_manager=db_session_manager,
    )


async def test_batch_sensor_update_uses_one_transaction(repository_context):
    context = repository_context

    await context.repository.update_sensor_serials(
        "test-node",
        {
            SensorRole.rtd1: "SN-A",
            SensorRole.rtd2: "SN-B",
        },
    )

    assert context.sensors[0].serial_number == "SN-A"
    assert context.sensors[1].serial_number == "SN-B"
    context.db_session_manager.session_factory.assert_called_once_with()
    context.session.begin.assert_called_once_with()
    context.session.flush.assert_awaited_once_with()


async def test_batch_sensor_update_reports_existing_owner(repository_context):
    context = repository_context
    context.ownership_result.all.return_value = [
        (
            "SN-A",
            "other-node",
            SensorRole.ph,
        )
    ]

    with pytest.raises(SensorSerialConflictError) as error:
        await context.repository.update_sensor_serials(
            "test-node",
            {SensorRole.rtd1: "SN-A"},
        )

    assert str(error.value) == (
        "Sensor 'SN-A' is assigned to other-node / PH. "
        "Unassign it there before moving it."
    )
    assert context.sensors[0].serial_number is None
    context.session.flush.assert_not_awaited()


async def test_integrity_failure_exits_the_transaction_with_an_error(
    repository_context,
):
    context = repository_context
    context.session.flush.side_effect = IntegrityError(
        "UPDATE sensors",
        {},
        Exception("duplicate serial"),
    )

    with pytest.raises(SensorSerialConflictError) as error:
        await context.repository.update_sensor_serials(
            "test-node",
            {
                SensorRole.rtd1: "SN-A",
                SensorRole.rtd2: "SN-B",
            },
        )

    assert "assigned concurrently" in str(error.value)
    exit_exception_type = context.transaction.__aexit__.await_args.args[0]
    assert exit_exception_type is IntegrityError


async def test_single_sensor_update_uses_the_atomic_batch_path():
    repository = NodeRepository(Mock(spec=DatabaseSessionManager))
    repository.update_sensor_serials = AsyncMock()

    await repository.update_sensor_serial(
        "test-node",
        SensorRole.ph,
        None,
    )

    repository.update_sensor_serials.assert_awaited_once_with(
        "test-node",
        {SensorRole.ph: None},
    )


async def test_assignment_lookup_returns_structured_global_owners(
    repository_context,
):
    context = repository_context
    context.ownership_result.all.return_value = [
        ("SN-A", "A-Node", SensorRole.rtd1),
    ]

    assignments = await context.repository.get_sensor_assignments(
        {"SN-A", "SN-UNASSIGNED"}
    )

    assert assignments["SN-A"].node_name == "A-Node"
    assert assignments["SN-A"].role is SensorRole.rtd1


async def test_cross_role_move_releases_and_assigns_in_one_transaction(
    repository_context,
):
    context = repository_context
    source_sensor, destination_sensor = context.sensors
    source_sensor.serial_number = "SN-MOVED"
    context.session.scalar.side_effect = [
        context.node,
        destination_sensor,
    ]
    context.ownership_result.one_or_none.return_value = (
        source_sensor,
        "A-Node",
    )

    previous = await context.repository.assign_sensor_to_role(
        serial_number="SN-MOVED",
        destination_node_name="test-node",
        destination_role=SensorRole.rtd2,
        move_existing=True,
    )

    assert previous is not None
    assert previous.node_name == "A-Node"
    assert previous.role is SensorRole.rtd1
    assert source_sensor.serial_number is None
    assert destination_sensor.serial_number == "SN-MOVED"
    assert context.session.flush.await_count == 2


async def test_cross_role_move_requires_explicit_permission(
    repository_context,
):
    context = repository_context
    source_sensor, destination_sensor = context.sensors
    source_sensor.serial_number = "SN-MOVED"
    context.session.scalar.side_effect = [
        context.node,
        destination_sensor,
    ]
    context.ownership_result.one_or_none.return_value = (
        source_sensor,
        "A-Node",
    )

    with pytest.raises(SensorSerialConflictError):
        await context.repository.assign_sensor_to_role(
            serial_number="SN-MOVED",
            destination_node_name="test-node",
            destination_role=SensorRole.rtd2,
            move_existing=False,
        )

    assert source_sensor.serial_number == "SN-MOVED"
    assert destination_sensor.serial_number is None
    context.session.flush.assert_not_awaited()
