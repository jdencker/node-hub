"""Monitoring-service tests over typed NodeClient domain responses."""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from app.clients.node_client import NodeClient
from app.db.tables import NodeDB, RawSensorReadingDB, SensorDB
from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.history import TrendBucket
from app.domain.nodes import (
    NodeDeviceSettings,
    NodeDeviceType,
    NodeInventory,
    NodeInventoryDevice,
    SensorAssignment,
)
from app.domain.readings import NodeReading
from app.domain.temperature import TemperatureUnit
from app.repositories.measurement_repository import MeasurementRepository
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.services.monitoring_service import MonitoringService

NOW = datetime(2026, 7, 20, 12, tzinfo=UTC)

pytestmark = pytest.mark.asyncio


def make_node(
    sensor_assignments: dict[SensorRole, str | None],
    *,
    ideal_temp_celsius: float | None = 25.0,
    ideal_ph: float | None = 7.0,
    ideal_temp_tolerance_celsius: float | None = None,
    ideal_ph_tolerance: float | None = None,
) -> NodeDB:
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
        ideal_temp_celsius=ideal_temp_celsius,
        ideal_ph=ideal_ph,
        ideal_temp_tolerance_celsius=ideal_temp_tolerance_celsius,
        ideal_ph_tolerance=ideal_ph_tolerance,
        sensors=sensors,
    )


def make_service(
    node: NodeDB,
    *,
    temperature_unit: TemperatureUnit = TemperatureUnit.fahrenheit,
) -> tuple[MonitoringService, Mock, Mock, Mock]:
    node_client = Mock(spec=NodeClient)

    node_repository = Mock(spec=NodeRepository)
    node_repository.require_node_by_name = AsyncMock(return_value=node)
    node_repository.get_sensor_assignments = AsyncMock(return_value={})

    measurement_repository = Mock(spec=MeasurementRepository)

    settings_repository = Mock(spec=SettingsRepository)
    settings_repository.get_temperature_unit = AsyncMock(return_value=temperature_unit)

    service = MonitoringService(
        node_client=node_client,
        node_repository=node_repository,
        measurement_repository=measurement_repository,
        settings_repository=settings_repository,
        default_temperature_unit=TemperatureUnit.fahrenheit,
    )

    return (
        service,
        node_client,
        measurement_repository,
        settings_repository,
    )


async def test_mismatched_reading_type_is_shown_as_error():
    node = make_node({SensorRole.rtd1: "SN-TEST"})
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-TEST",
                measurement_type=MeasurementType.ph,
                value=7.1,
                timestamp=NOW,
                status=StatusEnum.online,
            )
        ]
    )

    readings = await service.get_reading_records("test-node")

    assert len(readings) == 1
    assert readings[0].value is None
    assert readings[0].unit is TemperatureUnit.fahrenheit
    assert readings[0].status is StatusEnum.error


async def test_unmapped_live_reading_is_not_returned():
    node = make_node({SensorRole.rtd1: "SN-MAPPED"})
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-UNMAPPED",
                measurement_type=MeasurementType.temp,
                value=25.0,
                timestamp=NOW,
                status=StatusEnum.online,
            )
        ]
    )

    readings = await service.get_reading_records("test-node")

    assert readings == []


async def test_implausible_live_reading_is_shown_as_error():
    node = make_node({SensorRole.ph: "SN-PH"})
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                value=14.1,
                timestamp=NOW,
                status=StatusEnum.online,
            )
        ]
    )

    readings = await service.get_reading_records("test-node")

    assert len(readings) == 1
    assert readings[0].value is None
    assert readings[0].status is StatusEnum.error


async def test_snapshot_converts_temperature_and_delta_for_display():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD-1",
            SensorRole.rtd2: "SN-RTD-2",
            SensorRole.rtd3: None,
        }
    )
    service, node_client, _, settings_repository = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                value=7.2,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-1",
                measurement_type=MeasurementType.temp,
                value=25.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-2",
                measurement_type=MeasurementType.temp,
                value=27.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    snapshot = await service.get_current_node_snapshot("test-node")

    assert snapshot.ph == pytest.approx(7.2)
    assert snapshot.ph_diff == pytest.approx(0.2)
    assert snapshot.temp == pytest.approx(78.8)
    assert snapshot.temp_diff == pytest.approx(1.8)
    # Ideals without tolerances: deviations exist but have no verdict.
    assert snapshot.ph_within_tolerance is None
    assert snapshot.temp_within_tolerance is None
    assert snapshot.assignment_attention_count == 0
    assert snapshot.temperature_unit is TemperatureUnit.fahrenheit
    settings_repository.get_temperature_unit.assert_awaited_once_with(
        TemperatureUnit.fahrenheit,
    )


