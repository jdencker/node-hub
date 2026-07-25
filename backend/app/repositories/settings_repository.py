from enum import Enum
from typing import TypeVar

from sqlalchemy.dialects.postgresql import insert

from app.db.session import DatabaseSessionManager
from app.db.tables import AppSettingDB
from app.domain.enums import AppSettingKey
from app.domain.temperature import TemperatureUnit

EnumType = TypeVar("EnumType", bound=Enum)


class SettingsRepository:
    """Gateway to the database-backed Hub settings."""

    def __init__(self, db_session_manager: DatabaseSessionManager):
        self._db_session_manager = db_session_manager

    async def get(self, key: str) -> str | None:
        async with self._db_session_manager.session_factory() as session:
            row = await session.get(AppSettingDB, key)
            return row.value if row is not None else None

    async def set(self, key: str, value: str) -> None:
        async with self._db_session_manager.session_factory() as session:
            statement = (
                insert(AppSettingDB)
                .values(
                    key=key,
                    value=value,
                )
                .on_conflict_do_update(
                    index_elements=["key"],
                    set_={"value": value},
                )
            )

            await session.execute(statement)
            await session.commit()

    async def get_int(self, key: str, default: int) -> int:
        """Return a stored integer or its configured fallback."""
        raw_value = await self.get(key)
        if raw_value is None:
            return default
        try:
            return int(raw_value)
        except ValueError:
            return default

    async def get_enum(
        self,
        key: str,
        enum_type: type[EnumType],
        default: EnumType,
    ) -> EnumType:
        """Return a stored enum value or its configured fallback."""
        raw_value = await self.get(key)
        if raw_value is None:
            return default
        try:
            return enum_type(raw_value)
        except ValueError:
            return default

    async def get_temperature_unit(
        self,
        default: TemperatureUnit,
    ) -> TemperatureUnit:
        """The hub-wide temperature display unit (dashboard-settable)."""
        return await self.get_enum(
            AppSettingKey.temperature_unit,
            TemperatureUnit,
            default,
        )
