from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from app.clients.node_client import NodeClient
from app.db.tables import NodeDB, NodeReportDB, RawSensorReadingDB, SensorDB
from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.readings import NodeReading
from app.repositories.measurement_repository import MeasurementRepository
from app.repositories.node_repository import NodeRepository
from app.services.recording_service import RecordingService

NOW = datetime(2026, 7, 19, 12, tzinfo=UTC)

pytestmark = pytest.mark.asyncio


def make_node(
    sensor_assignments: dict[SensorRole, str | None],
) -> NodeDB:
    node_id = uuid4()
    sensors = [
        SensorDB(
            id=uuid4(),
            node_id=node_id,
            serial_number=serial_number,
            role=role,
        )
        for role, serial_number in sensor_assignments.items()
    ]
    return NodeDB(
        id=node_id,
        name="test-node",
        network_address="node.test:8000",
        sensors=sensors,
    )


def make_reading(
    serial_number: str,
    measurement_type: MeasurementType,
    value: float | None,
) -> NodeReading:
    return NodeReading(
        serial_number=serial_number,
        measurement_type=measurement_type,
        value=value,
        timestamp=NOW,
        status=StatusEnum.online,
    )


def make_service(
    readings: list[NodeReading],
    *,
    nodes: list[NodeDB] | None = None,
) -> tuple[RecordingService, AsyncMock, AsyncMock]:
    node_client = Mock(spec=NodeClient)
    node_client.get_all_readings = AsyncMock(return_value=readings)

    node_repository = Mock(spec=NodeRepository)
    node_repository.get_all_nodes = AsyncMock(return_value=nodes or [])

    measurement_repository = Mock(spec=MeasurementRepository)
    measurement_repository.insert_rows = AsyncMock()

    service = RecordingService(
        node_client=node_client,
        node_repository=node_repository,
        measurement_repository=measurement_repository,
    )
    return (
        service,
        node_client.get_all_readings,
        measurement_repository.insert_rows,
    )


async def test_mismatched_type_is_recorded_as_error_and_excluded_from_report():
    node = make_node({SensorRole.rtd1: "SN-TEST"})
    service, _, _ = make_service([make_reading("SN-TEST", MeasurementType.ph, 7.1)])

    batch = await service.collect_node_measurements(node)

    assert len(batch.raw_readings) == 1
    assert batch.raw_readings[0].value is None
    assert batch.raw_readings[0].status is StatusEnum.error
    assert batch.report.temp_celsius is None


async def test_unmapped_reading_is_not_persisted_or_aggregated():
    node = make_node({SensorRole.rtd1: "SN-MAPPED"})
    service, _, _ = make_service(
        [make_reading("SN-UNMAPPED", MeasurementType.temp, 25.0)]
    )

    batch = await service.collect_node_measurements(node)

    assert batch.raw_readings == []
    assert batch.report.temp_celsius is None


async def test_implausible_reading_is_recorded_as_error():
    node = make_node({SensorRole.ph: "SN-PH"})
    service, _, _ = make_service([make_reading("SN-PH", MeasurementType.ph, 14.1)])

    batch = await service.collect_node_measurements(node)

    assert len(batch.raw_readings) == 1
    assert batch.raw_readings[0].value is None
    assert batch.raw_readings[0].status is StatusEnum.error
    assert batch.report.ph is None


async def test_one_poll_builds_raw_rows_and_the_aggregated_report():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD-1",
            SensorRole.rtd2: "SN-RTD-2",
            SensorRole.rtd3: "SN-RTD-3",
        }
    )
    service, get_all_readings, _ = make_service(
        [
            make_reading("SN-PH", MeasurementType.ph, 7.1),
            make_reading("SN-RTD-1", MeasurementType.temp, 24.0),
            make_reading("SN-RTD-2", MeasurementType.temp, 26.0),
            make_reading("SN-RTD-3", MeasurementType.ph, 7.0),
        ]
    )

    batch = await service.collect_node_measurements(node)

    get_all_readings.assert_awaited_once()
    assert len(batch.raw_readings) == 4
    assert batch.report.ph == pytest.approx(7.1)
    assert batch.report.temp_celsius == pytest.approx(25.0)


async def test_recording_persists_both_grains_in_one_repository_call():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD",
        }
    )
    service, get_all_readings, insert_rows = make_service(
        [
            make_reading("SN-PH", MeasurementType.ph, 7.1),
            make_reading("SN-RTD", MeasurementType.temp, 25.0),
        ],
        nodes=[node],
    )

    await service.record_all_measurements()

    get_all_readings.assert_awaited_once()
    insert_rows.assert_awaited_once()
    persisted_rows = insert_rows.await_args.args[0]
    assert len(persisted_rows) == 3
    assert sum(isinstance(row, RawSensorReadingDB) for row in persisted_rows) == 2
    assert sum(isinstance(row, NodeReportDB) for row in persisted_rows) == 1