async def test_snapshot_counts_distinct_devices_without_a_local_assignment():
    node = make_node({SensorRole.rtd1: "SN-MAPPED"})
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-MAPPED",
                measurement_type=MeasurementType.temp,
                value=25.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-MOVED",
                measurement_type=MeasurementType.ph,
                value=7.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    snapshot = await service.get_current_node_snapshot("test-node")

    assert snapshot.assignment_attention_count == 1


async def test_snapshot_judges_exact_tolerance_boundaries_inclusively():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD-1",
        },
        # Both readings below sit exactly on their inclusive upper bounds.
        ideal_ph_tolerance=0.2,
        ideal_temp_tolerance_celsius=1.0,
    )
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                value=7.2,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-1",
                measurement_type=MeasurementType.temp,
                value=26.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    snapshot = await service.get_current_node_snapshot("test-node")

    assert snapshot.ph_diff == pytest.approx(0.2)
    assert snapshot.ph_within_tolerance is True
    assert snapshot.temp_diff == pytest.approx(1.8)
    assert snapshot.temp_within_tolerance is True


async def test_snapshot_does_not_round_an_outside_reading_into_tolerance():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD-1",
        },
        ideal_ph_tolerance=0.2,
        ideal_temp_tolerance_celsius=0.5,
    )
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                # Rounds to the displayed +0.20 but is outside ±0.20.
                value=7.204,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-1",
                measurement_type=MeasurementType.temp,
                # +0.51°C displays as +0.9°F, the same as ±0.5°C,
                # but the full-precision reading is outside the band.
                value=25.51,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    snapshot = await service.get_current_node_snapshot("test-node")

    assert snapshot.ph_diff == pytest.approx(0.2)
    assert snapshot.ph_within_tolerance is False
    assert snapshot.temp_diff == pytest.approx(0.9)
    assert snapshot.temp_within_tolerance is False


async def test_raw_live_readings_convert_only_temperature_values():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD",
        }
    )
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                value=7.1,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD",
                measurement_type=MeasurementType.temp,
                value=25.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    readings = await service.get_reading_records("test-node")
    readings_by_role = {reading.role: reading for reading in readings}

    assert readings_by_role[SensorRole.ph].value == pytest.approx(7.1)
    assert readings_by_role[SensorRole.ph].unit == "PH"
    assert readings_by_role[SensorRole.rtd1].value == pytest.approx(77.0)
    assert readings_by_role[SensorRole.rtd1].unit is TemperatureUnit.fahrenheit


async def test_all_readings_converts_each_temperature_slot():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-RTD-1",
            SensorRole.rtd2: "SN-RTD-2",
        }
    )
    service, node_client, _, _ = make_service(node)
    node_client.get_all_readings = AsyncMock(
        return_value=[
            NodeReading(
                serial_number="SN-PH",
                measurement_type=MeasurementType.ph,
                value=7.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-1",
                measurement_type=MeasurementType.temp,
                value=0.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
            NodeReading(
                serial_number="SN-RTD-2",
                measurement_type=MeasurementType.temp,
                value=25.0,
                timestamp=NOW,
                status=StatusEnum.online,
            ),
        ]
    )

    readings = await service.get_readings_all("test-node")

    assert readings.ph == pytest.approx(7.0)
    assert readings.rtd1 == pytest.approx(32.0)
    assert readings.rtd2 == pytest.approx(77.0)
    assert readings.rtd3 is None
    assert readings.temperature_unit is TemperatureUnit.fahrenheit


async def test_sensor_overview_uses_typed_inventory_and_infers_offline_slots():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: "SN-MISSING",
            SensorRole.rtd2: None,
            SensorRole.rtd3: None,
        }
    )
    service, node_client, _, _ = make_service(node)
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

    overview = await service.get_sensor_status_overview("test-node")

    assert overview.node_name == "test-node"
    assert overview.node_hostname == "test-node-server"
    assert overview.ph_sn == "SN-PH"
    assert overview.ph_status is StatusEnum.online
    assert overview.rtd1_sn == "SN-MISSING"
    assert overview.rtd1_status is StatusEnum.offline
    assert overview.rtd2_sn is None
    assert overview.rtd2_status is StatusEnum.offline
    assert overview.detected_devices == []
    assert overview.assignment_attention_count == 0


async def test_sensor_overview_classifies_detected_devices_and_open_roles():
    node = make_node(
        {
            SensorRole.ph: "SN-PH",
            SensorRole.rtd1: None,
            SensorRole.rtd2: "SN-RTD-2",
            SensorRole.rtd3: None,
        }
    )
    service, node_client, _, _ = make_service(node)
    node_repository = service._node_repository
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
                    serial_number="SN-MOVED",
                    device_type=NodeDeviceType.rtd,
                    status=StatusEnum.online,
                ),
            ),
        )
    )
    node_repository.get_sensor_assignments.return_value = {
        "SN-PH": SensorAssignment(
            serial_number="SN-PH",
            node_name="test-node",
            role=SensorRole.ph,
        ),
        "SN-MOVED": SensorAssignment(
            serial_number="SN-MOVED",
            node_name="A-Node",
            role=SensorRole.rtd1,
        ),
    }

    overview = await service.get_sensor_status_overview("test-node")

    assert overview.assignment_attention_count == 1
    detected = overview.detected_devices[0]
    assert detected.serial_number == "SN-MOVED"
    assert detected.assigned_node_name == "A-Node"
    assert detected.assigned_role is SensorRole.rtd1
    assert detected.available_roles == [
        SensorRole.rtd1,
        SensorRole.rtd3,
    ]


