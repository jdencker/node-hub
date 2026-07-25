import csv
import io
import os
import zipfile
from datetime import UTC, date, datetime
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest

from app.db.tables import RawSensorReadingDB
from app.domain.enums import SensorRole, StatusEnum
from app.domain.exceptions import (
    BackupFileNotFoundError,
    BackupStorageUnavailableError,
    InvalidBackupFileNameError,
)
from app.repositories.measurement_repository import MeasurementRepository
from app.services.backup_service import BackupService

EXPORT_DAY = date(2026, 7, 20)
READING_TIME = datetime(2026, 7, 20, 12, tzinfo=UTC)

pytestmark = pytest.mark.asyncio


def make_service(tmp_path):
    measurement_repository = Mock(spec=MeasurementRepository)
    measurement_repository.get_raw_readings_between = AsyncMock(return_value=[])

    service = BackupService(
        measurement_repository,
        backup_directory=tmp_path / "backups",
        time_zone="UTC",
        archive_name_prefix="node-hub-backups",
    )

    return service, measurement_repository


async def test_initialize_creates_backup_directory(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()
    assert (tmp_path / "backups").is_dir()


async def test_export_returns_empty_result_when_no_readings_exist(tmp_path):
    service, measurement_repository = make_service(tmp_path)
    await service.initialize()

    result = await service.export_day(EXPORT_DAY)

    assert result.file_name is None
    assert result.rows == 0
    assert list((tmp_path / "backups").iterdir()) == []

    measurement_repository.get_raw_readings_between.assert_awaited_once_with(
        datetime(2026, 7, 20, tzinfo=UTC),
        datetime(2026, 7, 21, tzinfo=UTC),
    )


async def test_export_writes_canonical_units_to_csv(tmp_path):
    service, measurement_repository = make_service(tmp_path)
    await service.initialize()

    measurement_repository.get_raw_readings_between.return_value = [
        (
            RawSensorReadingDB(
                id=uuid4(),
                node_id=uuid4(),
                sensor_id=uuid4(),
                role=SensorRole.rtd1,
                serial_number="SN-RTD",
                value=25.0,
                timestamp=READING_TIME,
                status=StatusEnum.online,
            ),
            "test-node",
        ),
        (
            RawSensorReadingDB(
                id=uuid4(),
                node_id=uuid4(),
                sensor_id=uuid4(),
                role=SensorRole.ph,
                serial_number="SN-PH",
                value=7.1,
                timestamp=READING_TIME,
                status=StatusEnum.online,
            ),
            "test-node",
        ),
    ]

    result = await service.export_day(EXPORT_DAY)

    assert result.file_name == "2026-07-20_readings.csv"
    assert result.rows == 2

    export_path = tmp_path / "backups" / result.file_name
    with export_path.open(
        newline="",
        encoding="utf-8",
    ) as export_file:
        rows = list(csv.DictReader(export_file))

    assert rows[0]["serial_number"] == "SN-RTD"
    assert rows[0]["value"] == "25.0"
    assert rows[0]["unit"] == "C"

    assert rows[1]["serial_number"] == "SN-PH"
    assert rows[1]["value"] == "7.1"
    assert rows[1]["unit"] == "PH"


async def test_list_files_returns_newest_file_first(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    old_file = tmp_path / "backups" / "old.csv"
    new_file = tmp_path / "backups" / "new.csv"

    old_file.write_text("old", encoding="utf-8")
    new_file.write_text("new", encoding="utf-8")

    os.utime(old_file, (1, 1))
    os.utime(new_file, (2, 2))

    files = await service.list_files()

    assert [backup_file.file_name for backup_file in files] == [
        "new.csv",
        "old.csv",
    ]


async def test_get_file_returns_resolved_backup_path(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    backup_file = tmp_path / "backups" / "readings.csv"
    backup_file.write_text("data", encoding="utf-8")

    resolved_file = await service.get_file("readings.csv")

    assert resolved_file == backup_file.resolve()


@pytest.mark.parametrize(
    "file_name",
    [
        "",
        "../secret.csv",
        "/etc/passwd",
        "nested/readings.csv",
    ],
)
async def test_unsafe_file_names_are_rejected(tmp_path, file_name):
    service, _ = make_service(tmp_path)
    await service.initialize()

    with pytest.raises(InvalidBackupFileNameError):
        await service.get_file(file_name)


async def test_symlink_escape_is_rejected(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    outside_file = tmp_path / "outside.csv"
    outside_file.write_text("secret", encoding="utf-8")

    symlink = tmp_path / "backups" / "escape.csv"
    symlink.symlink_to(outside_file)

    with pytest.raises(InvalidBackupFileNameError):
        await service.get_file("escape.csv")


async def test_missing_file_raises_typed_error(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    with pytest.raises(BackupFileNotFoundError) as error:
        await service.get_file("missing.csv")

    assert error.value.file_names == ["missing.csv"]


async def test_delete_file_removes_backup(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    backup_file = tmp_path / "backups" / "readings.csv"
    backup_file.write_text("data", encoding="utf-8")

    await service.delete_file("readings.csv")

    assert not backup_file.exists()


async def test_create_archive_contains_selected_files(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    first_file = tmp_path / "backups" / "first.csv"
    second_file = tmp_path / "backups" / "second.csv"

    first_file.write_text("first", encoding="utf-8")
    second_file.write_text("second", encoding="utf-8")

    archive = await service.create_archive(
        [
            "first.csv",
            "second.csv",
        ]
    )

    assert archive.file_name.startswith("node-hub-backups_")
    assert archive.file_name.endswith(".zip")

    with zipfile.ZipFile(io.BytesIO(archive.content)) as archive_file:
        assert archive_file.namelist() == [
            "first.csv",
            "second.csv",
        ]
        assert archive_file.read("first.csv") == b"first"
        assert archive_file.read("second.csv") == b"second"


async def test_archive_reports_every_missing_file(tmp_path):
    service, _ = make_service(tmp_path)
    await service.initialize()

    existing_file = tmp_path / "backups" / "existing.csv"
    existing_file.write_text("data", encoding="utf-8")

    with pytest.raises(BackupFileNotFoundError) as error:
        await service.create_archive(
            [
                "existing.csv",
                "missing-a.csv",
                "missing-b.csv",
            ]
        )

    assert error.value.file_names == [
        "missing-a.csv",
        "missing-b.csv",
    ]


async def test_missing_backup_directory_raises_typed_error(tmp_path):
    service, _ = make_service(tmp_path)
    with pytest.raises(BackupStorageUnavailableError):
        await service.list_files()
