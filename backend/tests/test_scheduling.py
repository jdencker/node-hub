"""HTTP translation tests for scheduling and backup endpoints."""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.dependencies import (
    get_backup_service,
    get_scheduling_service,
)
from app.api.endpoints import backups, scheduling
from app.api.exception_handlers import register_exception_handlers
from app.domain.backup_files import (
    BackupArchive,
    BackupExportResult,
    BackupFileInfo,
)
from app.domain.exceptions import (
    BackupFileNotFoundError,
    BackupStorageUnavailableError,
    InvalidBackupFileNameError,
)
from app.services.backup_service import BackupService
from app.services.scheduling_service import SchedulingService


@pytest.fixture
def api(tmp_path):
    app = FastAPI()
    app.include_router(scheduling.router, prefix="/scheduling")
    app.include_router(backups.router)
    register_exception_handlers(app)

    backup_service = Mock(spec=BackupService)
    backup_service.list_files = AsyncMock(return_value=[])
    backup_service.export_day = AsyncMock(
        return_value=BackupExportResult(
            file_name=None,
            rows=0,
        )
    )
    backup_service.create_archive = AsyncMock()
    backup_service.get_file = AsyncMock()
    backup_service.delete_file = AsyncMock()

    scheduling_service = Mock(spec=SchedulingService)
    scheduling_service.trigger_recording = AsyncMock()
    scheduling_service.set_recording_interval = AsyncMock()
    scheduling_service.get_intervals = Mock(return_value=[])

    app.dependency_overrides[get_backup_service] = lambda: backup_service
    app.dependency_overrides[get_scheduling_service] = lambda: scheduling_service

    with TestClient(app) as client:
        yield (
            client,
            backup_service,
            scheduling_service,
            tmp_path,
        )

    app.dependency_overrides.clear()


def test_record_measurements_returns_typed_message(api):
    client, _, scheduling_service, _ = api

    response = client.post("/scheduling/record-measurements")

    assert response.status_code == 200
    assert response.json() == {"message": "Node measurements recorded."}
    scheduling_service.trigger_recording.assert_awaited_once_with()


def test_set_recording_interval_returns_typed_message(api):
    client, _, scheduling_service, _ = api

    response = client.put("/scheduling/interval/recording/30")

    assert response.status_code == 200
    assert response.json() == {"message": ("Measurement interval set to 30 minute(s).")}
    scheduling_service.set_recording_interval.assert_awaited_once_with(30)


def test_get_intervals_returns_typed_envelope(api):
    client, _, scheduling_service, _ = api
    scheduling_service.get_intervals.return_value = [
        {
            "job_id": "record_measurements_job",
            "interval_minutes": 20.0,
        }
    ]

    response = client.get("/scheduling/intervals")

    assert response.status_code == 200
    assert response.json() == {
        "results": [
            {
                "job_id": "record_measurements_job",
                "interval_minutes": 20.0,
            }
        ]
    }


def test_list_backups_translates_service_results(api):
    client, backup_service, _, _ = api
    backup_service.list_files.return_value = [
        BackupFileInfo(
            file_name="2026-07-20_readings.csv",
            last_modified=datetime(
                2026,
                7,
                20,
                12,
                tzinfo=UTC,
            ),
        )
    ]

    response = client.get("/backups")

    assert response.status_code == 200
    assert response.json() == [
        {
            "file_name": "2026-07-20_readings.csv",
            "last_modified": "2026-07-20T12:00:00Z",
        }
    ]


@pytest.mark.parametrize(
    (
        "result",
        "expected_message",
    ),
    [
        (
            BackupExportResult(
                file_name=None,
                rows=0,
            ),
            ("No readings recorded today — nothing to export."),
        ),
        (
            BackupExportResult(
                file_name="2026-07-20_readings.csv",
                rows=12,
            ),
            ("Exported 12 reading(s) to 2026-07-20_readings.csv."),
        ),
    ],
)
def test_export_backup_returns_typed_result(
    api,
    result,
    expected_message,
):
    client, backup_service, _, _ = api
    backup_service.export_day.return_value = result

    response = client.post("/backups/export")

    assert response.status_code == 200
    assert response.json() == {
        "message": expected_message,
        "file_name": result.file_name,
        "rows": result.rows,
    }


def test_download_archive_returns_service_content(api):
    client, backup_service, _, _ = api
    backup_service.create_archive.return_value = BackupArchive(
        file_name="node-hub-backup_2026-07-20.zip",
        content=b"zip-data",
    )

    response = client.post(
        "/backups/archive",
        json={
            "file_names": [
                "first.csv",
                "second.csv",
            ]
        },
    )

    assert response.status_code == 200
    assert response.content == b"zip-data"
    assert (
        'filename="node-hub-backup_2026-07-20.zip"'
        in response.headers["content-disposition"]
    )
    backup_service.create_archive.assert_awaited_once_with(
        [
            "first.csv",
            "second.csv",
        ]
    )


def test_download_backup_returns_resolved_file(api):
    client, backup_service, _, tmp_path = api
    backup_file = tmp_path / "readings.csv"
    backup_file.write_text(
        "node_name,value\nA-Node,25.0\n",
        encoding="utf-8",
    )
    backup_service.get_file.return_value = backup_file

    response = client.get("/backups/readings.csv")

    assert response.status_code == 200
    assert response.text == ("node_name,value\nA-Node,25.0\n")
    assert 'filename="readings.csv"' in response.headers["content-disposition"]


def test_delete_backup_returns_typed_detail(api):
    client, backup_service, _, _ = api

    response = client.delete("/backups/readings.csv")

    assert response.status_code == 200
    assert response.json() == {"detail": ("File 'readings.csv' successfully deleted.")}
    backup_service.delete_file.assert_awaited_once_with("readings.csv")


def test_invalid_backup_name_becomes_400(api):
    client, backup_service, _, _ = api
    backup_service.create_archive.side_effect = InvalidBackupFileNameError(
        "../secret.csv"
    )

    response = client.post(
        "/backups/archive",
        json={"file_names": ["../secret.csv"]},
    )

    assert response.status_code == 400
    assert response.json() == {
        "code": "INVALID_BACKUP_FILE_NAME",
        "detail": "Invalid backup file name.",
    }


def test_missing_backup_becomes_404(api):
    client, backup_service, _, _ = api
    backup_service.get_file.side_effect = BackupFileNotFoundError(["missing.csv"])

    response = client.get("/backups/missing.csv")

    assert response.status_code == 404
    assert response.json() == {
        "code": "BACKUP_FILE_NOT_FOUND",
        "detail": "File(s) not found: missing.csv",
    }


def test_unavailable_backup_storage_becomes_500(api):
    client, backup_service, _, _ = api
    backup_service.list_files.side_effect = BackupStorageUnavailableError(
        "directory unavailable"
    )

    response = client.get("/backups")

    assert response.status_code == 500
    assert response.json() == {
        "code": "BACKUP_STORAGE_UNAVAILABLE",
        "detail": "Backup storage unavailable.",
    }