async def test_sensor_detail_maps_typed_device_settings_to_hub_response():
    node = make_node({SensorRole.rtd1: "SN-RTD"})
    service, node_client, _, _ = make_service(node)
    node_client.get_device_settings = AsyncMock(
        return_value=NodeDeviceSettings(
            serial_number="SN-RTD",
            device_type=NodeDeviceType.rtd,
            status=StatusEnum.online,
            current_value=25.0,
            unit=TemperatureUnit.celsius,
            continuous_polling_enabled=False,
            led_enabled=True,
            response_codes_enabled=False,
            rtd_data_logger_enabled=False,
            rtd_memory_has_stored_readings=False,
        )
    )

    settings = await service.get_sensor_detail(
        "test-node",
        SensorRole.rtd1,
    )

    assert settings is not None
    assert settings.serial_number == "SN-RTD"
    assert settings.device_type == "RTD"
    assert settings.status is StatusEnum.online
    assert settings.current_value == pytest.approx(77.0)
    assert settings.unit is TemperatureUnit.fahrenheit
    assert settings.continuous_polling_enabled is False
    assert settings.led_enabled is True
    assert settings.rtd_data_logger_enabled is False


async def test_unconfigured_sensor_detail_does_not_call_node():
    node = make_node({SensorRole.rtd1: None})
    service, node_client, _, _ = make_service(node)

    settings = await service.get_sensor_detail(
        "test-node",
        SensorRole.rtd1,
    )

    assert settings is None
    node_client.get_device_settings.assert_not_called()


async def test_missing_device_settings_returns_none():
    node = make_node({SensorRole.rtd1: "SN-MISSING"})
    service, node_client, _, _ = make_service(node)
    node_client.get_device_settings = AsyncMock(return_value=None)

    settings = await service.get_sensor_detail(
        "test-node",
        SensorRole.rtd1,
    )

    assert settings is None


async def test_trend_history_converts_bucket_ranges_from_stored_celsius():
    node = make_node({})
    service, _, measurement_repository, _ = make_service(node)
    measurement_repository.get_trend_buckets = AsyncMock(
        return_value=[
            TrendBucket(
                node_name=node.name,
                timestamp=NOW,
                ph_average=7.0,
                ph_minimum=6.9,
                ph_maximum=7.1,
                temp_average_celsius=25.0,
                temp_minimum_celsius=24.0,
                temp_maximum_celsius=26.0,
            )
        ]
    )

    history = await service.get_trend_history(24)

    assert history.hours == 24
    assert history.bucket_minutes == 5
    assert history.temperature_unit is TemperatureUnit.fahrenheit
    assert len(history.points) == 1
    assert history.points[0].ph.average == pytest.approx(7.0)
    assert history.points[0].ph.minimum == pytest.approx(6.9)
    assert history.points[0].temperature.average == pytest.approx(77.0)
    assert history.points[0].temperature.minimum == pytest.approx(75.2)
    assert history.points[0].temperature.maximum == pytest.approx(78.8)
    measurement_repository.get_trend_buckets.assert_awaited_once_with(24, 5)


async def test_raw_history_labels_ph_and_converts_stored_temperature():
    node = make_node({})
    service, _, measurement_repository, _ = make_service(node)
    measurement_repository.get_raw_readings_since = AsyncMock(
        return_value=[
            (
                RawSensorReadingDB(
                    id=uuid4(),
                    node_id=node.id,
                    sensor_id=uuid4(),
                    role=SensorRole.rtd1,
                    serial_number="SN-RTD",
                    value=25.0,
                    timestamp=NOW,
                    status=StatusEnum.online,
                ),
                node.name,
            ),
            (
                RawSensorReadingDB(
                    id=uuid4(),
                    node_id=node.id,
                    sensor_id=uuid4(),
                    role=SensorRole.ph,
                    serial_number="SN-PH",
                    value=7.1,
                    timestamp=NOW,
                    status=StatusEnum.online,
                ),
                node.name,
            ),
        ]
    )

    readings = await service.get_raw_readings_since(24)
    readings_by_role = {reading.role: reading for reading in readings}

    assert readings_by_role[SensorRole.rtd1].value == pytest.approx(77.0)
    assert readings_by_role[SensorRole.rtd1].unit is TemperatureUnit.fahrenheit
    assert readings_by_role[SensorRole.ph].value == pytest.approx(7.1)
    assert readings_by_role[SensorRole.ph].unit == "PH"
