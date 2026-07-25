from app.db.tables import NodeDB
from app.domain.enums import AppSettingKey, SensorRole
from app.domain.targets import (
    TargetState,
    TargetUpdate,
    resolve_target_update,
    target_display_value,
    temperature_ideal_to_celsius,
    temperature_tolerance_to_celsius,
)
from app.domain.temperature import (
    Temperature,
    TemperatureUnit,
    temperature_delta_as_unit,
)
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.schemas.config import (
    AppSettings,
    AppSettingsUpdate,
    NodeConfig,
    NodeConfigUpdate,
    SensorConfig,
    SensorConfigUpdate,
)


class ConfigService:
    """Node/sensor config — DB-backed, always available."""

    def __init__(
        self,
        node_repository: NodeRepository,
        settings_repository: SettingsRepository,
        *,
        default_flash_seconds: int,
        default_temperature_unit: TemperatureUnit,
        default_chart_history_hours: int,
    ):
        self._node_repository = node_repository
        self._settings_repository = settings_repository
        self._default_flash_seconds = default_flash_seconds
        self._default_temperature_unit = default_temperature_unit
        self._default_chart_history_hours = default_chart_history_hours

    # --------------------------- app settings --------------------------- #

    async def _get_temperature_unit(self) -> TemperatureUnit:
        return await self._settings_repository.get_temperature_unit(
            self._default_temperature_unit
        )

    async def get_app_settings(self) -> AppSettings:
        flash_seconds = await self._settings_repository.get_int(
            AppSettingKey.flash_seconds,
            self._default_flash_seconds,
        )
        temperature_unit = await self._get_temperature_unit()
        chart_history_hours = await self._settings_repository.get_int(
            AppSettingKey.chart_history_hours,
            self._default_chart_history_hours,
        )

        return AppSettings(
            flash_seconds=flash_seconds,
            temperature_unit=temperature_unit,
            chart_history_hours=chart_history_hours,
        )

    async def update_app_settings(self, body: AppSettingsUpdate) -> AppSettings:
        if body.flash_seconds is not None:
            await self._settings_repository.set(
                AppSettingKey.flash_seconds,
                str(body.flash_seconds),
            )

        if body.temperature_unit is not None:
            await self._settings_repository.set(
                AppSettingKey.temperature_unit,
                body.temperature_unit.value,
            )

        if body.chart_history_hours is not None:
            await self._settings_repository.set(
                AppSettingKey.chart_history_hours,
                str(body.chart_history_hours),
            )

        return await self.get_app_settings()

    # ---------------------------- fleet config --------------------------- #

    async def get_nodes(self) -> list[NodeConfig]:
        nodes = await self._node_repository.get_all_nodes()
        temperature_unit = await self._get_temperature_unit()
        return [self._to_config(node, temperature_unit) for node in nodes]

    async def get_node(self, node_name: str) -> NodeConfig:
        node = await self._node_repository.require_node_by_name(node_name)
        temperature_unit = await self._get_temperature_unit()
        return self._to_config(node, temperature_unit)

    async def update_node(
        self,
        node_name: str,
        body: NodeConfigUpdate,
    ) -> NodeConfig:
        patch = body.model_dump(exclude_unset=True)
        node = await self._node_repository.require_node_by_name(node_name)
        temperature_unit = await self._get_temperature_unit()

        temperature_update = resolve_target_update(
            "temperature",
            TargetState(
                ideal=node.ideal_temp_celsius,
                tolerance=node.ideal_temp_tolerance_celsius,
            ),
            TargetUpdate(
                ideal_provided="ideal_temp" in patch,
                ideal=temperature_ideal_to_celsius(
                    patch.pop("ideal_temp", None),
                    temperature_unit,
                ),
                tolerance_provided="ideal_temp_tolerance" in patch,
                tolerance=temperature_tolerance_to_celsius(
                    patch.pop("ideal_temp_tolerance", None),
                    temperature_unit,
                ),
            ),
        )
        ph_update = resolve_target_update(
            "pH",
            TargetState(
                ideal=node.ideal_ph,
                tolerance=node.ideal_ph_tolerance,
            ),
            TargetUpdate(
                ideal_provided="ideal_ph" in patch,
                ideal=patch.pop("ideal_ph", None),
                tolerance_provided="ideal_ph_tolerance" in patch,
                tolerance=patch.pop("ideal_ph_tolerance", None),
            ),
        )

        if temperature_update.ideal_changed:
            patch["ideal_temp_celsius"] = temperature_update.ideal
        if temperature_update.tolerance_changed:
            patch["ideal_temp_tolerance_celsius"] = temperature_update.tolerance
        if ph_update.ideal_changed:
            patch["ideal_ph"] = ph_update.ideal
        if ph_update.tolerance_changed:
            patch["ideal_ph_tolerance"] = ph_update.tolerance

        await self._node_repository.update_node(node_name, patch)
        return await self.get_node(node_name)

    async def update_sensor(
        self,
        node_name: str,
        role: SensorRole,
        body: SensorConfigUpdate,
    ) -> NodeConfig:
        await self._node_repository.update_sensor_serial(
            node_name,
            role,
            body.serial_number,
        )
        return await self.get_node(node_name)

    async def clear_sensor_assignments(
        self,
        node_name: str,
    ) -> NodeConfig:
        """Unassign every sensor while preserving the permanent node config."""

        node = await self._node_repository.require_node_by_name(node_name)
        await self._node_repository.update_sensor_serials(
            node.name,
            {sensor.role: None for sensor in node.sensors},
        )
        return await self.get_node(node.name)

    @staticmethod
    def _to_config(
        node: NodeDB,
        temperature_unit: TemperatureUnit,
    ) -> NodeConfig:
        sensors = [
            SensorConfig(
                role=sensor.role,
                serial_number=sensor.serial_number,
                type=sensor.role.measurement_type,
                configured=sensor.serial_number is not None,
            )
            for sensor in node.sensors
        ]

        ideal_temp = (
            Temperature(celsius=node.ideal_temp_celsius).as_unit(temperature_unit)
            if node.ideal_temp_celsius is not None
            else None
        )
        ideal_temp_tolerance = (
            temperature_delta_as_unit(
                node.ideal_temp_tolerance_celsius,
                temperature_unit,
            )
            if node.ideal_temp_tolerance_celsius is not None
            else None
        )

        return NodeConfig(
            name=node.name,
            network_address=node.network_address,
            ideal_temp=target_display_value(ideal_temp),
            ideal_ph=target_display_value(node.ideal_ph),
            ideal_temp_tolerance=target_display_value(ideal_temp_tolerance),
            ideal_ph_tolerance=target_display_value(node.ideal_ph_tolerance),
            temperature_unit=temperature_unit,
            configured=node.network_address is not None,
            sensors=sensors,
        )
