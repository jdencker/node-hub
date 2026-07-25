"""Typed parsing behavior for database-backed Hub settings."""

from unittest.mock import AsyncMock, Mock

import pytest

from app.domain.enums import AppSettingKey
from app.domain.temperature import TemperatureUnit
from app.repositories.settings_repository import SettingsRepository

pytestmark = pytest.mark.asyncio


def make_repository(raw_value: str | None) -> SettingsRepository:
    repository = SettingsRepository(Mock())
    repository.get = AsyncMock(return_value=raw_value)
    return repository


async def test_get_int_parses_a_persisted_integer():
    repository = make_repository("8")

    value = await repository.get_int(
        AppSettingKey.flash_seconds,
        5,
    )

    assert value == 8


@pytest.mark.parametrize("raw_value", [None, "invalid"])
async def test_get_int_uses_default_for_missing_or_invalid_values(raw_value):
    repository = make_repository(raw_value)

    value = await repository.get_int(
        AppSettingKey.flash_seconds,
        5,
    )

    assert value == 5


async def test_get_enum_parses_a_persisted_enum():
    repository = make_repository("C")

    value = await repository.get_enum(
        AppSettingKey.temperature_unit,
        TemperatureUnit,
        TemperatureUnit.fahrenheit,
    )

    assert value is TemperatureUnit.celsius


@pytest.mark.parametrize("raw_value", [None, "K"])
async def test_get_enum_uses_default_for_missing_or_invalid_values(raw_value):
    repository = make_repository(raw_value)

    value = await repository.get_enum(
        AppSettingKey.temperature_unit,
        TemperatureUnit,
        TemperatureUnit.fahrenheit,
    )

    assert value is TemperatureUnit.fahrenheit


async def test_get_temperature_unit_parses_the_persisted_unit():
    repository = make_repository("C")

    value = await repository.get_temperature_unit(TemperatureUnit.fahrenheit)

    assert value is TemperatureUnit.celsius
