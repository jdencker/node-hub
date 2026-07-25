from dataclasses import dataclass
from typing import Literal, Self

import httpx
from pydantic import TypeAdapter

from app.clients.node_schemas import (
    NodeDeviceSettingsResponse,
    NodeErrorResponse,
    NodeInventoryResponse,
    NodeReadingResponse,
    NodeStatusMessageResponse,
)
from app.domain.enums import ApiErrorCode, MeasurementType, StatusEnum
from app.domain.exceptions import (
    NodeNotConfiguredError,
    NodeRequestError,
    NodeUnavailableError,
)
from app.domain.nodes import (
    NodeActionResult,
    NodeDeviceSettings,
    NodeDeviceType,
    NodeInventory,
    NodeInventoryDevice,
)
from app.domain.readings import NodeReading
from app.domain.temperature import Temperature, TemperatureUnit

NODE_READINGS_ADAPTER = TypeAdapter(list[NodeReadingResponse])

NODE_ERROR_CODE_MAP = {
    "INVALID_API_KEY": ApiErrorCode.node_invalid_api_key,
    "DEVICE_NOT_FOUND": ApiErrorCode.node_device_not_found,
    "DEVICE_CONFLICT": ApiErrorCode.node_device_conflict,
    "DEVICE_UNAVAILABLE": ApiErrorCode.node_device_unavailable,
    "BUS_UNAVAILABLE": ApiErrorCode.node_bus_unavailable,
    "SERVICE_UNAVAILABLE": ApiErrorCode.node_service_unavailable,
    "VALIDATION_ERROR": ApiErrorCode.node_validation_error,
}


@dataclass(frozen=True, slots=True)
class NodeRef:
    """Validated addressing information required to contact one node."""

    name: str
    address: str

    @classmethod
    def for_configured_node(
        cls,
        name: str,
        address: str | None,
    ) -> Self:
        if not address:
            raise NodeNotConfiguredError(name)

        return cls(
            name=name,
            address=address,
        )


