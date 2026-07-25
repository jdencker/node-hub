from ipaddress import AddressValueError, IPv4Address

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domain.enums import MeasurementType, SensorRole
from app.domain.history import MAX_HISTORY_HOURS, MIN_HISTORY_HOURS
from app.domain.temperature import TemperatureUnit


class ConfigModel(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )


class SensorConfig(ConfigModel):
    role: SensorRole
    serial_number: str | None
    type: MeasurementType
    configured: bool


class NodeConfig(ConfigModel):
    name: str
    network_address: str | None
    ideal_temp: float | None
    ideal_ph: float | None
    # Symmetric ± tolerances around the ideals (temperature in display units).
    ideal_temp_tolerance: float | None
    ideal_ph_tolerance: float | None
    temperature_unit: TemperatureUnit
    configured: bool
    sensors: list[SensorConfig]


class NodeConfigUpdate(ConfigModel):
    network_address: str | None = None
    ideal_temp: float | None = Field(default=None, allow_inf_nan=False)
    ideal_ph: float | None = Field(
        default=None,
        ge=0,
        le=14,
        allow_inf_nan=False,
    )
    # Tolerances are ± distances, entered in display units like the ideals.
    # A tolerance requires its ideal — the service enforces that against the
    # node's stored state, which a schema cannot see.
    ideal_temp_tolerance: float | None = Field(
        default=None,
        ge=0,
        allow_inf_nan=False,
    )
    ideal_ph_tolerance: float | None = Field(
        default=None,
        ge=0,
        le=14,
        allow_inf_nan=False,
    )

    @field_validator("network_address")
    @classmethod
    def _validate_network_address(
        cls,
        value: str | None,
    ) -> str | None:
        """Normalize and validate a node address ('' -> None; else IPv4:port)."""
        if value is None:
            return None
        value = value.strip()
        if value == "":
            return None

        try:
            host, port_text = value.rsplit(":", maxsplit=1)
        except ValueError as exc:
            raise ValueError(
                "network_address must be IPv4:port, e.g. 10.0.0.50:8000"
            ) from exc

        try:
            address = IPv4Address(host)
        except AddressValueError as exc:
            raise ValueError(
                "network_address host must be a valid IPv4 address"
            ) from exc

        if not port_text.isdecimal():
            raise ValueError("network_address port must be an integer")
        port = int(port_text)
        if not 1 <= port <= 65535:
            raise ValueError("network_address port must be 1-65535")

        return f"{address}:{port}"


class SensorConfigUpdate(ConfigModel):
    serial_number: str | None = None

    @field_validator("serial_number")
    @classmethod
    def normalize_serial_number(
        cls,
        value: str | None,
    ) -> str | None:
        if value is None:
            return None

        normalized = value.strip()
        if not normalized:
            raise ValueError(
                "serial_number must be nonempty or null to unassign the sensor"
            )

        return normalized


class AppSettings(ConfigModel):
    """Hub runtime settings surfaced to the dashboard (persisted in app_settings)."""

    flash_seconds: int
    temperature_unit: TemperatureUnit
    chart_history_hours: int


class AppSettingsUpdate(ConfigModel):
    flash_seconds: int | None = Field(None, ge=1, le=60)
    temperature_unit: TemperatureUnit | None = None
    chart_history_hours: int | None = Field(
        None,
        ge=MIN_HISTORY_HOURS,
        le=MAX_HISTORY_HOURS,
    )
