import pytest

from app.domain.temperature import (
    Temperature,
    TemperatureUnit,
    is_within_rtd_range,
    temperature_delta_as_unit,
    temperature_delta_to_celsius,
)


def test_temperature_differences_convert_without_the_scale_offset():
    """±3°F is ±1.67°C — applying the 32° point offset would give −16°C."""

    assert temperature_delta_to_celsius(
        3.0, TemperatureUnit.fahrenheit
    ) == pytest.approx(5 / 3)
    assert temperature_delta_to_celsius(3.0, TemperatureUnit.celsius) == 3.0
    assert temperature_delta_as_unit(
        5 / 3, TemperatureUnit.fahrenheit
    ) == pytest.approx(3.0)
    assert temperature_delta_as_unit(5 / 3, TemperatureUnit.celsius) == pytest.approx(
        5 / 3
    )


@pytest.mark.parametrize(
    ("value", "unit", "expected_celsius"),
    [
        (25.0, TemperatureUnit.celsius, 25.0),
        (77.0, TemperatureUnit.fahrenheit, 25.0),
    ],
)
def test_temperature_normalizes_to_celsius(
    value,
    unit,
    expected_celsius,
):
    temperature = Temperature.from_value(value, unit)

    assert temperature.celsius == pytest.approx(expected_celsius)


def test_temperature_converts_for_display():
    temperature = Temperature(celsius=25.0)

    assert temperature.as_unit(TemperatureUnit.fahrenheit) == pytest.approx(77.0)


def test_temperature_difference_uses_delta_conversion():
    reading = Temperature(celsius=26.0)
    ideal = Temperature(celsius=25.0)

    delta_celsius = reading.compute_delta_actual_ideal(
        ideal,
        TemperatureUnit.celsius,
    )

    delta_fahrenheit = reading.compute_delta_actual_ideal(
        ideal,
        TemperatureUnit.fahrenheit,
    )

    assert delta_celsius == pytest.approx(1.0)
    assert delta_fahrenheit == pytest.approx(1.8)


@pytest.mark.parametrize(
    ("unit", "minimum", "maximum"),
    [
        (TemperatureUnit.celsius, -200.0, 850.0),
        (TemperatureUnit.fahrenheit, -328.0, 1562.0),
    ],
)
def test_rtd_range_is_validated_in_the_active_unit(
    unit,
    minimum,
    maximum,
):
    assert is_within_rtd_range(minimum, unit)
    assert is_within_rtd_range(maximum, unit)
    assert not is_within_rtd_range(minimum - 0.1, unit)
    assert not is_within_rtd_range(maximum + 0.1, unit)
