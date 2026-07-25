from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.dependencies import get_monitoring_service
from app.api.endpoints.monitoring.history import MAX_HISTORY_HOURS, router
from app.domain.temperature import TemperatureUnit
from app.schemas.monitoring import TrendHistory
from app.services.monitoring_service import MonitoringService


@pytest.fixture
def api():
    app = FastAPI()
    app.include_router(router)

    monitoring_service = Mock(spec=MonitoringService)
    monitoring_service.get_trend_history = AsyncMock(
        return_value=TrendHistory(
            hours=24,
            bucket_minutes=5,
            temperature_unit=TemperatureUnit.fahrenheit,
            points=[],
        )
    )
    monitoring_service.get_raw_readings_since = AsyncMock(return_value=[])
    app.dependency_overrides[get_monitoring_service] = lambda: monitoring_service

    with TestClient(app) as client:
        yield client, monitoring_service

    app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "path",
    [
        "/trends",
        "/raw-readings",
    ],
)
def test_history_window_cannot_exceed_one_year(api, path):
    client, monitoring_service = api

    response = client.get(
        path,
        params={"hours": MAX_HISTORY_HOURS + 1},
    )

    assert response.status_code == 422
    monitoring_service.get_trend_history.assert_not_awaited()
    monitoring_service.get_raw_readings_since.assert_not_awaited()


def test_maximum_history_window_is_accepted(api):
    client, monitoring_service = api

    response = client.get(
        "/trends",
        params={"hours": MAX_HISTORY_HOURS},
    )

    assert response.status_code == 200
    assert response.json() == {
        "hours": 24,
        "bucket_minutes": 5,
        "temperature_unit": "F",
        "points": [],
    }
    monitoring_service.get_trend_history.assert_awaited_once_with(MAX_HISTORY_HOURS)
