"""Control-service tests over typed NodeClient domain responses."""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from app.clients.node_client import NodeClient, NodeRef
from app.db.tables import NodeDB, SensorDB
from app.domain.enums import (
    AppSettingKey,
    AutoconfigureSkipReason,
    MeasurementType,
    SensorRole,
    StatusEnum,
)
from app.domain.exceptions import (
    NodeNotConfiguredError,
    SensorAssignmentConflictError,
    SensorNotFoundError,
    SensorSerialConflictError,
)
from app.domain.nodes import (
    NodeActionResult,
    NodeDeviceType,
    NodeInventory,
    NodeInventoryDevice,
    SensorAssignment,
)
from app.domain.readings import NodeReading
from app.domain.temperature import TemperatureUnit
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.schemas.control import SensorAssignmentRequest
from app.services.control_service import ControlService

NOW = datetime(2026, 7, 20, 12, tzinfo=UTC)

pytestmark = pytest.mark.asyncio


def make_node(sensor_assignments: dict[SensorRole, str | None]) -> NodeDB:
    node_id = uuid4()
    sensors = [
        SensorDB(
            id=uuid4(),
            node_id=node_id,
            role=role,
            serial_number=serial_number,
        )
        for role, serial_number in sensor_assignments.items()
    ]

    return NodeDB(
        id=node_id,
        name="test-node",
        network_address="node.test:8000",
        sensors=sensors,
    )


def make_service(node: NodeDB) -> tuple[ControlService, Mock, Mock, Mock]:
    node_client = Mock(spec=NodeClient)

    node_repository = Mock(spec=NodeRepository)
    node_repository.require_node_by_name = AsyncMock(return_value=node)
    node_repository.update_sensor_serial = AsyncMock()
    node_repository.update_sensor_serials = AsyncMock()
    node_repository.get_sensor_assignments = AsyncMock(return_value={})
    node_repository.assign_sensor_to_role = AsyncMock(return_value=None)

    settings_repository = Mock(spec=SettingsRepository)
    settings_repository.get_int = AsyncMock(return_value=5)
    settings_repository.get_temperature_unit = AsyncMock(
        return_value=TemperatureUnit.fahrenheit
    )

    service = ControlService(
        node_client=node_client,
        node_repository=node_repository,
        settings_repository=settings_repository,
        default_flash_seconds=5,
        default_temperature_unit=TemperatureUnit.fahrenheit,
    )

    return service, node_client, node_repository, settings_repository


async def test_reboot_node_returns_typed_action_response():
    node = make_node({})
    service, node_client, _, _ = make_service(node)
    node_client.reboot_node = AsyncMock(
        return_value=NodeActionResult(
            status="success",
            message="Reboot scheduled",
        )
    )

    response = await service.reboot_node("test-node")

    assert response.status == "success"
    assert response.message == "Reboot scheduled"
    node_client.reboot_node.assert_awaited_once_with(
        NodeRef(name="test-node", address="node.test:8000")
    )


async def test_live_action_rejects_an_unconfigured_node():
    node = make_node({})
    node.network_address = None
    service, node_client, _, _ = make_service(node)
    node_client.reboot_node = AsyncMock()

    with pytest.raises(NodeNotConfiguredError):
        await service.reboot_node("test-node")

    node_client.reboot_node.assert_not_awaited()


async def test_flash_sensor_led_adds_hub_role_information():
    node = make_node({SensorRole.rtd1: "SN-RTD"})
    service, node_client, _, settings_repository = make_service(node)
    settings_repository.get_int = AsyncMock(return_value=8)
    node_client.flash_led_device = AsyncMock(
        return_value=NodeActionResult(
            status="success",
            message="LED flash scheduled",
        )
    )

    response = await service.flash_sensor_led("test-node", SensorRole.rtd1)

    assert response.status == "success"
    assert response.message == "LED flash scheduled"
    assert response.role is SensorRole.rtd1
    assert response.serial_number == "SN-RTD"
    assert response.seconds == 8

    settings_repository.get_int.assert_awaited_once_with(
        AppSettingKey.flash_seconds,
        5,
    )

    node_client.flash_led_device.assert_awaited_once_with(
        NodeRef(name="test-node", address="node.test:8000"),
        "SN-RTD",
        8,
    )


