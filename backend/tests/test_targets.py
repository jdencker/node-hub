import pytest

from app.domain.exceptions import (
    InvalidIdealTemperatureError,
    ToleranceRequiresIdealError,
)
from app.domain.targets import (
    TargetState,
    TargetUpdate,
    resolve_target_update,
    target_display_value,
    temperature_ideal_to_celsius,
    temperature_tolerance_to_celsius,
)
from app.domain.temperature import TemperatureUnit


def test_partial_target_update_preserves_untouched_ideal():
    result = resolve_target_update(
        "temperature",
        TargetState(ideal=25.0, tolerance=1.0),
        TargetUpdate(tolerance_provided=True, tolerance=2.0),
    )

    assert result.ideal_changed is False
    assert result.ideal == 25.0
    assert result.tolerance_changed is True
    assert result.tolerance == 2.0


def test_clearing_an_ideal_clears_its_tolerance():
    result = resolve_target_update(
        "pH",
        TargetState(ideal=7.0, tolerance=0.2),
        TargetUpdate(ideal_provided=True, ideal=None),
    )

    assert result.ideal_changed is True
    assert result.ideal is None
    assert result.tolerance_changed is True
    assert result.tolerance is None


def test_tolerance_without_an_ideal_is_rejected():
    with pytest.raises(ToleranceRequiresIdealError):
        resolve_target_update(
            "temperature",
            TargetState(ideal=None, tolerance=None),
            TargetUpdate(tolerance_provided=True, tolerance=3.0),
        )


def test_temperature_points_and_deltas_use_different_conversions():
    assert temperature_ideal_to_celsius(
        77.0,
        TemperatureUnit.fahrenheit,
    ) == pytest.approx(25.0)
    assert temperature_tolerance_to_celsius(
        3.0,
        TemperatureUnit.fahrenheit,
    ) == pytest.approx(5 / 3)


def test_temperature_ideal_respects_rtd_bounds():
    with pytest.raises(InvalidIdealTemperatureError):
        temperature_ideal_to_celsius(
            3170.0,
            TemperatureUnit.fahrenheit,
        )


def test_target_display_value_hides_conversion_noise():
    assert target_display_value(82.22222222222223) == 82.22
    assert target_display_value(2.7777777777777777) == 2.78
    assert target_display_value(None) is None
