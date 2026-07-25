"""Configuration-service tests for global Hub settings and unit conversion."""

from unittest.mock import AsyncMock, Mock, call
from uuid import uuid4

import pytest

from app.db.tables import NodeDB, SensorDB
from app.domain.enums import AppSettingKey, SensorRole
from app.domain.exceptions import (
    InvalidIdealTemperatureError,
    ToleranceRequiresIdealError,
)
from app.domain.temperature import TemperatureUnit
from app.repositories.node_repository import NodeRepository
from app.schemas.config import AppSettingsUpdate, NodeConfigUpdate, SensorConfigUpdate
from app.services.config_service import ConfigService

pytestmark = pytest.mark.asyncio


class FakeSettingsRepository:
    """In-memory representation of the persisted Hub setting rows."""

    def __init__(self):
        self.values: dict[str, str] = {}

    async def get_int(self, key: str, default: int) -> int:
        raw_value = self.values.get(key)

        if raw_value is None:
            return default

        try:
            return int(raw_value)
        except ValueError:
            return default

    async def get_enum(self, key, enum_type, default):
        raw_value = self.values.get(key)

        if raw_value is None:
            return default

        try:
            return enum_type(raw_value)
        except ValueError:
            return default

    async def get_temperature_unit(self, default):
        return await self.get_enum(
            AppSettingKey.temperature_unit,
            TemperatureUnit,
            default,
        )

    async def set(self, key: str, value: str) -> None:
        self.values[key] = value


def make_node(
    *,
    ideal_temp_celsius: float | None = 25.0,
    ideal_temp_tolerance_celsius: float | None = None,
    ideal_ph_tolerance: float | None = None,
) -> NodeDB:
    node_id = uuid4()

    return NodeDB(
        id=node_id,
        name="test-node",
        network_address="node.test:8000",
        ideal_temp_celsius=ideal_temp_celsius,
        ideal_ph=7.0,
        ideal_temp_tolerance_celsius=ideal_temp_tolerance_celsius,
        ideal_ph_tolerance=ideal_ph_tolerance,
        sensors=[
            SensorDB(
                id=uuid4(),
                node_id=node_id,
                role=SensorRole.rtd1,
                serial_number="SN-RTD",
            )
        ],
    )


def make_service(
    node: NodeDB,
) -> tuple[ConfigService, Mock, FakeSettingsRepository]:
    node_repository = Mock(spec=NodeRepository)
    node_repository.get_all_nodes = AsyncMock(return_value=[node])
    node_repository.require_node_by_name = AsyncMock(return_value=node)
    node_repository.update_node = AsyncMock()
    node_repository.update_sensor_serial = AsyncMock()
    node_repository.update_sensor_serials = AsyncMock()

    settings_repository = FakeSettingsRepository()

    service = ConfigService(
        node_repository=node_repository,
        settings_repository=settings_repository,
        default_flash_seconds=5,
        default_temperature_unit=TemperatureUnit.fahrenheit,
        default_chart_history_hours=72,
    )

    return service, node_repository, settings_repository


async def test_app_settings_use_configured_defaults_when_database_is_empty():
    service, _, _ = make_service(make_node())

    settings = await service.get_app_settings()

    assert settings.flash_seconds == 5
    assert settings.temperature_unit is TemperatureUnit.fahrenheit
    assert settings.chart_history_hours == 72


async def test_app_setting_updates_are_persisted_and_returned():
    service, _, settings_repository = make_service(make_node())

    settings = await service.update_app_settings(
        AppSettingsUpdate(
            flash_seconds=8,
            temperature_unit=TemperatureUnit.celsius,
            chart_history_hours=168,
        )
    )

    assert settings.flash_seconds == 8
    assert settings.temperature_unit is TemperatureUnit.celsius
    assert settings.chart_history_hours == 168
    assert settings_repository.values == {
        AppSettingKey.flash_seconds: "8",
        AppSettingKey.temperature_unit: "C",
        AppSettingKey.chart_history_hours: "168",
    }


async def test_flash_only_update_still_returns_complete_settings():
    service, _, _ = make_service(make_node())

    settings = await service.update_app_settings(AppSettingsUpdate(flash_seconds=12))

    assert settings.flash_seconds == 12
    assert settings.temperature_unit is TemperatureUnit.fahrenheit
    assert settings.chart_history_hours == 72


@pytest.mark.parametrize(
    ("temperature_unit", "ideal_temp", "expected_celsius"),
    [
        (TemperatureUnit.celsius, 25.0, 25.0),
        (TemperatureUnit.fahrenheit, 77.0, 25.0),
    ],
)
async def test_ideal_temperature_is_normalized_before_persistence(
    temperature_unit,
    ideal_temp,
    expected_celsius,
):
    service, node_repository, settings_repository = make_service(make_node())
    settings_repository.values[AppSettingKey.temperature_unit] = temperature_unit.value

    response = await service.update_node(
        "test-node",
        NodeConfigUpdate(ideal_temp=ideal_temp),
    )

    assert node_repository.update_node.await_args == call(
        "test-node",
        {"ideal_temp_celsius": pytest.approx(expected_celsius)},
    )
    assert response.ideal_temp == pytest.approx(ideal_temp)
    assert response.temperature_unit is temperature_unit


async def test_ideal_temperature_can_be_cleared():
    service, node_repository, _ = make_service(make_node())

    await service.update_node(
        "test-node",
        NodeConfigUpdate(ideal_temp=None),
    )

    node_repository.update_node.assert_awaited_once_with(
        "test-node",
        {"ideal_temp_celsius": None},
    )


