from fastapi import APIRouter

from app.api.dependencies import ControlServiceDependency
from app.api.error_responses import NODE_MUTATION_ERROR_RESPONSES
from app.domain.enums import SensorRole
from app.schemas.control import (
    AutoconfigureResponse,
    FlashSensorResponse,
    NodeActionResponse,
    SensorAssignmentRequest,
    SensorAssignmentResponse,
    SensorRecoveryResponse,
)

router = APIRouter()


@router.post(
    "/nodes/{node_name}/reboot",
    response_model=NodeActionResponse,
    responses=NODE_MUTATION_ERROR_RESPONSES,
)
async def reboot_node(
    node_name: str,
    control_service: ControlServiceDependency,
) -> NodeActionResponse:
    return await control_service.reboot_node(node_name)


@router.post(
    "/nodes/{node_name}/autoconfigure",
    response_model=AutoconfigureResponse,
    responses=NODE_MUTATION_ERROR_RESPONSES,
)
async def autoconfigure_node(
    node_name: str,
    control_service: ControlServiceDependency,
) -> AutoconfigureResponse:
    return await control_service.autoconfigure_node(node_name)


@router.post(
    "/nodes/{node_name}/sensor-assignments",
    response_model=SensorAssignmentResponse,
    responses=NODE_MUTATION_ERROR_RESPONSES,
)
async def assign_sensor(
    node_name: str,
    body: SensorAssignmentRequest,
    control_service: ControlServiceDependency,
) -> SensorAssignmentResponse:
    return await control_service.assign_sensor(node_name, body)


@router.post(
    "/nodes/{node_name}/sensors/{role}/reset",
    response_model=SensorRecoveryResponse,
    responses=NODE_MUTATION_ERROR_RESPONSES,
)
async def reset_sensor(
    node_name: str,
    role: SensorRole,
    control_service: ControlServiceDependency,
) -> SensorRecoveryResponse:
    return await control_service.reset_sensor(node_name, role)


@router.post(
    "/nodes/{node_name}/sensors/{role}/flash",
    response_model=FlashSensorResponse,
    responses=NODE_MUTATION_ERROR_RESPONSES,
)
async def flash_sensor_led(
    node_name: str,
    role: SensorRole,
    control_service: ControlServiceDependency,
) -> FlashSensorResponse:
    return await control_service.flash_sensor_led(node_name, role)
