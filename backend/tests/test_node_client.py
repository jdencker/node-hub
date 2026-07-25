"""NodeClient contract tests over an in-memory HTTP transport."""

from collections.abc import Awaitable, Callable
from typing import TypeVar

import httpx
import pytest
from pydantic import ValidationError

from app.clients.node_client import NodeClient, NodeRef
from app.domain.enums import ApiErrorCode, MeasurementType, StatusEnum
from app.domain.exceptions import (
    NodeNotConfiguredError,
    NodeRequestError,
    NodeUnavailableError,
)
from app.domain.nodes import NodeActionResult, NodeDeviceType, NodeInventory
from app.domain.readings import NodeReading
from app.domain.temperature import TemperatureUnit

NODE = NodeRef(name="test-node", address="node.test:8000")
TIMESTAMP = "2026-07-20T12:00:00Z"
API_KEY = "test-api-key"

ResultT = TypeVar("ResultT")

pytestmark = pytest.mark.asyncio


async def test_node_ref_requires_a_configured_address():
    with pytest.raises(NodeNotConfiguredError) as error:
        NodeRef.for_configured_node(
            name="test-node",
            address=None,
        )

    assert error.value.node_name == "test-node"
    assert str(error.value) == "Node 'test-node' is not configured"


async def call_node(
    *,
    method: str,
    path: str,
    payload,
    invoke: Callable[[NodeClient], Awaitable[ResultT]],
    status_code: int = 200,
    api_key: str = "",
) -> tuple[ResultT, httpx.Request]:
    captured_request: httpx.Request | None = None

    def handle_request(request: httpx.Request) -> httpx.Response:
        nonlocal captured_request
        captured_request = request

        assert request.method == method
        assert str(request.url) == f"http://node.test:8000{path}"

        return httpx.Response(
            status_code=status_code,
            json=payload,
        )

    transport = httpx.MockTransport(handle_request)

    async with httpx.AsyncClient(transport=transport) as http:
        client = NodeClient(
            http,
            node_server_api_key=api_key,
        )
        result = await invoke(client)

    assert captured_request is not None
    return result, captured_request


def reading_payload(**overrides):
    payload = {
        "serial_number": "SN-TEST",
        "device_type": "RTD",
        "value": 25.0,
        "unit": "C",
        "timestamp": TIMESTAMP,
        "status": "ONLINE",
    }
    payload.update(overrides)
    return payload


def settings_payload(**overrides):
    payload = {
        "serial_number": "SN-RTD",
        "device_type": "RTD",
        "status": "ONLINE",
        "current_value": 25.0,
        "unit": "C",
        "continuous_polling_enabled": False,
        "led_enabled": True,
        "response_codes_enabled": False,
        "rtd_data_logger_enabled": False,
        "rtd_memory_has_stored_readings": False,
    }
    payload.update(overrides)
    return payload


@pytest.mark.parametrize(
    (
        "device_type",
        "value",
        "unit",
        "expected_type",
        "expected_value",
    ),
    [
        ("RTD", 25.0, "C", MeasurementType.temp, 25.0),
        ("RTD", 77.0, "F", MeasurementType.temp, 25.0),
        ("PH", 7.1, "PH", MeasurementType.ph, 7.1),
    ],
)
async def test_get_all_readings_returns_normalized_domain_readings(
    device_type,
    value,
    unit,
    expected_type,
    expected_value,
):
    payload = reading_payload(
        device_type=device_type,
        value=value,
        unit=unit,
    )

    readings, _ = await call_node(
        method="GET",
        path="/readings",
        payload=[payload],
        invoke=lambda client: client.get_all_readings(NODE),
    )

    assert len(readings) == 1
    reading = readings[0]
    assert isinstance(reading, NodeReading)
    assert reading.serial_number == "SN-TEST"
    assert reading.measurement_type is expected_type
    assert reading.value == pytest.approx(expected_value)
    assert reading.status is StatusEnum.online


async def test_get_reading_requests_one_device_by_serial_number():
    reading, _ = await call_node(
        method="GET",
        path="/devices/SN-PH/reading",
        payload=reading_payload(
            serial_number="SN-PH",
            device_type="PH",
            value=7.1,
            unit="PH",
        ),
        invoke=lambda client: client.get_reading(NODE, "SN-PH"),
    )

    assert reading.serial_number == "SN-PH"
    assert reading.measurement_type is MeasurementType.ph
    assert reading.value == pytest.approx(7.1)


async def test_get_inventory_returns_typed_domain_inventory():
    inventory, _ = await call_node(
        method="GET",
        path="/inventory",
        payload={
            "hostname": "test-node-server",
            "devices": [
                {
                    "serial_number": "SN-RTD",
                    "device_type": "RTD",
                    "status": "ONLINE",
                },
                {
                    "serial_number": "SN-UNKNOWN",
                    "device_type": "UNK",
                    "status": "ERROR",
                },
            ],
        },
        invoke=lambda client: client.get_inventory(NODE),
    )

    assert isinstance(inventory, NodeInventory)
    assert inventory.hostname == "test-node-server"
    assert isinstance(inventory.devices, tuple)
    assert inventory.devices[0].serial_number == "SN-RTD"
    assert inventory.devices[0].device_type is NodeDeviceType.rtd
    assert inventory.devices[0].status is StatusEnum.online
    assert inventory.devices[1].device_type is NodeDeviceType.unknown
    assert inventory.devices[1].status is StatusEnum.error


