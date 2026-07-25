"""Consumer-side validation tests for the frozen Node Server contract."""

from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.clients.node_schemas import (
    NodeDeviceSettingsResponse,
    NodeErrorResponse,
    NodeInventoryResponse,
    NodeReadingResponse,
    NodeStatusMessageResponse,
)

NOW = datetime(2026, 7, 20, 12, tzinfo=UTC)


def reading_payload(**overrides):
    payload = {
        "serial_number": "SN-TEST",
        "device_type": "RTD",
        "value": 25.0,
        "unit": "C",
        "timestamp": NOW,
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
    "overrides",
    [
        {},
        {"unit": "F"},
        {
            "device_type": "PH",
            "value": 7.1,
            "unit": "PH",
        },
        {
            "value": None,
            "status": "ERROR",
        },
        {
            "device_type": "PH",
            "value": None,
            "unit": "PH",
            "status": "ERROR",
        },
        {
            "device_type": "UNK",
            "value": None,
            "unit": None,
            "status": "ERROR",
        },
    ],
)
def test_node_reading_accepts_valid_contract_states(overrides):
    reading = NodeReadingResponse.model_validate(reading_payload(**overrides))

    assert reading.serial_number == "SN-TEST"


@pytest.mark.parametrize(
    "overrides",
    [
        {"unit": "PH"},
        {"unit": "K"},
        {"unit": None},
        {"device_type": "PH", "unit": "C"},
        {"device_type": "PH", "unit": None},
        {
            "device_type": "UNK",
            "value": 25.0,
            "unit": None,
            "status": "ERROR",
        },
        {
            "device_type": "UNK",
            "value": None,
            "unit": "PH",
            "status": "ERROR",
        },
        {
            "device_type": "UNK",
            "value": None,
            "unit": None,
            "status": "ONLINE",
        },
        {"value": None, "status": "ONLINE"},
        {"value": 25.0, "status": "ERROR"},
        {"status": "OFFLINE"},
        {"timestamp": datetime(2026, 7, 20, 12)},
        {"unexpected_field": True},
    ],
)
def test_node_reading_rejects_invalid_contract_states(overrides):
    with pytest.raises(ValidationError):
        NodeReadingResponse.model_validate(reading_payload(**overrides))


def test_inventory_accepts_the_frozen_serial_keyed_shape():
    inventory = NodeInventoryResponse.model_validate(
        {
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
        }
    )

    assert inventory.hostname == "test-node-server"
    assert [device.serial_number for device in inventory.devices] == [
        "SN-RTD",
        "SN-UNKNOWN",
    ]


@pytest.mark.parametrize(
    "payload",
    [
        {"hostname": "", "devices": []},
        {
            "hostname": "test-node-server",
            "devices": [],
            "unexpected": True,
        },
        {
            "hostname": "test-node-server",
            "devices": [
                {
                    "serial_number": "",
                    "device_type": "RTD",
                    "status": "ONLINE",
                }
            ],
        },
        {
            "hostname": "test-node-server",
            "devices": [
                {
                    "serial_number": "SN-RTD",
                    "device_type": "TEMPERATURE",
                    "status": "ONLINE",
                }
            ],
        },
    ],
)
def test_inventory_rejects_invalid_contract_shapes(payload):
    with pytest.raises(ValidationError):
        NodeInventoryResponse.model_validate(payload)


@pytest.mark.parametrize(
    "overrides",
    [
        {},
        {"unit": "F"},
        {"current_value": None, "status": "ERROR"},
        {
            "serial_number": "SN-PH",
            "device_type": "PH",
            "current_value": 7.1,
            "unit": "PH",
            "rtd_data_logger_enabled": None,
            "rtd_memory_has_stored_readings": None,
        },
        {
            "serial_number": "SN-PH",
            "device_type": "PH",
            "status": "ERROR",
            "current_value": None,
            "unit": "PH",
            "rtd_data_logger_enabled": None,
            "rtd_memory_has_stored_readings": None,
        },
    ],
)
def test_device_settings_accept_valid_contract_states(overrides):
    settings = NodeDeviceSettingsResponse.model_validate(settings_payload(**overrides))

    assert settings.serial_number


@pytest.mark.parametrize(
    "overrides",
    [
        {"device_type": "UNK"},
        {"unit": "PH"},
        {"unit": "K"},
        {"rtd_data_logger_enabled": None},
        {"rtd_memory_has_stored_readings": None},
        {"current_value": None, "status": "ONLINE"},
        {"current_value": 25.0, "status": "ERROR"},
        {"continuous_polling_enabled": "OFF"},
        {
            "device_type": "PH",
            "unit": "C",
            "rtd_data_logger_enabled": None,
            "rtd_memory_has_stored_readings": None,
        },
        {
            "device_type": "PH",
            "unit": "PH",
            "rtd_data_logger_enabled": False,
            "rtd_memory_has_stored_readings": None,
        },
        {"unexpected_field": True},
    ],
)
def test_device_settings_reject_invalid_contract_states(overrides):
    with pytest.raises(ValidationError):
        NodeDeviceSettingsResponse.model_validate(settings_payload(**overrides))


def test_success_action_requires_the_frozen_envelope():
    response = NodeStatusMessageResponse.model_validate(
        {
            "status": "success",
            "message": "Action scheduled",
        }
    )

    assert response.message == "Action scheduled"

    with pytest.raises(ValidationError):
        NodeStatusMessageResponse.model_validate(
            {
                "status": "ok",
                "message": "Action scheduled",
            }
        )


def test_error_response_requires_a_known_stable_code():
    response = NodeErrorResponse.model_validate(
        {
            "status": "fail",
            "code": "DEVICE_NOT_FOUND",
            "message": "Device not found",
        }
    )

    assert response.code == "DEVICE_NOT_FOUND"

    with pytest.raises(ValidationError):
        NodeErrorResponse.model_validate(
            {
                "status": "fail",
                "code": "SOMETHING_NEW",
                "message": "Unexpected failure",
            }
        )
