import logging
from datetime import UTC, datetime
from math import isclose

from app.clients.node_client import NodeClient, NodeRef
from app.db.tables import NodeDB
from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.history import trend_bucket_minutes
from app.domain.nodes import NodeDeviceType
from app.domain.readings import (
    NodeReading,
    ReadingIssue,
    average_temp,
    describe_reading_issue,
    diagnose_reading,
    display_unit,
    display_value,
)
from app.domain.temperature import Temperature, TemperatureUnit
from app.repositories.measurement_repository import MeasurementRepository
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.schemas.monitoring import (
    CurrentNodeSnapshot,
    DetectedDevice,
    MeasurementSummary,
    NodeReadingsAll,
    NodeSensorStatus,
    NodeTrendPoint,
    RawSensorReading,
    SensorSettings,
    TrendHistory,
)

logger = logging.getLogger(__name__)

RTD_ROLE_ORDER = (
    SensorRole.rtd1,
    SensorRole.rtd2,
    SensorRole.rtd3,
)


def _is_within_tolerance(
    actual: float,
    ideal: float,
    tolerance: float,
) -> bool:
    """Compare full-precision values while keeping inclusive float boundaries."""

    distance = abs(actual - ideal)
    return distance < tolerance or isclose(
        distance,
        tolerance,
        rel_tol=1e-9,
        abs_tol=1e-9,
    )


