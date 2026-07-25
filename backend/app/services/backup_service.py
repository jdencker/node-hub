import asyncio
import csv
import io
import logging
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from zoneinfo import ZoneInfo

from app.db.tables import RawSensorReadingDB
from app.domain.backup_files import (
    BackupArchive,
    BackupExportResult,
    BackupFileInfo,
)
from app.domain.enums import SensorRole
from app.domain.exceptions import (
    BackupFileNotFoundError,
    BackupStorageUnavailableError,
    InvalidBackupFileNameError,
)
from app.repositories.measurement_repository import MeasurementRepository

logger = logging.getLogger(__name__)


class BackupService:
    """Own backup export and filesystem operations.

    Database readings are the source of truth. CSV and ZIP files are derived
    artifacts stored beneath one configured directory. Blocking filesystem
    work runs in worker threads so it does not block FastAPI's event loop.
    """

    def __init__(
        self,
        measurement_repository: MeasurementRepository,
        *,
        backup_directory: Path,
        time_zone: str,
        archive_name_prefix: str,
    ):
        self._measurement_repository = measurement_repository
        self._backup_directory = backup_directory
        self._time_zone = ZoneInfo(time_zone)
        self._archive_name_prefix = archive_name_prefix

    async def initialize(self) -> None:
        await asyncio.to_thread(
            self._backup_directory.mkdir,
            parents=True,
            exist_ok=True,
        )

    async def list_files(self) -> list[BackupFileInfo]:
        return await asyncio.to_thread(self._list_files)

    async def export_day(
        self,
        day: date | None = None,
    ) -> BackupExportResult:
        if day is None:
            day = datetime.now(self._time_zone).date()

        start = datetime.combine(
            day,
            time.min,
            tzinfo=self._time_zone,
        )
        end = start + timedelta(days=1)

        rows = await self._measurement_repository.get_raw_readings_between(
            start,
            end,
        )

        if not rows:
            logger.info(
                "CSV export: no raw readings recorded on %s",
                day,
            )
            return BackupExportResult(
                file_name=None,
                rows=0,
            )

        file_name = f"{day.isoformat()}_readings.csv"

        await asyncio.to_thread(
            self._write_csv,
            file_name,
            rows,
        )

        logger.info(
            "CSV export: wrote %s rows to %s",
            len(rows),
            file_name,
        )

        return BackupExportResult(
            file_name=file_name,
            rows=len(rows),
        )

    async def export_prior_day(self) -> BackupExportResult:
        today = datetime.now(self._time_zone).date()
        prior_day = today - timedelta(days=1)
        return await self.export_day(prior_day)

    async def get_file(self, file_name: str) -> Path:
        return await asyncio.to_thread(
            self._require_file,
            file_name,
        )

    async def delete_file(self, file_name: str) -> None:
        await asyncio.to_thread(
            self._delete_file,
            file_name,
        )

    async def create_archive(self, file_names: list[str]) -> BackupArchive:
        return await asyncio.to_thread(
            self._create_archive,
            file_names,
        )

    def _require_directory(self) -> Path:
        if not self._backup_directory.is_dir():
            raise BackupStorageUnavailableError(
                f"Backup directory unavailable: {self._backup_directory}"
            )
        return self._backup_directory.resolve()

    def _resolve(self, file_name: str) -> Path:
        directory = self._require_directory()

        if not file_name or Path(file_name).name != file_name:
            raise InvalidBackupFileNameError(file_name)

        file_path = (directory / file_name).resolve()

        if not file_path.is_relative_to(directory):
            raise InvalidBackupFileNameError(file_name)

        return file_path

    def _require_file(self, file_name: str) -> Path:
        file_path = self._resolve(file_name)

        if not file_path.is_file():
            raise BackupFileNotFoundError([file_name])

        return file_path

    def _list_files(self) -> list[BackupFileInfo]:
        directory = self._require_directory()
        files = []

        for file_path in directory.iterdir():
            if not file_path.is_file():
                continue

            file_stats = file_path.stat()
            files.append(
                BackupFileInfo(
                    file_name=file_path.name,
                    last_modified=datetime.fromtimestamp(
                        file_stats.st_mtime,
                        tz=self._time_zone,
                    ),
                )
            )

        return sorted(
            files,
            key=lambda backup: backup.last_modified,
            reverse=True,
        )

    def _write_csv(
        self,
        file_name: str,
        rows: list[tuple[RawSensorReadingDB, str]],
    ) -> None:
        file_path = self._resolve(file_name)

        with file_path.open(
            "w",
            newline="",
            encoding="utf-8",
        ) as export_file:
            writer = csv.writer(export_file)
            writer.writerow(
                [
                    "node_name",
                    "role",
                    "serial_number",
                    "value",
                    "unit",
                    "timestamp",
                    "status",
                ]
            )

            for reading, node_name in rows:
                writer.writerow(
                    [
                        node_name,
                        reading.role.value,
                        reading.serial_number,
                        reading.value,
                        ("PH" if reading.role is SensorRole.ph else "C"),
                        reading.timestamp.astimezone(self._time_zone).isoformat(),
                        reading.status.value,
                    ]
                )

    def _delete_file(self, file_name: str) -> None:
        self._require_file(file_name).unlink()

    def _create_archive(
        self,
        file_names: list[str],
    ) -> BackupArchive:
        resolved_files = []

        for file_name in file_names:
            try:
                file_path = self._require_file(file_name)
            except BackupFileNotFoundError:
                continue

            resolved_files.append((file_name, file_path))

        found_names = {file_name for file_name, _ in resolved_files}
        missing_names = [file for file in file_names if file not in found_names]

        if missing_names:
            raise BackupFileNotFoundError(missing_names)

        archive_buffer = io.BytesIO()

        with ZipFile(
            archive_buffer,
            "w",
            ZIP_DEFLATED,
        ) as archive:
            for file_name, file_path in resolved_files:
                archive.write(
                    file_path,
                    arcname=file_name,
                )

        timestamp = datetime.now(self._time_zone).strftime("%Y-%m-%d_%H%M")

        return BackupArchive(
            file_name=(f"{self._archive_name_prefix}_{timestamp}.zip"),
            content=archive_buffer.getvalue(),
        )
