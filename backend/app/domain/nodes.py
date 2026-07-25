from dataclasses import dataclass
from enum import StrEnum
from typing import Literal

from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.temperature import TemperatureUnit


class NodeDeviceType(StrEnum):
    rtd = "RTD"
    ph = "PH"
    unknown = "UNK"

    @property
    def measurement_type(self) -> MeasurementType | None:
        if self is NodeDeviceType.rtd:
            return MeasurementType.temp

        if self is NodeDeviceType.ph:
            return MeasurementType.ph

        return None


@dataclass(frozen=True, slots=True)
class NodeInventoryDevice:
    serial_number: str
    device_type: NodeDeviceType
    status: StatusEnum


@dataclass(frozen=True, slots=True)
class NodeInventory:
    hostname: str
    devices: tuple[NodeInventoryDevice, ...]


@dataclass(frozen=True, slots=True)
class SensorAssignment:
    serial_number: str
    node_name: str
    role: SensorRole


@dataclass(frozen=True, slots=True)
class NodeDeviceSettings:
    serial_number: str
    device_type: NodeDeviceType
    status: StatusEnum
    current_value: float | None
    unit: TemperatureUnit | Literal["PH"]
    continuous_polling_enabled: bool
    led_enabled: bool
    response_codes_enabled: bool
    rtd_data_logger_enabled: bool | None
    rtd_memory_has_stored_readings: bool | None


@dataclass(frozen=True, slots=True)
class NodeActionResult:
    status: Literal["success"]
    message: str
