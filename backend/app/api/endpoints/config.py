from fastapi import APIRouter

from app.api.dependencies import ConfigServiceDependency
from app.api.error_responses import (
    CONFIG_MUTATION_ERROR_RESPONSES,
    CONFIG_READ_ERROR_RESPONSES,
    MUTATION_VALIDATION_ERROR_RESPONSES,
)
from app.domain.enums import SensorRole
from app.schemas.config import (
    AppSettings,
    AppSettingsUpdate,
    NodeConfig,
    NodeConfigUpdate,
    SensorConfigUpdate,
)

router = APIRouter()


@router.get(
    "/settings",
    response_model=AppSettings,
)
async def get_app_settings(
    config_service: ConfigServiceDependency,
) -> AppSettings:
    return await config_service.get_app_settings()


@router.patch(
    "/settings",
    response_model=AppSettings,
    responses=MUTATION_VALIDATION_ERROR_RESPONSES,
)
async def patch_app_settings(
    body: AppSettingsUpdate,
    config_service: ConfigServiceDependency,
) -> AppSettings:
    return await config_service.update_app_settings(body)


@router.get(
    "/nodes",
    response_model=list[NodeConfig],
)
async def get_nodes(
    config_service: ConfigServiceDependency,
) -> list[NodeConfig]:
    return await config_service.get_nodes()


@router.get(
    "/nodes/{node_name}",
    response_model=NodeConfig,
    responses=CONFIG_READ_ERROR_RESPONSES,
)
async def get_node(
    node_name: str,
    config_service: ConfigServiceDependency,
) -> NodeConfig:
    return await config_service.get_node(node_name)


@router.patch(
    "/nodes/{node_name}",
    response_model=NodeConfig,
    responses=CONFIG_MUTATION_ERROR_RESPONSES,
)
async def patch_node(
    node_name: str,
    body: NodeConfigUpdate,
    config_service: ConfigServiceDependency,
) -> NodeConfig:
    return await config_service.update_node(node_name, body)


@router.patch(
    "/nodes/{node_name}/sensors/{role}",
    response_model=NodeConfig,
    responses=CONFIG_MUTATION_ERROR_RESPONSES,
)
async def patch_sensor(
    node_name: str,
    role: SensorRole,
    body: SensorConfigUpdate,
    config_service: ConfigServiceDependency,
) -> NodeConfig:
    return await config_service.update_sensor(node_name, role, body)


@router.delete(
    "/nodes/{node_name}/sensor-assignments",
    response_model=NodeConfig,
    responses=CONFIG_MUTATION_ERROR_RESPONSES,
)
async def clear_sensor_assignments(
    node_name: str,
    config_service: ConfigServiceDependency,
) -> NodeConfig:
    return await config_service.clear_sensor_assignments(node_name)
