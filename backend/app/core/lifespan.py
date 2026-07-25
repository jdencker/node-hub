import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI

from app.clients.node_client import NodeClient
from app.core.config import settings
from app.core.runtime import ApplicationRuntime
from app.db.seed import seed_db
from app.db.session import DatabaseSessionManager
from app.repositories.measurement_repository import MeasurementRepository
from app.repositories.node_repository import NodeRepository
from app.repositories.settings_repository import SettingsRepository
from app.services.backup_service import BackupService
from app.services.config_service import ConfigService
from app.services.control_service import ControlService
from app.services.monitoring_service import MonitoringService
from app.services.recording_service import RecordingService
from app.services.scheduling_service import SchedulingService

logger = logging.getLogger(__name__)


async def build_application_runtime(http: httpx.AsyncClient) -> ApplicationRuntime:
    """Construct and start the application's runtime dependencies."""

    db_session_manager = DatabaseSessionManager(
        settings.database_url,
        echo=settings.debug,
    )

    try:
        async with db_session_manager.session_factory() as session:
            await seed_db(session, settings.bootstrap_node_names)

        node_client = NodeClient(
            http,
            node_server_api_key=settings.node_server_api_key.get_secret_value(),
        )

        measurement_repository = MeasurementRepository(db_session_manager)
        node_repository = NodeRepository(db_session_manager)
        settings_repository = SettingsRepository(db_session_manager)

        config_service = ConfigService(
            node_repository,
            settings_repository,
            default_flash_seconds=settings.default_flash_seconds,
            default_temperature_unit=settings.default_temperature_unit,
            default_chart_history_hours=settings.default_chart_history_hours,
        )
        control_service = ControlService(
            node_client,
            node_repository,
            settings_repository,
            default_flash_seconds=settings.default_flash_seconds,
            default_temperature_unit=settings.default_temperature_unit,
        )
        monitoring_service = MonitoringService(
            node_client,
            node_repository,
            measurement_repository,
            settings_repository,
            default_temperature_unit=settings.default_temperature_unit,
        )
        recording_service = RecordingService(
            node_client,
            node_repository,
            measurement_repository,
        )
        backup_service = BackupService(
            measurement_repository,
            backup_directory=settings.backup_directory,
            time_zone=settings.time_zone,
            archive_name_prefix=settings.backup_archive_name_prefix,
        )
        scheduling_service = SchedulingService(
            recording_service,
            backup_service,
            settings_repository,
            time_zone=settings.time_zone,
            default_recording_interval_minutes=(
                settings.default_recording_interval_minutes
            ),
        )

        await backup_service.initialize()
        await scheduling_service.start()

        logger.info("Application dependencies initialized.")

        return ApplicationRuntime(
            db_session_manager=db_session_manager,
            config_service=config_service,
            control_service=control_service,
            monitoring_service=monitoring_service,
            backup_service=backup_service,
            scheduling_service=scheduling_service,
        )

    except Exception:
        await db_session_manager.dispose()
        raise


async def shutdown_application_runtime(runtime: ApplicationRuntime) -> None:
    """Stop application services and release owned resources."""

    logger.info("Hub shutdown procedure beginning.")

    try:
        runtime.scheduling_service.shutdown()
    finally:
        await runtime.db_session_manager.dispose()

    logger.info("Hub shut down.")


@asynccontextmanager
async def app_lifespan(app: FastAPI):
    async with httpx.AsyncClient() as http:
        runtime = await build_application_runtime(http)
        app.state.runtime = runtime

        try:
            yield
        finally:
            await shutdown_application_runtime(runtime)
