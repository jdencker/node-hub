import logging

from app.clients.node_client import NodeClient, NodeRef
from app.db.tables import NodeDB
from app.domain.enums import (
    AppSettingKey,
    AutoconfigureSkipReason,
    MeasurementType,
    SensorRole,
)
from app.domain.exceptions import (
    SensorAssignmentConflictError,
    SensorNotFoundError,
)
from app.domain.nodes import NodeDeviceType
from app.domain.readings import display_unit, display_value
from app.domain.temperature import TemperatureUnit
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.schemas.control import (
    AutoconfigureResponse,
    AutoconfigureSkippedDevice,
    FlashSensorResponse,
    NodeActionResponse,
    SensorAssignmentRequest,
    SensorAssignmentResponse,
    SensorRecoveryResponse,
)

logger = logging.getLogger(__name__)

RTD_ROLE_ORDER = (
    SensorRole.rtd1,
    SensorRole.rtd2,
    SensorRole.rtd3,
)


class ControlService:
    """Hardware-control use cases for the node fleet.

    Nodes address devices by serial number. The Hub owns the mapping between
    physical device serials and logical sensor roles.
    """

    def __init__(
        self,
        node_client: NodeClient,
        node_repository: NodeRepository,
        settings_repository: SettingsRepository,
        *,
        default_flash_seconds: int,
        default_temperature_unit: TemperatureUnit,
    ):
        self._node_client = node_client
        self._node_repository = node_repository
        self._settings_repository = settings_repository
        self._default_flash_seconds = default_flash_seconds
        self._default_temperature_unit = default_temperature_unit

    @staticmethod
    def _node_ref(node: NodeDB) -> NodeRef:
        return NodeRef.for_configured_node(
            name=node.name,
            address=node.network_address,
        )

    @staticmethod
    def _require_serial(node: NodeDB, role: SensorRole) -> str:
        """Return the serial assigned to a role or raise if it is unconfigured."""

        for sensor in node.sensors:
            if sensor.role is role and sensor.serial_number is not None:
                return sensor.serial_number

        raise SensorNotFoundError(node.name, role)

    async def reboot_node(self, node_name: str) -> NodeActionResponse:
        """Reboot a node host as a last-resort recovery action."""

        node = await self._node_repository.require_node_by_name(node_name)
        result = await self._node_client.reboot_node(self._node_ref(node))

        return NodeActionResponse(
            status=result.status,
            message=result.message,
        )

    async def flash_sensor_led(
        self,
        node_name: str,
        role: SensorRole,
    ) -> FlashSensorResponse:
        """Blink a sensor's LED so it can be physically identified."""

        node = await self._node_repository.require_node_by_name(node_name)
        serial_number = self._require_serial(node, role)

        seconds = await self._settings_repository.get_int(
            AppSettingKey.flash_seconds,
            self._default_flash_seconds,
        )

        result = await self._node_client.flash_led_device(
            self._node_ref(node),
            serial_number,
            seconds,
        )

        return FlashSensorResponse(
            status=result.status,
            message=result.message,
            role=role,
            serial_number=serial_number,
            seconds=seconds,
        )

    async def reset_sensor(
        self,
        node_name: str,
        role: SensorRole,
    ) -> SensorRecoveryResponse:
        """Recover a device and return the fresh reading that proves recovery."""

        node = await self._node_repository.require_node_by_name(node_name)
        serial_number = self._require_serial(node, role)

        reading = await self._node_client.recover_device(
            self._node_ref(node),
            serial_number,
        )

        # Only temperature display depends on the hub-wide unit setting; skip
        # the settings lookup for everything else.
        temperature_unit = self._default_temperature_unit
        if reading.measurement_type is MeasurementType.temp:
            temperature_unit = await self._settings_repository.get_temperature_unit(
                self._default_temperature_unit
            )

        return SensorRecoveryResponse(
            role=role,
            serial_number=reading.serial_number,
            type=reading.measurement_type,
            value=display_value(
                reading.measurement_type,
                reading.value,
                temperature_unit,
            ),
            unit=display_unit(reading.measurement_type, temperature_unit),
            timestamp=reading.timestamp,
            status=reading.status,
        )

    async def assign_sensor(
        self,
        node_name: str,
        body: SensorAssignmentRequest,
    ) -> SensorAssignmentResponse:
        """Assign a detected device, optionally moving its Hub ownership."""

        node = await self._node_repository.require_node_by_name(node_name)
        inventory = await self._node_client.get_inventory(self._node_ref(node))
        device = next(
            (
                candidate
                for candidate in inventory.devices
                if candidate.serial_number == body.serial_number
            ),
            None,
        )
        if device is None:
            raise SensorAssignmentConflictError(
                f"Sensor '{body.serial_number}' is not currently detected on "
                f"{node.name}. Refresh the inventory and try again."
            )

        if device.device_type.measurement_type is not body.role.measurement_type:
            raise SensorAssignmentConflictError(
                f"{device.device_type.value} sensor '{body.serial_number}' "
                f"cannot be assigned to {body.role.value}."
            )

        destination_sensor = next(
            (sensor for sensor in node.sensors if sensor.role is body.role),
            None,
        )
        if destination_sensor is None:
            raise SensorNotFoundError(node.name, body.role)
        if destination_sensor.serial_number not in {
            None,
            body.serial_number,
        }:
            raise SensorAssignmentConflictError(
                f"{node.name} / {body.role.value} is assigned to sensor "
                f"'{destination_sensor.serial_number}'. Unassign that role "
                "before assigning another sensor."
            )

        previous = await self._node_repository.assign_sensor_to_role(
            serial_number=body.serial_number,
            destination_node_name=node.name,
            destination_role=body.role,
            move_existing=body.move_existing,
        )

        logger.info(
            "%s: assigned %s to %s%s",
            node.name,
            body.serial_number,
            body.role.value,
            (
                f" from {previous.node_name} / {previous.role.value}"
                if previous is not None
                else ""
            ),
        )

        return SensorAssignmentResponse(
            node_name=node.name,
            role=body.role,
            serial_number=body.serial_number,
            moved_from_node=previous.node_name if previous else None,
            moved_from_role=previous.role if previous else None,
        )

    async def autoconfigure_node(
        self,
        node_name: str,
    ) -> AutoconfigureResponse:
        """Assign unmapped devices to available Hub sensor-role slots."""

        node = await self._node_repository.require_node_by_name(node_name)
        inventory = await self._node_client.get_inventory(self._node_ref(node))
        ownership_by_serial = await self._node_repository.get_sensor_assignments(
            {device.serial_number for device in inventory.devices}
        )

        mapped_serial_numbers = {
            sensor.serial_number
            for sensor in node.sensors
            if sensor.serial_number is not None
        }

        unassigned_roles = {
            sensor.role for sensor in node.sensors if sensor.serial_number is None
        }

        free_ph_slots = [SensorRole.ph] if SensorRole.ph in unassigned_roles else []

        free_rtd_slots = [role for role in RTD_ROLE_ORDER if role in unassigned_roles]

        serial_by_role = {sensor.role: sensor.serial_number for sensor in node.sensors}
        assignments: dict[SensorRole, str] = {}
        skipped: list[AutoconfigureSkippedDevice] = []
        seen_inventory_serials: set[str] = set()

        for device in inventory.devices:
            serial_number = device.serial_number

            if serial_number in seen_inventory_serials:
                skipped.append(
                    AutoconfigureSkippedDevice(
                        serial_number=serial_number,
                        device_type=device.device_type,
                        reason=(AutoconfigureSkipReason.duplicate_inventory_entry),
                        message=(
                            f"Sensor '{serial_number}' appears more than once in "
                            "the node inventory and was only considered once."
                        ),
                    )
                )
                continue

            seen_inventory_serials.add(serial_number)

            owner = ownership_by_serial.get(serial_number)
            if serial_number in mapped_serial_numbers or (
                owner is not None and owner.node_name.casefold() == node.name.casefold()
            ):
                continue

            if owner is not None:
                skipped.append(
                    AutoconfigureSkippedDevice(
                        serial_number=serial_number,
                        device_type=device.device_type,
                        reason=AutoconfigureSkipReason.assigned_elsewhere,
                        message=(
                            f"Sensor '{serial_number}' was detected on "
                            f"{node.name} but is assigned to "
                            f"{owner.node_name} / {owner.role.value}. "
                            "Move or unassign it first."
                        ),
                    )
                )
                continue

            if device.device_type is NodeDeviceType.ph:
                if not free_ph_slots:
                    assigned_serial = serial_by_role.get(SensorRole.ph)
                    assignment_detail = (
                        f" to '{assigned_serial}'" if assigned_serial else ""
                    )
                    skipped.append(
                        AutoconfigureSkippedDevice(
                            serial_number=serial_number,
                            device_type=device.device_type,
                            reason=AutoconfigureSkipReason.role_occupied,
                            message=(
                                f"PH sensor '{serial_number}' was not assigned "
                                f"because the PH role is assigned{assignment_detail}. "
                                "Unassign the current PH sensor first."
                            ),
                        )
                    )
                    continue

                role = free_ph_slots.pop(0)

            elif device.device_type is NodeDeviceType.rtd:
                if not free_rtd_slots:
                    skipped.append(
                        AutoconfigureSkippedDevice(
                            serial_number=serial_number,
                            device_type=device.device_type,
                            reason=AutoconfigureSkipReason.role_occupied,
                            message=(
                                f"RTD sensor '{serial_number}' was not assigned "
                                "because all RTD roles are assigned. Unassign an "
                                "RTD role first."
                            ),
                        )
                    )
                    continue

                role = free_rtd_slots.pop(0)

            else:
                skipped.append(
                    AutoconfigureSkippedDevice(
                        serial_number=serial_number,
                        device_type=device.device_type,
                        reason=(AutoconfigureSkipReason.unsupported_device_type),
                        message=(
                            f"Sensor '{serial_number}' reports unsupported device "
                            f"type '{device.device_type.value}' and was not assigned."
                        ),
                    )
                )
                continue

            assignments[role] = serial_number
            mapped_serial_numbers.add(serial_number)

        if assignments:
            await self._node_repository.update_sensor_serials(
                node.name,
                assignments,
            )

        for role, serial_number in assignments.items():
            logger.info(
                "%s: assigned %s to %s",
                node.name,
                serial_number,
                role.value,
            )

        return AutoconfigureResponse(
            node_name=node.name,
            assigned={
                role.value: serial_number for role, serial_number in assignments.items()
            },
            skipped=skipped,
            connected_device_count=len(seen_inventory_serials),
        )