async def test_reset_temperature_sensor_converts_recovery_reading_for_display():
    node = make_node({SensorRole.rtd1: "SN-RTD"})
    service, node_client, _, settings_repository = make_service(node)
    node_client.recover_device = AsyncMock(
        return_value=NodeReading(
            serial_number="SN-RTD",
            measurement_type=MeasurementType.temp,
            value=25.0,
            timestamp=NOW,
            status=StatusEnum.online,
        )
    )

    response = await service.reset_sensor("test-node", SensorRole.rtd1)

    assert response.role is SensorRole.rtd1
    assert response.serial_number == "SN-RTD"
    assert response.type is MeasurementType.temp
    assert response.value == pytest.approx(77.0)
    assert response.unit is TemperatureUnit.fahrenheit
    assert response.timestamp == NOW
    assert response.status is StatusEnum.online
    settings_repository.get_temperature_unit.assert_awaited_once_with(
        TemperatureUnit.fahrenheit,
    )


async def test_reset_ph_sensor_preserves_reading_and_labels_unit():
    node = make_node({SensorRole.ph: "SN-PH"})
    service, node_client, _, settings_repository = make_service(node)
    node_client.recover_device = AsyncMock(
        return_value=NodeReading(
            serial_number="SN-PH",
            measurement_type=MeasurementType.ph,
            value=7.1,
            timestamp=NOW,
            status=StatusEnum.online,
        )
    )

    response = await service.reset_sensor("test-node", SensorRole.ph)

    assert response.role is SensorRole.ph
    assert response.value == pytest.approx(7.1)
    assert response.unit == "PH"
    settings_repository.get_temperature_unit.assert_not_awaited()


async def test_sensor_action_requires_a_configured_serial_number():
    node = make_node({SensorRole.rtd1: None})
    service, _, _, _ = make_service(node)

    with pytest.raises(SensorNotFoundError):
        await service.reset_sensor("test-node", SensorRole.rtd1)


async def test_manual_assignment_validates_inventory_and_assigns_an_open_role():
    node = make_node({SensorRole.rtd1: None})
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-RTD",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
            ),
        )
    )

    response = await service.assign_sensor(
        "test-node",
        SensorAssignmentRequest(
            serial_number="SN-RTD",
            role=SensorRole.rtd1,
        ),
    )

    assert response.node_name == "test-node"
    assert response.role is SensorRole.rtd1
    assert response.serial_number == "SN-RTD"
    assert response.moved_from_node is None
    node_repository.assign_sensor_to_role.assert_awaited_once_with(
        serial_number="SN-RTD",
        destination_node_name="test-node",
        destination_role=SensorRole.rtd1,
        move_existing=False,
    )


async def test_manual_assignment_reports_an_atomic_cross_node_move():
    node = make_node({SensorRole.ph: None})
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-PH",
                    device_type=NodeDeviceType.ph,
                    status=StatusEnum.online,
                ),
            ),
        )
    )
    node_repository.assign_sensor_to_role.return_value = SensorAssignment(
        serial_number="SN-PH",
        node_name="A-Node",
        role=SensorRole.ph,
    )

    response = await service.assign_sensor(
        "test-node",
        SensorAssignmentRequest(
            serial_number="SN-PH",
            role=SensorRole.ph,
            move_existing=True,
        ),
    )

    assert response.moved_from_node == "A-Node"
    assert response.moved_from_role is SensorRole.ph


async def test_manual_assignment_rejects_a_device_type_role_mismatch():
    node = make_node({SensorRole.ph: None})
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-RTD",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
            ),
        )
    )

    with pytest.raises(SensorAssignmentConflictError) as error:
        await service.assign_sensor(
            "test-node",
            SensorAssignmentRequest(
                serial_number="SN-RTD",
                role=SensorRole.ph,
            ),
        )

    assert "cannot be assigned to PH" in str(error.value)
    node_repository.assign_sensor_to_role.assert_not_awaited()


