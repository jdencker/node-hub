from typing import Annotated, TypeAlias

from fastapi import APIRouter, Query

from app.api.dependencies import MonitoringServiceDependency
from app.api.error_responses import VALIDATION_ERROR_RESPONSES
from app.domain.history import MAX_HISTORY_HOURS
from app.schemas.monitoring import RawSensorReading, TrendHistory

router = APIRouter()

HistoryHours: TypeAlias = Annotated[
    int,
    Query(gt=0, le=MAX_HISTORY_HOURS),
]


@router.get(
    "/trends",
    response_model=TrendHistory,
    responses=VALIDATION_ERROR_RESPONSES,
)
async def get_node_trends(
    hours: HistoryHours,
    monitoring_service: MonitoringServiceDependency,
) -> TrendHistory:
    return await monitoring_service.get_trend_history(hours)


@router.get(
    "/raw-readings",
    response_model=list[RawSensorReading],
    responses=VALIDATION_ERROR_RESPONSES,
)
async def get_raw_readings(
    hours: HistoryHours,
    monitoring_service: MonitoringServiceDependency,
) -> list[RawSensorReading]:
    return await monitoring_service.get_raw_readings_since(hours)
