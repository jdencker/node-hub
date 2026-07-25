from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock

import httpx
import pytest

import app.core.lifespan as lifespan_module
from app.core.config import settings
from app.core.runtime import ApplicationRuntime
from app.db.session import DatabaseSessionManager
from app.services.backup_service import BackupService
from app.services.config_service import ConfigService
from app.services.control_service import ControlService
from app.services.monitoring_service import MonitoringService
from app.services.scheduling_service import SchedulingService


@pytest.fixture
def runtime_dependencies(monkeypatch):
    db_session_manager = Mock(spec=DatabaseSessionManager)
    db_session_manager.dispose = AsyncMock()

    session = Mock()
    session_context = MagicMock()
    session_context.__aenter__ = AsyncMock(return_value=session)
    session_context.__aexit__ = AsyncMock(return_value=False)
    db_session_manager.session_factory = Mock(return_value=session_context)

    database_manager_factory = Mock(return_value=db_session_manager)
    seed_db = AsyncMock()
    backup_initialize = AsyncMock()
    scheduling_start = AsyncMock()

    monkeypatch.setattr(
        lifespan_module,
        "DatabaseSessionManager",
        database_manager_factory,
    )
    monkeypatch.setattr(
        lifespan_module,
        "seed_db",
        seed_db,
    )
    monkeypatch.setattr(
        lifespan_module.BackupService,
        "initialize",
        backup_initialize,
    )
    monkeypatch.setattr(
        lifespan_module.SchedulingService,
        "start",
        scheduling_start,
    )

    return SimpleNamespace(
        db_session_manager=db_session_manager,
        database_manager_factory=database_manager_factory,
        session=session,
        seed_db=seed_db,
        backup_initialize=backup_initialize,
        scheduling_start=scheduling_start,
    )


@pytest.mark.asyncio
async def test_build_application_runtime_wires_and_starts_services(
    runtime_dependencies,
):
    http = Mock(spec=httpx.AsyncClient)

    runtime = await lifespan_module.build_application_runtime(http)

    assert isinstance(runtime, ApplicationRuntime)
    assert isinstance(runtime.config_service, ConfigService)
    assert isinstance(runtime.control_service, ControlService)
    assert isinstance(runtime.monitoring_service, MonitoringService)
    assert isinstance(runtime.backup_service, BackupService)
    assert isinstance(runtime.scheduling_service, SchedulingService)

    runtime_dependencies.database_manager_factory.assert_called_once_with(
        settings.database_url,
        echo=settings.debug,
    )
    runtime_dependencies.seed_db.assert_awaited_once_with(
        runtime_dependencies.session,
        settings.bootstrap_node_names,
    )
    runtime_dependencies.backup_initialize.assert_awaited_once_with()
    runtime_dependencies.scheduling_start.assert_awaited_once_with()


@pytest.mark.asyncio
async def test_build_application_runtime_disposes_database_on_failure(
    runtime_dependencies,
):
    runtime_dependencies.scheduling_start.side_effect = RuntimeError("scheduler failed")

    with pytest.raises(RuntimeError, match="scheduler failed"):
        await lifespan_module.build_application_runtime(Mock(spec=httpx.AsyncClient))

    runtime_dependencies.db_session_manager.dispose.assert_awaited_once_with()


@pytest.mark.asyncio
async def test_shutdown_disposes_database_when_scheduler_shutdown_fails():
    db_session_manager = Mock(spec=DatabaseSessionManager)
    db_session_manager.dispose = AsyncMock()

    scheduling_service = Mock(spec=SchedulingService)
    scheduling_service.shutdown.side_effect = RuntimeError("shutdown failed")

    runtime = ApplicationRuntime(
        db_session_manager=db_session_manager,
        config_service=Mock(spec=ConfigService),
        control_service=Mock(spec=ControlService),
        monitoring_service=Mock(spec=MonitoringService),
        backup_service=Mock(spec=BackupService),
        scheduling_service=scheduling_service,
    )

    with pytest.raises(RuntimeError, match="shutdown failed"):
        await lifespan_module.shutdown_application_runtime(runtime)

    db_session_manager.dispose.assert_awaited_once_with()