async def test_autoconfigure_assigns_available_roles_and_skips_the_rest():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: None,
            SensorRole.rtd2: None,
            SensorRole.rtd3: None,
        }
    )
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-PH",
                    device_type=NodeDeviceType.ph,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-RTD-A",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-RTD-B",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-RTD-C",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-RTD-D",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-UNKNOWN",
                    device_type=NodeDeviceType.unknown,
                    status=StatusEnum.error,
                ),
            ),
        )
    )

    response = await service.autoconfigure_node("test-node")

    assert response.node_name == "test-node"
    assert response.assigned == {
        "RTD1": "SN-RTD-A",
        "RTD2": "SN-RTD-B",
        "RTD3": "SN-RTD-C",
    }
    assert [device.model_dump(mode="json") for device in response.skipped] == [
        {
            "serial_number": "SN-RTD-D",
            "device_type": "RTD",
            "reason": "ROLE_OCCUPIED",
            "message": (
                "RTD sensor 'SN-RTD-D' was not assigned because all RTD roles "
                "are assigned. Unassign an RTD role first."
            ),
        },
        {
            "serial_number": "SN-UNKNOWN",
            "device_type": "UNK",
            "reason": "UNSUPPORTED_DEVICE_TYPE",
            "message": (
                "Sensor 'SN-UNKNOWN' reports unsupported device type 'UNK' "
                "and was not assigned."
            ),
        },
    ]
    node_repository.update_sensor_serials.assert_awaited_once_with(
        "test-node",
        {
            SensorRole.rtd1: "SN-RTD-A",
            SensorRole.rtd2: "SN-RTD-B",
            SensorRole.rtd3: "SN-RTD-C",
        },
    )
    node_repository.update_sensor_serial.assert_not_awaited()


async def test_autoconfigure_explains_an_occupied_ph_role():
    node = make_node({SensorRole.ph: "SN-PH-OLD"})
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-PH-NEW",
                    device_type=NodeDeviceType.ph,
                    status=StatusEnum.online,
                ),
            ),
        )
    )

    response = await service.autoconfigure_node("test-node")

    assert response.assigned == {}
    assert len(response.skipped) == 1
    skipped = response.skipped[0]
    assert skipped.serial_number == "SN-PH-NEW"
    assert skipped.reason is AutoconfigureSkipReason.role_occupied
    assert skipped.message == (
        "PH sensor 'SN-PH-NEW' was not assigned because the PH role is assigned "
        "to 'SN-PH-OLD'. Unassign the current PH sensor first."
    )
    node_repository.update_sensor_serials.assert_not_awaited()


async def test_autoconfigure_reports_a_duplicate_inventory_entry():
    node = make_node(
        {
            SensorRole.rtd1: None,
            SensorRole.rtd2: None,
        }
    )
    service, node_client, node_repository, _ = make_service(node)
    duplicate_device = NodeInventoryDevice(
        serial_number="SN-RTD",
        device_type=NodeDeviceType.rtd,
        status=StatusEnum.online,
    )
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(duplicate_device, duplicate_device),
        )
    )

    response = await service.autoconfigure_node("test-node")

    assert response.assigned == {"RTD1": "SN-RTD"}
    assert len(response.skipped) == 1
    assert (
        response.skipped[0].reason is AutoconfigureSkipReason.duplicate_inventory_entry
    )
    node_repository.update_sensor_serials.assert_awaited_once_with(
        "test-node",
        {SensorRole.rtd1: "SN-RTD"},
    )


async def test_autoconfigure_uses_one_atomic_repository_write():
    node = make_node(
        {
            SensorRole.rtd1: None,
            SensorRole.rtd2: None,
        }
    )
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-RTD-A",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
                NodeInventoryDevice(
                    serial_number="SN-RTD-B",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
            ),
        )
    )
    node_repository.update_sensor_serials.side_effect = SensorSerialConflictError(
        "SN-RTD-B"
    )

    with pytest.raises(SensorSerialConflictError):
        await service.autoconfigure_node("test-node")

    node_repository.update_sensor_serials.assert_awaited_once_with(
        "test-node",
        {
            SensorRole.rtd1: "SN-RTD-A",
            SensorRole.rtd2: "SN-RTD-B",
        },
    )
    node_repository.update_sensor_serial.assert_not_awaited()


async def test_autoconfigure_skips_a_sensor_assigned_to_another_node():
    node = make_node({SensorRole.rtd1: None})
    service, node_client, node_repository, _ = make_service(node)
    node_client.get_inventory = AsyncMock(
        return_value=NodeInventory(
            hostname="test-node-server",
            devices=(
                NodeInventoryDevice(
                    serial_number="SN-MOVED",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
            ),
        )
    )
    node_repository.get_sensor_assignments.return_value = {
        "SN-MOVED": SensorAssignment(
            serial_number="SN-MOVED",
            node_name="A-Node",
            role=SensorRole.rtd1,
        )
    }

    response = await service.autoconfigure_node("test-node")

    assert response.assigned == {}
    assert response.connected_device_count == 1
    assert response.skipped[0].reason is AutoconfigureSkipReason.assigned_elsewhere
    assert response.skipped[0].message == (
        "Sensor 'SN-MOVED' was detected on test-node but is assigned to "
        "A-Node / RTD1. Move or unassign it first."
    )
    node_repository.update_sensor_serials.assert_not_awaited()
