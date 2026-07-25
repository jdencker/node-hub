from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Literal

from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.temperature import (
    RTD_TEMPERATURE_BOUNDS,
    Temperature,
    TemperatureUnit,
)


@dataclass(frozen=True, slots=True)
class NodeReading:
    """Validated, normalized reading used inside the hub."""

    serial_number: str
    measurement_type: MeasurementType | None
    value: float | None
    timestamp: datetime
    status: StatusEnum


# What the SENSOR is physically capable of reporting (Atlas EZO spec), not
# what a tank should read: pH is a 0-14 scale; the EZO RTD covers -200..850°C
# (-328..1562°F). A value outside these is a read/protocol artifact — e.g. a
# partial line consumed as a number — not a measurement, and must not enter
# snapshots, reports, or the time-series as fact.
MEASUREMENT_BOUNDS = {
    MeasurementType.ph: (0.0, 14.0),
    MeasurementType.temp: RTD_TEMPERATURE_BOUNDS[TemperatureUnit.celsius],
}

MEASUREMENT_DISPLAY_DECIMALS = {
    MeasurementType.ph: 3,
    MeasurementType.temp: 2,
}


def is_plausible(measurement_type: MeasurementType, value: float | None) -> bool:
    """True if the value is inside the sensor's physical reporting range."""
    if value is None:
        return True  # "no reading" is a valid state, handled elsewhere
    low, high = MEASUREMENT_BOUNDS[measurement_type]
    return low <= value <= high


def average_temp(temps: list[float | None]) -> float | None:
    """Average probe readings.

    Nodes report up to three RTD probes. We drop probes that didn't
    report, then average the temps. A single reporting probe is
    returned as-is; no readings yields None.
    """
    valid = [t for t in temps if t is not None]

    if not valid:
        return None

    return sum(valid) / len(valid)


class ReadingIssue(StrEnum):
    """Why a serial-keyed reading can't be trusted for the role it arrived under."""

    unmapped_serial = "UNMAPPED_SERIAL"
    type_mismatch = "TYPE_MISMATCH"
    implausible_value = "IMPLAUSIBLE_VALUE"


def diagnose_reading(
    role: SensorRole | None,
    reading: NodeReading,
) -> ReadingIssue | None:
    """Classify one reading against the hub's role assignment.

    Returns None when the reading is usable as-is. Every consumer (live views,
    raw recording, report aggregation) shares these rules; each owns its own
    POLICY for an issue — ignore it, surface it as ERROR, or exclude it.
    """
    if role is None:
        return ReadingIssue.unmapped_serial
    if reading.measurement_type is not role.measurement_type:
        return ReadingIssue.type_mismatch
    if not is_plausible(role.measurement_type, reading.value):
        return ReadingIssue.implausible_value
    return None


def describe_reading_issue(
    issue: ReadingIssue,
    reading: NodeReading,
    role: SensorRole | None,
) -> str:
    """One log-ready clause for a diagnosed issue; callers append their policy."""
    if issue is ReadingIssue.unmapped_serial:
        return f"unmapped device serial '{reading.serial_number}'"
    if issue is ReadingIssue.type_mismatch:
        return (
            f"{reading.serial_number} reports {reading.measurement_type} "
            f"but is assigned to {role.value}"
        )
    return f"implausible {role.value} value {reading.value}"


def display_value(
    measurement_type: MeasurementType | None,
    value: float | None,
    temperature_unit: TemperatureUnit,
) -> float | None:
    """Convert an internal value and apply its API presentation precision."""
    if value is None:
        return None

    if measurement_type is MeasurementType.temp:
        value = Temperature(celsius=value).as_unit(temperature_unit)

    if measurement_type is None:
        return value

    return round_measurement_value(measurement_type, value)


def round_measurement_value(
    measurement_type: MeasurementType,
    value: float,
) -> float:
    """Round a measurement for API display without altering stored precision."""

    return round(value, MEASUREMENT_DISPLAY_DECIMALS[measurement_type])


def display_unit(
    measurement_type: MeasurementType | None,
    temperature_unit: TemperatureUnit,
) -> TemperatureUnit | Literal["PH"] | None:
    """The unit label that accompanies a displayed value."""
    if measurement_type is MeasurementType.temp:
        return temperature_unit
    if measurement_type is MeasurementType.ph:
        return "PH"
    return None
