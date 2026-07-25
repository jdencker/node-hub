from contextlib import suppress
from zoneinfo import ZoneInfo

from apscheduler.jobstores.base import JobLookupError
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.repositories.settings_repository import SettingsRepository
from app.schemas.scheduling import ScheduledInterval
from app.services.backup_service import BackupService
from app.services.recording_service import RecordingService

RECORDING_JOB_ID = "record_measurements_job"
CSV_EXPORT_JOB_ID = "export_daily_csv_job"
RECORDING_INTERVAL_KEY = "recording_interval_minutes"


class SchedulingService:
    """Own the Hub scheduler and its database-backed measurement cadence."""

    def __init__(
        self,
        recording_service: RecordingService,
        backup_service: BackupService,
        settings_repository: SettingsRepository,
        *,
        time_zone: str,
        default_recording_interval_minutes: int,
    ):
        self._recording_service = recording_service
        self._backup_service = backup_service
        self._settings_repository = settings_repository
        self._default_recording_interval_minutes = default_recording_interval_minutes
        self._timezone = ZoneInfo(time_zone)
        self._scheduler = AsyncIOScheduler(timezone=self._timezone)

    async def start(self) -> None:
        """Start scheduled acquisition using the persisted cadence or its default."""

        recording_minutes = await self._settings_repository.get_int(
            RECORDING_INTERVAL_KEY,
            self._default_recording_interval_minutes,
        )
        self._scheduler.start()
        self._reschedule_recording(recording_minutes)

        # Export the prior local day shortly after midnight. A generous grace
        # window covers a Hub that was temporarily unavailable at 00:05.
        self._scheduler.add_job(
            self._backup_service.export_prior_day,
            trigger="cron",
            hour=0,
            minute=5,
            misfire_grace_time=3600,
            id=CSV_EXPORT_JOB_ID,
        )

    def shutdown(self) -> None:
        self._scheduler.shutdown(wait=False)

    def _reschedule_recording(self, minutes: int) -> None:
        with suppress(JobLookupError):
            self._scheduler.remove_job(RECORDING_JOB_ID)
        self._scheduler.add_job(
            self._recording_service.record_all_measurements,
            trigger="interval",
            minutes=minutes,
            misfire_grace_time=30,
            id=RECORDING_JOB_ID,
        )

    async def set_recording_interval(self, minutes: int) -> None:
        """Persist and apply the cadence for raw rows and node trend reports."""

        self._reschedule_recording(minutes)
        await self._settings_repository.set(
            RECORDING_INTERVAL_KEY,
            str(minutes),
        )

    def get_intervals(self) -> list[ScheduledInterval]:
        return [
            ScheduledInterval(
                job_id=job.id,
                interval_minutes=job.trigger.interval.total_seconds() / 60,
            )
            for job in self._scheduler.get_jobs()
            if isinstance(job.trigger, IntervalTrigger)
        ]

    async def trigger_recording(self) -> None:
        await self._recording_service.record_all_measurements()
