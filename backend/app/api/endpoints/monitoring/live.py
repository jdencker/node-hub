from fastapi import APIRouter

from app.api.dependencies import MonitoringServiceDependency
from app.api.error_responses import NODE_READ_ERROR_RESPONSES
from app.domain.enums import SensorRole
from app.schemas.monitoring import (
    CurrentNodeSnapshot,
    NodeReadingsAll,
    NodeSensorStatus,
    RawSensorReading,
    SensorSettings,
)

router = APIRouter()


@router.get(
    "/nodes/{node_name}/snapshot",
    response_model=CurrentNodeSnapshot,
    responses=NODE_READ_ERROR_RESPONSES,
)
async def get_current_node_snapshot(
    node_name: str,
    monitoring_service: MonitoringServiceDependency,
) -> CurrentNodeSnapshot:
    return await monitoring_service.get_current_node_snapshot(node_name)


@router.get(
    "/nodes/{node_name}/all-readings",
    response_model=NodeReadingsAll,
    responses=NODE_READ_ERROR_RESPONSES,
)
async def get_node_readings_all(
    node_name: str,
    monitoring_service: MonitoringServiceDependency,
) -> NodeReadingsAll:
    return await monitoring_service.get_readings_all(node_name)


@router.get(
    "/nodes/{node_name}/raw-readings",
    response_model=list[RawSensorReading],
    responses=NODE_READ_ERROR_RESPONSES,
)
async def get_node_raw_readings(
    node_name: str,
    monitoring_service: MonitoringServiceDependency,
) -> list[RawSensorReading]:
    return await monitoring_service.get_reading_records(node_name)


@router.get(
    "/nodes/{node_name}/sensors",
    response_model=NodeSensorStatus,
    responses=NODE_READ_ERROR_RESPONSES,
)
async def get_node_sensor_status_overview(
    node_name: str,
    monitoring_service: MonitoringServiceDependency,
) -> NodeSensorStatus:
    return await monitoring_service.get_sensor_status_overview(node_name)


@router.get(
    "/nodes/{node_name}/sensors/{role}",
    response_model=SensorSettings | None,
    responses=NODE_READ_ERROR_RESPONSES,
)
async def get_sensor_detail(
    node_name: str,
    role: SensorRole,
    monitoring_service: MonitoringServiceDependency,
) -> SensorSettings | None:
    return await monitoring_service.get_sensor_detail(node_name, role)
