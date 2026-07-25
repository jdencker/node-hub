from unittest.mock import AsyncMock, Mock

import pytest

from app.repositories.settings_repository import SettingsRepository
from app.services.backup_service import BackupService
from app.services.recording_service import RecordingService
from app.services.scheduling_service import (
    RECORDING_INTERVAL_KEY,
    RECORDING_JOB_ID,
    SchedulingService,
)

pytestmark = pytest.mark.asyncio


def make_service() -> tuple[
    SchedulingService,
    Mock,
    Mock,
]:
    recording_service = Mock(spec=RecordingService)
    recording_service.record_all_measurements = AsyncMock()

    backup_service = Mock(spec=BackupService)
    backup_service.export_prior_day = AsyncMock()

    settings_repository = Mock(spec=SettingsRepository)
    settings_repository.get_int = AsyncMock(return_value=15)
    settings_repository.set = AsyncMock()

    service = SchedulingService(
        recording_service,
        backup_service,
        settings_repository,
        time_zone="America/Chicago",
        default_recording_interval_minutes=20,
    )
    return service, recording_service, settings_repository


async def test_scheduler_uses_one_persisted_measurement_cadence():
    service, _, settings_repository = make_service()

    await service.start()
    try:
        settings_repository.get_int.assert_awaited_once_with(
            RECORDING_INTERVAL_KEY,
            20,
        )
        assert [interval.model_dump() for interval in service.get_intervals()] == [
            {
                "job_id": RECORDING_JOB_ID,
                "interval_minutes": 15.0,
            }
        ]
    finally:
        service.shutdown()


async def test_reschedule_persists_the_new_measurement_cadence():
    service, _, settings_repository = make_service()

    await service.start()
    try:
        await service.set_recording_interval(30)

        settings_repository.set.assert_awaited_once_with(
            RECORDING_INTERVAL_KEY,
            "30",
        )
        assert service.get_intervals()[0].interval_minutes == 30.0
    finally:
        service.shutdown()


async def test_manual_trigger_records_the_combined_measurement_batch():
    service, recording_service, _ = make_service()

    await service.trigger_recording()

    recording_service.record_all_measurements.assert_awaited_once_with()
