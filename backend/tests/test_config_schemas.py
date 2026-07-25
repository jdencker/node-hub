import math

import pytest
from pydantic import ValidationError

from app.schemas.config import (
    AppSettingsUpdate,
    NodeConfigUpdate,
    SensorConfigUpdate,
)


@pytest.mark.parametrize(
    "ideal_ph",
    [
        -0.1,
        14.1,
        math.nan,
        math.inf,
        -math.inf,
    ],
)
def test_ideal_ph_must_be_on_the_ph_scale(ideal_ph):
    with pytest.raises(ValidationError):
        NodeConfigUpdate(ideal_ph=ideal_ph)


@pytest.mark.parametrize(
    "ideal_temp",
    [
        math.nan,
        math.inf,
        -math.inf,
    ],
)
def test_ideal_temperature_must_be_finite(ideal_temp):
    with pytest.raises(ValidationError):
        NodeConfigUpdate(ideal_temp=ideal_temp)


def test_sensor_serial_number_is_normalized():
    update = SensorConfigUpdate(serial_number="  SN-123  ")

    assert update.serial_number == "SN-123"


def test_blank_sensor_serial_number_is_not_an_unassign_operation():
    with pytest.raises(ValidationError):
        SensorConfigUpdate(serial_number="   ")


def test_null_sensor_serial_number_explicitly_unassigns_the_sensor():
    update = SensorConfigUpdate(serial_number=None)

    assert update.serial_number is None


def test_unknown_configuration_fields_are_rejected():
    with pytest.raises(ValidationError):
        AppSettingsUpdate.model_validate(
            {
                "flash_seconds": 5,
                "unknown_setting": True,
            }
        )


@pytest.mark.parametrize("hours", [0, 24 * 365 + 1])
def test_chart_history_hours_must_fit_the_supported_history_window(hours):
    with pytest.raises(ValidationError):
        AppSettingsUpdate(chart_history_hours=hours)
