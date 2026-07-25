from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

from app.domain.history import MAX_HISTORY_HOURS, MIN_HISTORY_HOURS
from app.domain.temperature import TemperatureUnit


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="NODE_HUB_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        validate_default=True,
    )

    # App
    time_zone: str = "America/Chicago"
    debug: bool = False

    # Nodes — bootstrap manifest
    # names only - addresses/serials/ideals are set via the UI.
    bootstrap_node_names: list[str] = Field(
        default_factory=lambda: [
            "A-Node",
            "B-Node",
            "C-Node",
        ]
    )

    # Database
    database_password: SecretStr  # required - fails at boot if unset
    database_user: str = Field(default="hub", min_length=1)
    database_name: str = Field(default="sensorhubdb", min_length=1)
    database_host: str = Field(default="localhost", min_length=1)
    database_port: int = Field(
        default=5432,
        ge=1,
        le=65535,
    )

    # Data Recording
    default_recording_interval_minutes: int = Field(
        default=20,
        ge=1,
        le=1440,
    )

    backup_directory: Path = Path("backup_data")
    backup_archive_name_prefix: str = Field(default="node-hub-backup", min_length=1)

    # First-boot defaults for database-backed Hub settings
    default_flash_seconds: int = Field(
        default=5,
        ge=1,
        le=60,
    )
    default_temperature_unit: TemperatureUnit = TemperatureUnit.fahrenheit
    default_chart_history_hours: int = Field(
        default=72,
        ge=MIN_HISTORY_HOURS,
        le=MAX_HISTORY_HOURS,
    )

    # Logging
    log_format: str = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    time_format: str = "%Y-%m-%d %H:%M:%S"
    log_directory: Path = Path("logs")

    # Same-origin browser write guard
    app_client_header_value: str = Field(
        default="sensor-hub",
        min_length=1,
    )
    # Shared secret sent to nodes as X-API-Key on their mutating routes
    # Empty = send no header;
    # Nodes without a configured key (1) allow mutations and
    # (2) log a warning (trusted-LAN default)
    node_server_api_key: SecretStr = SecretStr("")

    @field_validator("time_zone")
    @classmethod
    def time_zone_must_exist(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"unknown IANA time zone: {value}") from exc

        return value

    @field_validator("bootstrap_node_names")
    @classmethod
    def bootstrap_node_names_must_be_unique(cls, values: list[str]) -> list[str]:
        stripped_names = [value.strip() for value in values]
        has_empty_name = any(not value for value in stripped_names)

        if not stripped_names or has_empty_name:
            raise ValueError("node list must contain at least one nonempty name")

        normalized_names = [value.casefold() for value in stripped_names]
        if len(normalized_names) != len(set(normalized_names)):
            raise ValueError("node names must be unique")

        return stripped_names

    @field_validator("database_password")
    @classmethod
    def database_password_must_not_be_empty(
        cls,
        value: SecretStr,
    ) -> SecretStr:
        if not value.get_secret_value():
            raise ValueError("database password must not be empty")

        return value

    @property
    def database_url(self) -> URL:
        return URL.create(
            drivername="postgresql+asyncpg",
            username=self.database_user,
            password=self.database_password.get_secret_value(),
            host=self.database_host,
            port=self.database_port,
            database=self.database_name,
        )


settings = Settings()