class MonitoringService:
    """Read-side use-cases for the node fleet. Knows nothing about HTTP.

    Nodes report by device serial; the hub's database owns the serial→role
    mapping. Every method here therefore does the same two things: fetch
    serial-keyed data from the node, then translate it into role-keyed hub
    vocabulary using the node's sensor configuration.
    """

    def __init__(
        self,
        node_client: NodeClient,
        node_repository: NodeRepository,
        measurement_repository: MeasurementRepository,
        settings_repository: SettingsRepository,
        *,
        default_temperature_unit: TemperatureUnit,
    ):
        self._node_client = node_client
        self._measurement_repository = measurement_repository
        self._node_repository = node_repository
        self._settings_repository = settings_repository
        self._default_temperature_unit = default_temperature_unit

    # ------------------------------ helpers ------------------------------ #

    @staticmethod
    def _node_ref(node: NodeDB) -> NodeRef:
        return NodeRef.for_configured_node(
            name=node.name,
            address=node.network_address,
        )

    @staticmethod
    def _role_maps(
        node: NodeDB,
    ) -> tuple[
        dict[SensorRole, str | None],
        dict[str, SensorRole],
    ]:
        """The hub's authoritative mapping for one node, both directions.

        Returns (serial_by_role, role_by_serial). Sensors with no serial
        assigned appear only in serial_by_role, with value None.
        """
        serial_by_role = {sensor.role: sensor.serial_number for sensor in node.sensors}
        role_by_serial = {
            sensor.serial_number: sensor.role
            for sensor in node.sensors
            if sensor.serial_number is not None
        }
        return serial_by_role, role_by_serial

    async def _get_temperature_unit(self) -> TemperatureUnit:
        return await self._settings_repository.get_temperature_unit(
            self._default_temperature_unit
        )

    def _values_by_role(
        self,
        node: NodeDB,
        records: list[NodeReading],
    ) -> tuple[dict[SensorRole, float | None], list[datetime]]:
        """Translate serial-keyed reading records into {role: value}."""
        _, role_by_serial = self._role_maps(node)
        values: dict[SensorRole, float | None] = {}
        timestamps: list[datetime] = []
        for record in records:
            role = role_by_serial.get(record.serial_number)
            issue = diagnose_reading(role, record)
            if issue is not None:
                logger.warning(
                    "%s: %s — ignored",
                    node.name,
                    describe_reading_issue(issue, record, role),
                )
                if issue is not ReadingIssue.implausible_value:
                    continue
            # An implausible value is a read artifact — keep the slot but
            # treat it as "no reading" rather than displaying nonsense.
            value = None if issue is ReadingIssue.implausible_value else record.value
            values[role] = value
            timestamps.append(record.timestamp)
        return values, timestamps

    @staticmethod
    def _newest(timestamps: list[datetime]) -> datetime:
        if timestamps:
            return max(timestamps)
        return datetime.now(UTC)

    # ----------------------------- live views ----------------------------- #

    async def get_current_node_snapshot(self, node_name: str) -> CurrentNodeSnapshot:
        node = await self._node_repository.require_node_by_name(node_name)
        records = await self._node_client.get_all_readings(self._node_ref(node))
        _, role_by_serial = self._role_maps(node)
        assignment_attention_count = len(
            {
                record.serial_number
                for record in records
                if record.serial_number not in role_by_serial
            }
        )
        values, timestamps = self._values_by_role(node, records)
        temperature_unit = await self._get_temperature_unit()

        ph = values.get(SensorRole.ph)
        temp_celsius = average_temp(
            [
                values.get(SensorRole.rtd1),
                values.get(SensorRole.rtd2),
                values.get(SensorRole.rtd3),
            ]
        )

        # Tolerance is a domain verdict, so compare full-precision values.
        # The rounded differences below are presentation values only. Bounds
        # remain inclusive (with a tiny allowance for binary float noise).
        ph_diff = None
        ph_within_tolerance = None
        if ph is not None and node.ideal_ph is not None:
            ph_diff = round(ph - node.ideal_ph, 2)
            if node.ideal_ph_tolerance is not None:
                ph_within_tolerance = _is_within_tolerance(
                    ph,
                    node.ideal_ph,
                    node.ideal_ph_tolerance,
                )

        display_temp = None
        temp_diff = None
        temp_within_tolerance = None

        if temp_celsius is not None:
            actual_temp = Temperature(celsius=temp_celsius)
            display_temp = display_value(
                MeasurementType.temp,
                temp_celsius,
                temperature_unit,
            )

            if node.ideal_temp_celsius is not None:
                ideal_temp = Temperature(celsius=node.ideal_temp_celsius)
                delta = actual_temp.compute_delta_actual_ideal(
                    ideal_temp,
                    temperature_unit,
                )
                temp_diff = round(delta, 1)
                if node.ideal_temp_tolerance_celsius is not None:
                    temp_within_tolerance = _is_within_tolerance(
                        temp_celsius,
                        node.ideal_temp_celsius,
                        node.ideal_temp_tolerance_celsius,
                    )

        return CurrentNodeSnapshot(
            node_name=node.name,
            timestamp=self._newest(timestamps),
            ph=display_value(
                MeasurementType.ph,
                ph,
                temperature_unit,
            ),
            ph_diff=ph_diff,
            temp=display_temp,
            temp_diff=temp_diff,
            ph_within_tolerance=ph_within_tolerance,
            temp_within_tolerance=temp_within_tolerance,
            temperature_unit=temperature_unit,
            assignment_attention_count=assignment_attention_count,
        )

    async def get_reading_records(self, node_name: str) -> list[RawSensorReading]:
        node = await self._node_repository.require_node_by_name(node_name)
        records = await self._node_client.get_all_readings(self._node_ref(node))
        temperature_unit = await self._get_temperature_unit()
        _, role_by_serial = self._role_maps(node)

        readings = []
        for record in records:
            role = role_by_serial.get(record.serial_number)
            issue = diagnose_reading(role, record)
            if issue is ReadingIssue.unmapped_serial:
                logger.warning(
                    "%s: %s — skipped",
                    node.name,
                    describe_reading_issue(issue, record, role),
                )
                continue

            value, status = record.value, record.status
            if issue is not None:
                logger.warning(
                    "%s: %s — shown as ERROR",
                    node.name,
                    describe_reading_issue(issue, record, role),
                )
                value, status = None, StatusEnum.error

            readings.append(
                RawSensorReading(
                    node_name=node.name,
                    role=role,
                    serial_number=record.serial_number,
                    type=role.measurement_type,
                    value=display_value(
                        role.measurement_type,
                        value,
                        temperature_unit,
                    ),
                    unit=display_unit(role.measurement_type, temperature_unit),
                    timestamp=record.timestamp,
                    status=status,
                )
            )
        return readings

    async def get_readings_all(self, node_name: str) -> NodeReadingsAll:
        node = await self._node_repository.require_node_by_name(node_name)
        records = await self._node_client.get_all_readings(self._node_ref(node))
        temperature_unit = await self._get_temperature_unit()
        values, timestamps = self._values_by_role(node, records)

        def rtd(role: SensorRole) -> float | None:
            return display_value(
                role.measurement_type,
                values.get(role),
                temperature_unit,
            )

        return NodeReadingsAll(
            node_name=node.name,
            timestamp=self._newest(timestamps),
            ph=display_value(
                MeasurementType.ph,
                values.get(SensorRole.ph),
                temperature_unit,
            ),
            rtd1=rtd(SensorRole.rtd1),
            rtd2=rtd(SensorRole.rtd2),
            rtd3=rtd(SensorRole.rtd3),
            temperature_unit=temperature_unit,
        )

    async def get_sensor_status_overview(self, node_name: str) -> NodeSensorStatus:
        node = await self._node_repository.require_node_by_name(node_name)
        node_ref = self._node_ref(node)
        inventory = await self._node_client.get_inventory(node_ref)
        serial_by_role, role_by_serial = self._role_maps(node)
        ownership_by_serial = await self._node_repository.get_sensor_assignments(
            {device.serial_number for device in inventory.devices}
        )

        status_by_serial = {
            device.serial_number: device.status for device in inventory.devices
        }

        def slot(role: SensorRole) -> tuple[str | None, StatusEnum]:
            """Return the mapped serial and its live status.

            An empty slot, or a mapped serial absent from the bus, is OFFLINE.
            """
            serial = serial_by_role.get(role)

            if serial is None:
                return None, StatusEnum.offline

            status = status_by_serial.get(serial, StatusEnum.offline)
            return serial, status

        ph_sn, ph_status = slot(SensorRole.ph)
        rtd1_sn, rtd1_status = slot(SensorRole.rtd1)
        rtd2_sn, rtd2_status = slot(SensorRole.rtd2)
        rtd3_sn, rtd3_status = slot(SensorRole.rtd3)

        unassigned_roles = {
            role
            for role, serial_number in serial_by_role.items()
            if serial_number is None
        }

        def available_roles(device_type: NodeDeviceType) -> list[SensorRole]:
            if device_type is NodeDeviceType.ph:
                return [SensorRole.ph] if SensorRole.ph in unassigned_roles else []
            if device_type is NodeDeviceType.rtd:
                return [role for role in RTD_ROLE_ORDER if role in unassigned_roles]
            return []

        detected_devices = []
        for device in inventory.devices:
            if device.serial_number in role_by_serial:
                continue

            owner = ownership_by_serial.get(device.serial_number)
            detected_devices.append(
                DetectedDevice(
                    serial_number=device.serial_number,
                    device_type=device.device_type,
                    status=device.status,
                    assigned_node_name=owner.node_name if owner else None,
                    assigned_role=owner.role if owner else None,
                    available_roles=available_roles(device.device_type),
                )
            )

        return NodeSensorStatus(
            node_name=node.name,
            node_ip=node_ref.address,
            node_hostname=inventory.hostname,
            ph_sn=ph_sn,
            ph_status=ph_status,
            rtd1_sn=rtd1_sn,
            rtd1_status=rtd1_status,
            rtd2_sn=rtd2_sn,
            rtd2_status=rtd2_status,
            rtd3_sn=rtd3_sn,
            rtd3_status=rtd3_status,
            detected_devices=detected_devices,
            assignment_attention_count=len(detected_devices),
        )

    async def get_sensor_detail(
        self, node_name: str, role: SensorRole
    ) -> SensorSettings | None:
        node = await self._node_repository.require_node_by_name(node_name)
        serial_by_role, _ = self._role_maps(node)
        serial = serial_by_role.get(role)
        if serial is None:
            return None

        settings = await self._node_client.get_device_settings(
            self._node_ref(node),
            serial,
        )

        if settings is None:
            return None

        temperature_unit = await self._get_temperature_unit()
        # UNK devices never get here: the node client rejects settings
        # payloads for them, so measurement_type is always PH or TEMPERATURE.
        measurement_type = settings.device_type.measurement_type

        return SensorSettings(
            serial_number=settings.serial_number,
            device_type=settings.device_type,
            status=settings.status,
            current_value=display_value(
                measurement_type,
                settings.current_value,
                temperature_unit,
            ),
            unit=display_unit(measurement_type, temperature_unit),
            continuous_polling_enabled=settings.continuous_polling_enabled,
            led_enabled=settings.led_enabled,
            response_codes_enabled=settings.response_codes_enabled,
            rtd_data_logger_enabled=settings.rtd_data_logger_enabled,
            rtd_memory_has_stored_readings=settings.rtd_memory_has_stored_readings,
        )

    # ---------------------------- history views ---------------------------- #

    async def get_trend_history(self, hours: int) -> TrendHistory:
        bucket_minutes = trend_bucket_minutes(hours)
        buckets = await self._measurement_repository.get_trend_buckets(
            hours,
            bucket_minutes,
        )
        temperature_unit = await self._get_temperature_unit()

        return TrendHistory(
            hours=hours,
            bucket_minutes=bucket_minutes,
            temperature_unit=temperature_unit,
            points=[
                NodeTrendPoint(
                    node_name=bucket.node_name,
                    timestamp=bucket.timestamp,
                    ph=self._summary(
                        bucket.ph_average,
                        bucket.ph_minimum,
                        bucket.ph_maximum,
                        MeasurementType.ph,
                        temperature_unit,
                    ),
                    temperature=self._summary(
                        bucket.temp_average_celsius,
                        bucket.temp_minimum_celsius,
                        bucket.temp_maximum_celsius,
                        MeasurementType.temp,
                        temperature_unit,
                    ),
                )
                for bucket in buckets
            ],
        )

    @staticmethod
    def _summary(
        average: float | None,
        minimum: float | None,
        maximum: float | None,
        measurement_type: MeasurementType,
        temperature_unit: TemperatureUnit,
    ) -> MeasurementSummary | None:
        if average is None or minimum is None or maximum is None:
            return None

        return MeasurementSummary(
            average=display_value(measurement_type, average, temperature_unit),
            minimum=display_value(measurement_type, minimum, temperature_unit),
            maximum=display_value(measurement_type, maximum, temperature_unit),
        )

    async def get_raw_readings_since(self, hours: int) -> list[RawSensorReading]:
        rows = await self._measurement_repository.get_raw_readings_since(hours)
        temperature_unit = await self._get_temperature_unit()

        return [
            RawSensorReading(
                node_name=name,
                role=reading.role,
                serial_number=reading.serial_number,
                type=reading.role.measurement_type,
                value=display_value(
                    reading.role.measurement_type,
                    reading.value,
                    temperature_unit,
                ),
                unit=display_unit(
                    reading.role.measurement_type,
                    temperature_unit,
                ),
                timestamp=reading.timestamp,
                status=reading.status,
            )
            for reading, name in rows
        ]
