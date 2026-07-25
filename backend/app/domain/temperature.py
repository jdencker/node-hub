from dataclasses import dataclass
from enum import StrEnum


class TemperatureUnit(StrEnum):
    celsius = "C"
    fahrenheit = "F"


RTD_TEMPERATURE_BOUNDS = {
    TemperatureUnit.celsius: (-200.0, 850.0),
    TemperatureUnit.fahrenheit: (-328.0, 1562.0),
}


def temperature_delta_to_celsius(delta: float, unit: TemperatureUnit) -> float:
    """Convert a temperature *difference* into Celsius degrees.

    Differences scale by 5/9 only — the 32° offset applies to points on the
    scale, never to distances between them (±3°F is ±1.67°C, not −16°C).
    """

    if unit is TemperatureUnit.fahrenheit:
        return delta * 5 / 9

    return delta


def temperature_delta_as_unit(delta_celsius: float, unit: TemperatureUnit) -> float:
    """Convert a Celsius temperature *difference* into the display unit."""

    if unit is TemperatureUnit.fahrenheit:
        return delta_celsius * 9 / 5

    return delta_celsius


def is_within_rtd_range(
    value: float,
    unit: TemperatureUnit,
) -> bool:
    """Whether a temperature is inside the RTD hardware's supported range."""

    minimum, maximum = RTD_TEMPERATURE_BOUNDS[unit]
    return minimum <= value <= maximum


@dataclass(frozen=True, slots=True)
class Temperature:
    celsius: float

    @classmethod
    def from_value(
        cls,
        value: float,
        unit: TemperatureUnit,
    ) -> "Temperature":
        match unit:
            case TemperatureUnit.celsius:
                celsius = value
            case TemperatureUnit.fahrenheit:
                celsius = (value - 32) * 5 / 9
            case _:
                raise ValueError(f"Unsupported temperature unit: {unit}")

        return cls(celsius=celsius)

    def as_unit(self, unit: TemperatureUnit) -> float:
        match unit:
            case TemperatureUnit.celsius:
                return self.celsius
            case TemperatureUnit.fahrenheit:
                return self.celsius * 9 / 5 + 32
            case _:
                raise ValueError(f"Unsupported temperature unit: {unit}")

    def compute_delta_actual_ideal(
        self,
        ideal: "Temperature",
        unit: TemperatureUnit,
    ) -> float:
        delta_celsius = self.celsius - ideal.celsius

        if unit is TemperatureUnit.fahrenheit:
            return delta_celsius * 9 / 5

        return delta_celsius
