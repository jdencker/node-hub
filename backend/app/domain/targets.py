from dataclasses import dataclass

from app.domain.exceptions import (
    InvalidIdealTemperatureError,
    ToleranceRequiresIdealError,
)
from app.domain.temperature import (
    RTD_TEMPERATURE_BOUNDS,
    Temperature,
    TemperatureUnit,
    is_within_rtd_range,
    temperature_delta_to_celsius,
)

TARGET_DISPLAY_DECIMALS = 2


@dataclass(frozen=True, slots=True)
class TargetState:
    ideal: float | None
    tolerance: float | None


@dataclass(frozen=True, slots=True)
class TargetUpdate:
    ideal_provided: bool = False
    ideal: float | None = None
    tolerance_provided: bool = False
    tolerance: float | None = None


@dataclass(frozen=True, slots=True)
class ResolvedTargetUpdate:
    ideal_changed: bool
    ideal: float | None
    tolerance_changed: bool
    tolerance: float | None


def target_display_value(value: float | None) -> float | None:
    """Round a target for API presentation without altering canonical storage."""

    if value is None:
        return None

    return round(value, TARGET_DISPLAY_DECIMALS)


def resolve_target_update(
    measurement: str,
    current: TargetState,
    update: TargetUpdate,
) -> ResolvedTargetUpdate:
    """Apply a partial target update while enforcing its ideal/tolerance invariant."""

    ideal = update.ideal if update.ideal_provided else current.ideal
    tolerance = update.tolerance if update.tolerance_provided else current.tolerance
    tolerance_changed = update.tolerance_provided

    if ideal is None and tolerance is not None:
        if update.tolerance_provided:
            raise ToleranceRequiresIdealError(measurement)

        # Clearing an ideal also clears its stored tolerance. This additionally
        # repairs any inconsistent legacy state encountered by another patch.
        tolerance = None
        tolerance_changed = True

    return ResolvedTargetUpdate(
        ideal_changed=update.ideal_provided,
        ideal=ideal,
        tolerance_changed=tolerance_changed,
        tolerance=tolerance,
    )


def temperature_ideal_to_celsius(
    value: float | None,
    unit: TemperatureUnit,
) -> float | None:
    if value is None:
        return None

    if not is_within_rtd_range(value, unit):
        minimum, maximum = RTD_TEMPERATURE_BOUNDS[unit]
        raise InvalidIdealTemperatureError(
            unit,
            minimum,
            maximum,
        )

    return Temperature.from_value(value, unit).celsius


def temperature_tolerance_to_celsius(
    value: float | None,
    unit: TemperatureUnit,
) -> float | None:
    if value is None:
        return None

    return temperature_delta_to_celsius(value, unit)