async def test_get_device_settings_normalizes_fahrenheit_to_celsius():
    settings, _ = await call_node(
        method="GET",
        path="/devices/SN-RTD/settings",
        payload=settings_payload(
            current_value=77.0,
            unit="F",
        ),
        invoke=lambda client: client.get_device_settings(NODE, "SN-RTD"),
    )

    assert settings is not None
    assert settings.serial_number == "SN-RTD"
    assert settings.device_type is NodeDeviceType.rtd
    assert settings.current_value == pytest.approx(25.0)
    assert settings.unit is TemperatureUnit.celsius
    assert settings.led_enabled is True
    assert settings.rtd_data_logger_enabled is False


async def test_get_ph_settings_preserves_ph_unit_and_rtd_nulls():
    settings, _ = await call_node(
        method="GET",
        path="/devices/SN-PH/settings",
        payload=settings_payload(
            serial_number="SN-PH",
            device_type="PH",
            current_value=7.1,
            unit="PH",
            rtd_data_logger_enabled=None,
            rtd_memory_has_stored_readings=None,
        ),
        invoke=lambda client: client.get_device_settings(NODE, "SN-PH"),
    )

    assert settings is not None
    assert settings.device_type is NodeDeviceType.ph
    assert settings.current_value == pytest.approx(7.1)
    assert settings.unit == "PH"
    assert settings.rtd_data_logger_enabled is None
    assert settings.rtd_memory_has_stored_readings is None


async def test_missing_device_settings_returns_none():
    settings, _ = await call_node(
        method="GET",
        path="/devices/SN-MISSING/settings",
        payload={
            "status": "fail",
            "code": "DEVICE_NOT_FOUND",
            "message": "Device not found",
        },
        status_code=404,
        invoke=lambda client: client.get_device_settings(NODE, "SN-MISSING"),
    )

    assert settings is None


async def test_flash_led_sends_api_key_and_returns_typed_action():
    result, request = await call_node(
        method="POST",
        path="/devices/SN-RTD/flash-led?seconds=8",
        payload={
            "status": "success",
            "message": "LED flash scheduled",
        },
        status_code=202,
        api_key=API_KEY,
        invoke=lambda client: client.flash_led_device(NODE, "SN-RTD", 8),
    )

    assert isinstance(result, NodeActionResult)
    assert result.status == "success"
    assert result.message == "LED flash scheduled"
    assert request.headers["X-API-Key"] == API_KEY


async def test_recover_device_returns_normalized_fresh_reading():
    reading, request = await call_node(
        method="POST",
        path="/devices/SN-RTD/recover",
        payload=reading_payload(
            serial_number="SN-RTD",
            value=77.0,
            unit="F",
        ),
        api_key=API_KEY,
        invoke=lambda client: client.recover_device(NODE, "SN-RTD"),
    )

    assert reading.serial_number == "SN-RTD"
    assert reading.measurement_type is MeasurementType.temp
    assert reading.value == pytest.approx(25.0)
    assert request.headers["X-API-Key"] == API_KEY


async def test_reboot_node_returns_typed_action():
    result, request = await call_node(
        method="POST",
        path="/reboot",
        payload={
            "status": "success",
            "message": "Reboot scheduled",
        },
        status_code=202,
        api_key=API_KEY,
        invoke=lambda client: client.reboot_node(NODE),
    )

    assert isinstance(result, NodeActionResult)
    assert result.message == "Reboot scheduled"
    assert request.headers["X-API-Key"] == API_KEY


async def test_invalid_inventory_payload_is_rejected():
    with pytest.raises(ValidationError):
        await call_node(
            method="GET",
            path="/inventory",
            payload={
                "hostname": "test-node-server",
                "devices": [],
                "unexpected": True,
            },
            invoke=lambda client: client.get_inventory(NODE),
        )


async def test_node_error_response_becomes_node_request_error():
    with pytest.raises(NodeRequestError) as error:
        await call_node(
            method="POST",
            path="/reboot",
            payload={
                "status": "fail",
                "code": "INVALID_API_KEY",
                "message": "Invalid API key",
            },
            status_code=401,
            api_key="wrong-key",
            invoke=lambda client: client.reboot_node(NODE),
        )

    assert error.value.node_name == "test-node"
    assert error.value.status_code == 401
    assert error.value.detail == "Invalid API key"
    assert error.value.error_code is ApiErrorCode.node_invalid_api_key


async def test_transport_failure_becomes_node_unavailable_error():
    async def fail_request(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    transport = httpx.MockTransport(fail_request)

    async with httpx.AsyncClient(transport=transport) as http:
        client = NodeClient(http)

        with pytest.raises(NodeUnavailableError) as error:
            await client.get_inventory(NODE)

    assert error.value.node_name == "test-node"
    assert error.value.reason == "ConnectError"