@pytest.mark.parametrize(
    ("temperature_unit", "ideal_temp", "expected_message"),
    [
        (
            TemperatureUnit.celsius,
            850.1,
            "Ideal temperature must be between -200°C and 850°C.",
        ),
        (
            TemperatureUnit.fahrenheit,
            -328.1,
            "Ideal temperature must be between -328°F and 1562°F.",
        ),
    ],
)
async def test_ideal_temperature_is_validated_in_the_global_unit(
    temperature_unit,
    ideal_temp,
    expected_message,
):
    service, node_repository, settings_repository = make_service(make_node())
    settings_repository.values[AppSettingKey.temperature_unit] = temperature_unit.value

    with pytest.raises(InvalidIdealTemperatureError) as error:
        await service.update_node(
            "test-node",
            NodeConfigUpdate(ideal_temp=ideal_temp),
        )

    assert str(error.value) == expected_message
    node_repository.update_node.assert_not_awaited()


async def test_node_config_converts_stored_celsius_to_global_unit():
    service, _, settings_repository = make_service(make_node(ideal_temp_celsius=25.0))
    settings_repository.values[AppSettingKey.temperature_unit] = "F"

    node = await service.get_node("test-node")

    assert node.ideal_temp == pytest.approx(77.0)
    assert node.temperature_unit is TemperatureUnit.fahrenheit


async def test_node_config_rounds_targets_only_at_the_api_boundary():
    ideal_celsius = (180.0 - 32) * 5 / 9
    tolerance_celsius = 5.0 * 5 / 9
    stored_node = make_node(
        ideal_temp_celsius=ideal_celsius,
        ideal_temp_tolerance_celsius=tolerance_celsius,
    )
    service, _, settings_repository = make_service(stored_node)
    settings_repository.values[AppSettingKey.temperature_unit] = "C"

    node = await service.get_node("test-node")

    assert node.ideal_temp == 82.22
    assert node.ideal_temp_tolerance == 2.78
    assert stored_node.ideal_temp_celsius == ideal_celsius
    assert stored_node.ideal_temp_tolerance_celsius == tolerance_celsius


async def test_temperature_tolerance_is_stored_as_a_celsius_delta():
    service, node_repository, settings_repository = make_service(make_node())
    settings_repository.values[AppSettingKey.temperature_unit] = "F"

    await service.update_node(
        "test-node",
        NodeConfigUpdate(ideal_temp_tolerance=3.0),
    )

    # A ±3°F distance is ±1.67°C — deltas scale by 5/9 without the 32° offset.
    node_repository.update_node.assert_awaited_once_with(
        "test-node",
        {"ideal_temp_tolerance_celsius": pytest.approx(3 * 5 / 9)},
    )


async def test_node_config_serves_the_tolerance_in_the_global_unit():
    service, _, settings_repository = make_service(
        make_node(ideal_temp_tolerance_celsius=3 * 5 / 9, ideal_ph_tolerance=0.3)
    )
    settings_repository.values[AppSettingKey.temperature_unit] = "F"

    node = await service.get_node("test-node")

    assert node.ideal_temp_tolerance == pytest.approx(3.0)
    assert node.ideal_ph_tolerance == pytest.approx(0.3)


async def test_tolerance_without_a_stored_ideal_is_rejected():
    service, node_repository, _ = make_service(make_node(ideal_temp_celsius=None))

    with pytest.raises(ToleranceRequiresIdealError) as error:
        await service.update_node(
            "test-node",
            NodeConfigUpdate(ideal_temp_tolerance=2.0),
        )

    assert (
        str(error.value)
        == "Set an ideal temperature before setting a temperature tolerance."
    )
    node_repository.update_node.assert_not_awaited()


async def test_tolerance_alongside_a_cleared_ideal_is_rejected():
    service, node_repository, _ = make_service(make_node())

    with pytest.raises(ToleranceRequiresIdealError):
        await service.update_node(
            "test-node",
            NodeConfigUpdate(ideal_ph=None, ideal_ph_tolerance=0.3),
        )

    node_repository.update_node.assert_not_awaited()


async def test_clearing_an_ideal_drops_its_stored_tolerance():
    service, node_repository, _ = make_service(
        make_node(ideal_temp_tolerance_celsius=1.0)
    )

    await service.update_node(
        "test-node",
        NodeConfigUpdate(ideal_temp=None),
    )

    node_repository.update_node.assert_awaited_once_with(
        "test-node",
        {"ideal_temp_celsius": None, "ideal_temp_tolerance_celsius": None},
    )


async def test_individual_sensor_assignment_can_be_cleared():
    node = make_node()
    service, node_repository, _ = make_service(node)

    await service.update_sensor(
        "test-node",
        SensorRole.rtd1,
        SensorConfigUpdate(serial_number=None),
    )

    node_repository.update_sensor_serial.assert_awaited_once_with(
        "test-node",
        SensorRole.rtd1,
        None,
    )


async def test_all_sensor_assignments_are_cleared_atomically():
    node = make_node()
    service, node_repository, _ = make_service(node)

    async def clear_assignments(node_name, assignments):
        assert node_name == "test-node"

        for sensor in node.sensors:
            sensor.serial_number = assignments[sensor.role]

    node_repository.update_sensor_serials.side_effect = clear_assignments

    response = await service.clear_sensor_assignments("test-node")

    node_repository.update_sensor_serials.assert_awaited_once_with(
        "test-node",
        {SensorRole.rtd1: None},
    )
    assert response.network_address == "node.test:8000"
    assert response.ideal_temp == pytest.approx(77.0)
    assert response.ideal_ph == pytest.approx(7.0)
    assert response.sensors[0].serial_number is None
    assert response.sensors[0].configured is False
