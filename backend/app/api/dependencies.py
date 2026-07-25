from typing import Annotated

from fastapi import Depends, Request

from app.core.runtime import ApplicationRuntime
from app.services.backup_service import BackupService
from app.services.config_service import ConfigService
from app.services.control_service import ControlService
from app.services.monitoring_service import MonitoringService
from app.services.scheduling_service import SchedulingService


def get_application_runtime(request: Request) -> ApplicationRuntime:
    return request.app.state.runtime


ApplicationRuntimeDependency = Annotated[
    ApplicationRuntime,
    Depends(get_application_runtime),
]


def get_config_service(runtime: ApplicationRuntimeDependency) -> ConfigService:
    return runtime.config_service


ConfigServiceDependency = Annotated[
    ConfigService,
    Depends(get_config_service),
]


def get_control_service(runtime: ApplicationRuntimeDependency) -> ControlService:
    return runtime.control_service


ControlServiceDependency = Annotated[
    ControlService,
    Depends(get_control_service),
]


def get_monitoring_service(runtime: ApplicationRuntimeDependency) -> MonitoringService:
    return runtime.monitoring_service


MonitoringServiceDependency = Annotated[
    MonitoringService,
    Depends(get_monitoring_service),
]


def get_backup_service(runtime: ApplicationRuntimeDependency) -> BackupService:
    return runtime.backup_service


BackupServiceDependency = Annotated[
    BackupService,
    Depends(get_backup_service),
]


def get_scheduling_service(runtime: ApplicationRuntimeDependency) -> SchedulingService:
    return runtime.scheduling_service


SchedulingServiceDependency = Annotated[
    SchedulingService,
    Depends(get_scheduling_service),
]
