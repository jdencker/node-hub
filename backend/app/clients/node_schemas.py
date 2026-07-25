from typing import Literal, Self, TypeAlias

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    model_validator,
)

NodeDeviceType: TypeAlias = Literal["RTD", "PH", "UNK"]
NodeDeviceStatus: TypeAlias = Literal["ONLINE", "ERROR"]
NodeReadingUnit: TypeAlias = Literal["C", "F", "PH"] | None
NodeSettingsUnit: TypeAlias = Literal["C", "F", "PH"]
NodeErrorCode: TypeAlias = Literal[
    "INVALID_API_KEY",
    "DEVICE_NOT_FOUND",
    "DEVICE_CONFLICT",
    "DEVICE_UNAVAILABLE",
    "BUS_UNAVAILABLE",
    "SERVICE_UNAVAILABLE",
    "VALIDATION_ERROR",
]


class NodeResponse(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )


class NodeReadingResponse(NodeResponse):
    serial_number: str = Field(min_length=1)
    device_type: NodeDeviceType
    value: float | None
    unit: NodeReadingUnit
    timestamp: AwareDatetime
    status: NodeDeviceStatus

    @model_validator(mode="after")
    def validate_contract_state(self) -> Self:
        if self.device_type == "UNK":
            if (
                self.status != "ERROR"
                or self.value is not None
                or self.unit is not None
            ):
                raise ValueError("UNK readings must be ERROR with no value or unit")

            return self

        valid_units = {
            "RTD": {"C", "F"},
            "PH": {"PH"},
        }
        if self.unit not in valid_units[self.device_type]:
            raise ValueError(
                f"{self.device_type} reading has invalid unit: {self.unit!r}"
            )

        if self.status == "ONLINE" and self.value is None:
            raise ValueError("ONLINE readings must include a value")

        if self.status == "ERROR" and self.value is not None:
            raise ValueError("ERROR readings cannot include a value")

        return self


class NodeInventoryDeviceResponse(NodeResponse):
    serial_number: str = Field(min_length=1)
    device_type: NodeDeviceType
    status: NodeDeviceStatus


class NodeInventoryResponse(NodeResponse):
    hostname: str = Field(min_length=1)
    devices: list[NodeInventoryDeviceResponse]


class NodeDeviceSettingsResponse(NodeResponse):
    serial_number: str = Field(min_length=1)
    device_type: NodeDeviceType
    status: NodeDeviceStatus
    current_value: float | None
    unit: NodeSettingsUnit
    continuous_polling_enabled: StrictBool
    led_enabled: StrictBool
    response_codes_enabled: StrictBool
    rtd_data_logger_enabled: StrictBool | None
    rtd_memory_has_stored_readings: StrictBool | None

    @model_validator(mode="after")
    def validate_contract_state(self) -> Self:
        if self.device_type == "UNK":
            raise ValueError("Settings are unavailable for UNK devices")

        if self.device_type == "RTD":
            if self.unit not in {"C", "F"}:
                raise ValueError("RTD settings require a C or F unit")

            if self.rtd_data_logger_enabled is None:
                raise ValueError("RTD settings require data-logger state")

            if self.rtd_memory_has_stored_readings is None:
                raise ValueError("RTD settings require memory state")

        if self.device_type == "PH":
            if self.unit != "PH":
                raise ValueError("PH settings require the PH unit")

            if self.rtd_data_logger_enabled is not None:
                raise ValueError("PH settings cannot include RTD data-logger state")

            if self.rtd_memory_has_stored_readings is not None:
                raise ValueError("PH settings cannot include RTD memory state")

        if self.status == "ONLINE" and self.current_value is None:
            raise ValueError("ONLINE settings must include a current value")

        if self.status == "ERROR" and self.current_value is not None:
            raise ValueError("ERROR settings cannot include a current value")

        return self


class NodeStatusMessageResponse(NodeResponse):
    status: Literal["success"]
    message: str = Field(min_length=1)


class NodeErrorResponse(NodeResponse):
    status: Literal["fail"]
    code: NodeErrorCode
    message: str = Field(min_length=1)
