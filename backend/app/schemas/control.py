from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.domain.enums import (
    AutoconfigureSkipReason,
    MeasurementType,
    SensorRole,
    StatusEnum,
)
from app.domain.nodes import NodeDeviceType
from app.domain.temperature import TemperatureUnit


class ControlResponse(BaseModel):
    """Base class for responses exposed by the Hub control API."""

    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )


class NodeActionResponse(ControlResponse):
    status: Literal["success"]
    message: str = Field(min_length=1)


class FlashSensorResponse(NodeActionResponse):
    role: SensorRole
    serial_number: str = Field(min_length=1)
    seconds: int = Field(ge=1, le=60)


class SensorRecoveryResponse(ControlResponse):
    role: SensorRole
    serial_number: str = Field(min_length=1)
    type: MeasurementType | None
    value: float | None
    unit: TemperatureUnit | Literal["PH"] | None
    timestamp: AwareDatetime
    status: StatusEnum


class AutoconfigureSkippedDevice(ControlResponse):
    serial_number: str = Field(min_length=1)
    device_type: NodeDeviceType
    reason: AutoconfigureSkipReason
    message: str = Field(min_length=1)


class AutoconfigureResponse(ControlResponse):
    node_name: str = Field(min_length=1)
    assigned: dict[str, str]
    skipped: list[AutoconfigureSkippedDevice]
    connected_device_count: int = Field(ge=0)


class SensorAssignmentRequest(ControlResponse):
    serial_number: str = Field(min_length=1)
    role: SensorRole
    move_existing: bool = False

    @field_validator("serial_number")
    @classmethod
    def normalize_serial_number(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("serial_number must be nonempty")
        return normalized


class SensorAssignmentResponse(ControlResponse):
    node_name: str = Field(min_length=1)
    role: SensorRole
    serial_number: str = Field(min_length=1)
    moved_from_node: str | None = None
    moved_from_role: SensorRole | None = None