class NodeClient:
    """HTTP gateway to the node API.

    Owns base URLs, timeouts, auth headers, and error handling.

    The node's API is serial-keyed: every device is addressed by its FTDI
    serial number. Role names (PH, RTD1...) do not exist on the node — they
    are hub concepts, mapped in the hub's database.
    """

    # Default read timeout must comfortably exceed a node's hot-plug adoption
    # pass (~8s of device setup runs inside the /readings request that first
    # sees a new device) plus one reading (~1s). Proven by the 2026-07-15
    # yank tests: the poll that adopts is slow; the next is normal.
    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        timeout: float = 20.0,
        node_server_api_key: str = "",
    ):
        self._http = http
        self._timeout = httpx.Timeout(timeout, connect=5.0)
        # Recovery re-claims the device and proves it with a fresh read (~10s).
        self._recover_timeout = httpx.Timeout(30.0, connect=5.0)
        # Sent as X-API-Key on mutating node routes when configured. Empty key
        # = no header (a node without a key allows mutations and logs a warning).
        self._node_server_api_key = node_server_api_key

    # ------------------------------ plumbing ------------------------------ #

    def _build_url(self, node: NodeRef, path: str) -> str:
        return f"http://{node.address}{path}"

    def _headers(self) -> dict[str, str]:
        if self._node_server_api_key:
            return {"X-API-Key": self._node_server_api_key}
        return {}

    @staticmethod
    def _error_response(
        response: httpx.Response,
    ) -> tuple[ApiErrorCode, str]:
        try:
            body = response.json()
        except ValueError:
            detail = response.text or f"Node returned HTTP {response.status_code}"
            return ApiErrorCode.node_request_failed, detail

        try:
            node_error = NodeErrorResponse.model_validate(body)
        except ValueError:
            if isinstance(body, dict) and isinstance(body.get("message"), str):
                detail = body["message"]
            else:
                detail = f"Node returned HTTP {response.status_code}"

            return ApiErrorCode.node_request_failed, detail

        return NODE_ERROR_CODE_MAP[node_error.code], node_error.message

    def _handle(self, node: NodeRef, resp: httpx.Response) -> httpx.Response:
        try:
            resp.raise_for_status()
        except httpx.HTTPStatusError as e:
            error_code, detail = self._error_response(resp)
            raise NodeRequestError(
                node.name,
                resp.status_code,
                detail,
                error_code,
            ) from e
        return resp

    async def _get(self, node: NodeRef, path: str) -> httpx.Response:
        try:
            return await self._http.get(
                self._build_url(node, path), timeout=self._timeout
            )
        except httpx.RequestError as e:
            raise NodeUnavailableError(node.name, type(e).__name__) from e

    async def _post(
        self, node: NodeRef, path: str, *, timeout: httpx.Timeout | None = None
    ) -> httpx.Response:
        try:
            return await self._http.post(
                self._build_url(node, path),
                headers=self._headers(),
                timeout=timeout or self._timeout,
            )
        except httpx.RequestError as e:
            raise NodeUnavailableError(node.name, type(e).__name__) from e

    # ---------------- semantic methods: one per node endpoint ---------------- #

    @staticmethod
    def _to_node_reading(response: NodeReadingResponse) -> NodeReading:
        value = response.value

        if response.device_type == "RTD":
            if response.unit not in {"C", "F"}:
                raise ValueError("Validated RTD reading has no temperature unit")

            measurement_type = MeasurementType.temp

            if value is not None:
                value = Temperature.from_value(
                    value,
                    TemperatureUnit(response.unit),
                ).celsius

        elif response.device_type == "PH":
            measurement_type = MeasurementType.ph
        else:
            measurement_type = None

        return NodeReading(
            serial_number=response.serial_number,
            measurement_type=measurement_type,
            value=value,
            timestamp=response.timestamp,
            status=StatusEnum(response.status),
        )

    @staticmethod
    def _to_inventory(response: NodeInventoryResponse) -> NodeInventory:
        return NodeInventory(
            hostname=response.hostname,
            devices=tuple(
                NodeInventoryDevice(
                    serial_number=device.serial_number,
                    device_type=NodeDeviceType(device.device_type),
                    status=StatusEnum(device.status),
                )
                for device in response.devices
            ),
        )

    @staticmethod
    def _to_device_settings(
        response: NodeDeviceSettingsResponse,
    ) -> NodeDeviceSettings:
        device_type = NodeDeviceType(response.device_type)
        current_value = response.current_value

        if device_type is NodeDeviceType.rtd:
            source_unit = TemperatureUnit(response.unit)

            if current_value is not None:
                current_value = Temperature.from_value(
                    current_value,
                    source_unit,
                ).celsius

            unit: TemperatureUnit | Literal["PH"] = TemperatureUnit.celsius
        else:
            unit = "PH"

        return NodeDeviceSettings(
            serial_number=response.serial_number,
            device_type=device_type,
            status=StatusEnum(response.status),
            current_value=current_value,
            unit=unit,
            continuous_polling_enabled=response.continuous_polling_enabled,
            led_enabled=response.led_enabled,
            response_codes_enabled=response.response_codes_enabled,
            rtd_data_logger_enabled=response.rtd_data_logger_enabled,
            rtd_memory_has_stored_readings=response.rtd_memory_has_stored_readings,
        )

    @staticmethod
    def _to_action_result(
        response: NodeStatusMessageResponse,
    ) -> NodeActionResult:
        return NodeActionResult(
            status=response.status,
            message=response.message,
        )

    async def get_all_readings(self, node: NodeRef) -> list[NodeReading]:
        resp = await self._get(node, "/readings")
        payload = self._handle(node, resp).json()
        wire_readings = NODE_READINGS_ADAPTER.validate_python(payload)

        return [self._to_node_reading(reading) for reading in wire_readings]

    async def get_reading(
        self,
        node: NodeRef,
        serial_number: str,
    ) -> NodeReading:
        response = await self._get(
            node,
            f"/devices/{serial_number}/reading",
        )
        payload = self._handle(node, response).json()
        wire_reading = NodeReadingResponse.model_validate(payload)
        return self._to_node_reading(wire_reading)

    async def get_inventory(self, node: NodeRef) -> NodeInventory:
        response = await self._get(node, "/inventory")
        payload = self._handle(node, response).json()
        wire_inventory = NodeInventoryResponse.model_validate(payload)

        return self._to_inventory(wire_inventory)

    async def get_device_settings(
        self,
        node: NodeRef,
        serial_number: str,
    ) -> NodeDeviceSettings | None:
        response = await self._get(
            node,
            f"/devices/{serial_number}/settings",
        )

        if response.status_code == 404:
            return None

        payload = self._handle(node, response).json()
        wire_settings = NodeDeviceSettingsResponse.model_validate(payload)

        return self._to_device_settings(wire_settings)

    async def flash_led_device(
        self,
        node: NodeRef,
        serial_number: str,
        seconds: int,
    ) -> NodeActionResult:
        response = await self._post(
            node,
            path=f"/devices/{serial_number}/flash-led?seconds={seconds}",
        )
        payload = self._handle(node, response).json()
        wire_result = NodeStatusMessageResponse.model_validate(payload)

        return self._to_action_result(wire_result)

    async def recover_device(
        self,
        node: NodeRef,
        serial_number: str,
    ) -> NodeReading:
        response = await self._post(
            node,
            f"/devices/{serial_number}/recover",
            timeout=self._recover_timeout,
        )
        payload = self._handle(node, response).json()
        wire_reading = NodeReadingResponse.model_validate(payload)

        return self._to_node_reading(wire_reading)

    async def reboot_node(self, node: NodeRef) -> NodeActionResult:
        response = await self._post(
            node,
            path="/reboot",
        )
        payload = self._handle(node, response).json()
        wire_result = NodeStatusMessageResponse.model_validate(payload)

        return self._to_action_result(wire_result)
