"""Tests for the shared reading-classification rules."""

from datetime import UTC, datetime

import pytest

from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.readings import (
    NodeReading,
    ReadingIssue,
    diagnose_reading,
    display_unit,
    display_value,
    is_plausible,
)
from app.domain.temperature import TemperatureUnit

NOW = datetime(2026, 7, 20, 12, tzinfo=UTC)


def reading(
    measurement_type: MeasurementType | None,
    value: float | None,
) -> NodeReading:
    return NodeReading(
        serial_number="SN-TEST",
        measurement_type=measurement_type,
        value=value,
        timestamp=NOW,
        status=StatusEnum.online,
    )


@pytest.mark.parametrize(
    ("role", "record", "expected"),
    [
        (None, reading(MeasurementType.temp, 25.0), ReadingIssue.unmapped_serial),
        (
            SensorRole.rtd1,
            reading(MeasurementType.ph, 7.0),
            ReadingIssue.type_mismatch,
        ),
        (
            SensorRole.ph,
            reading(MeasurementType.ph, 14.1),
            ReadingIssue.implausible_value,
        ),
        (
            SensorRole.rtd1,
            reading(MeasurementType.temp, 850.1),
            ReadingIssue.implausible_value,
        ),
        (SensorRole.ph, reading(MeasurementType.ph, 7.0), None),
        (SensorRole.rtd1, reading(MeasurementType.temp, 25.0), None),
        (SensorRole.rtd1, reading(MeasurementType.temp, None), None),
    ],
)
def test_diagnose_reading_classifies_the_shared_boundary_rules(
    role: SensorRole | None,
    record: NodeReading,
    expected: ReadingIssue | None,
):
    assert diagnose_reading(role, record) is expected


@pytest.mark.parametrize(
    ("measurement_type", "value", "expected"),
    [
        (MeasurementType.ph, 0.0, True),
        (MeasurementType.ph, 14.0, True),
        (MeasurementType.ph, -0.1, False),
        (MeasurementType.temp, -200.0, True),
        (MeasurementType.temp, 850.0, True),
        (MeasurementType.temp, -200.1, False),
        (MeasurementType.temp, None, True),
    ],
)
def test_is_plausible_uses_physical_sensor_bounds(
    measurement_type: MeasurementType,
    value: float | None,
    expected: bool,
):
    assert is_plausible(measurement_type, value) is expected


def test_display_helpers_convert_only_temperature_values():
    assert display_value(
        MeasurementType.temp,
        25.0,
        TemperatureUnit.fahrenheit,
    ) == pytest.approx(77.0)
    assert display_value(
        MeasurementType.ph,
        7.1,
        TemperatureUnit.fahrenheit,
    ) == pytest.approx(7.1)
    assert (
        display_value(
            None,
            None,
            TemperatureUnit.fahrenheit,
        )
        is None
    )

    assert (
        display_unit(MeasurementType.temp, TemperatureUnit.fahrenheit)
        is TemperatureUnit.fahrenheit
    )
    assert display_unit(MeasurementType.ph, TemperatureUnit.fahrenheit) == "PH"
    assert display_unit(None, TemperatureUnit.fahrenheit) is None


def test_display_value_applies_measurement_specific_precision():
    assert (
        display_value(
            MeasurementType.ph,
            7.031000000000001,
            TemperatureUnit.celsius,
        )
        == 7.031
    )
    assert (
        display_value(
            MeasurementType.temp,
            69.91333333333334,
            TemperatureUnit.fahrenheit,
        )
        == 157.84
    )
