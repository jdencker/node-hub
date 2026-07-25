from dataclasses import dataclass

from app.db.session import DatabaseSessionManager
from app.services.backup_service import BackupService
from app.services.config_service import ConfigService
from app.services.control_service import ControlService
from app.services.monitoring_service import MonitoringService
from app.services.scheduling_service import SchedulingService


@dataclass(frozen=True, slots=True)
class ApplicationRuntime:
    """Long-lived services and resources owned by the application."""

    db_session_manager: DatabaseSessionManager
    config_service: ConfigService
    control_service: ControlService
    monitoring_service: MonitoringService
    backup_service: BackupService
    scheduling_service: SchedulingService
