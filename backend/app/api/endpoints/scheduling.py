from typing import Annotated

from fastapi import APIRouter, Path

from app.api.dependencies import SchedulingServiceDependency
from app.api.error_responses import (
    MUTATION_VALIDATION_ERROR_RESPONSES,
    VALIDATION_ERROR_RESPONSES,
)
from app.schemas.common import MessageResponse
from app.schemas.scheduling import ScheduledIntervalsResponse

router = APIRouter()


@router.post(
    "/record-measurements",
    response_model=MessageResponse,
    responses=MUTATION_VALIDATION_ERROR_RESPONSES,
)
async def record_measurements(
    scheduling_service: SchedulingServiceDependency,
) -> MessageResponse:
    await scheduling_service.trigger_recording()
    return MessageResponse(message="Node measurements recorded.")


@router.put(
    "/interval/recording/{minutes}",
    response_model=MessageResponse,
    responses=MUTATION_VALIDATION_ERROR_RESPONSES,
)
async def set_recording_interval(
    minutes: Annotated[int, Path(gt=0, le=1440)],
    scheduling_service: SchedulingServiceDependency,
) -> MessageResponse:
    await scheduling_service.set_recording_interval(minutes)
    return MessageResponse(message=f"Measurement interval set to {minutes} minute(s).")


@router.get(
    "/intervals",
    response_model=ScheduledIntervalsResponse,
    responses=VALIDATION_ERROR_RESPONSES,
)
async def get_intervals(
    scheduling_service: SchedulingServiceDependency,
) -> ScheduledIntervalsResponse:
    return ScheduledIntervalsResponse(results=scheduling_service.get_intervals())
