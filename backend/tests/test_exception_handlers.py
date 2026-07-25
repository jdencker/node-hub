from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.exception_handlers import register_exception_handlers
from app.domain.enums import ApiErrorCode, SensorRole
from app.domain.exceptions import (
    InvalidIdealTemperatureError,
    NodeNotConfiguredError,
    NodeRequestError,
    SensorSerialConflictError,
)
from app.domain.temperature import TemperatureUnit
from app.schemas.config import NodeConfigUpdate


def test_unconfigured_node_returns_machine_readable_conflict():
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/node")
    async def get_node():
        raise NodeNotConfiguredError("test-node")

    with TestClient(app) as client:
        response = client.get("/node")

    assert response.status_code == 409
    assert response.json() == {
        "code": "NODE_NOT_CONFIGURED",
        "detail": "Node 'test-node' is not configured",
    }


def test_sensor_serial_conflict_identifies_its_current_assignment():
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/sensor")
    async def get_sensor():
        raise SensorSerialConflictError(
            "SN-123",
            "Node B",
            SensorRole.rtd1,
        )

    with TestClient(app) as client:
        response = client.get("/sensor")

    assert response.status_code == 409
    assert response.json() == {
        "code": "SENSOR_SERIAL_CONFLICT",
        "detail": (
            "Sensor 'SN-123' is assigned to Node B / RTD1. "
            "Unassign it there before moving it."
        ),
    }


def test_invalid_ideal_temperature_returns_typed_validation_error():
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/temperature")
    async def get_temperature():
        raise InvalidIdealTemperatureError(
            TemperatureUnit.fahrenheit,
            -328,
            1562,
        )

    with TestClient(app) as client:
        response = client.get("/temperature")

    assert response.status_code == 422
    assert response.json() == {
        "code": "INVALID_IDEAL_TEMPERATURE",
        "detail": "Ideal temperature must be between -328°F and 1562°F.",
    }


def test_node_authentication_failure_becomes_a_gateway_error():
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/node")
    async def get_node():
        raise NodeRequestError(
            "test-node",
            401,
            "Invalid API key",
            ApiErrorCode.node_invalid_api_key,
        )

    with TestClient(app) as client:
        response = client.get("/node")

    assert response.status_code == 502
    assert response.json() == {
        "code": "NODE_INVALID_API_KEY",
        "detail": (
            "Node authentication failed. Verify that the Hub and node API keys match."
        ),
    }


def test_request_validation_uses_the_error_envelope():
    app = FastAPI()
    register_exception_handlers(app)

    @app.patch("/node")
    async def patch_node(body: NodeConfigUpdate):
        return body

    with TestClient(app) as client:
        response = client.patch(
            "/node",
            json={"ideal_ph": 15},
        )

    assert response.status_code == 422
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert response.json()["detail"].startswith("body.ideal_ph:")
