from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.domain.enums import MeasurementType, SensorRole, StatusEnum
from app.domain.nodes import NodeDeviceType
from app.domain.temperature import TemperatureUnit


class NodeReport(BaseModel):
    """One aggregated point for a node."""

    node_name: str
    timestamp: datetime
    ph: float | None
    temp: float | None
    temperature_unit: TemperatureUnit


class MeasurementSummary(BaseModel):
    average: float
    minimum: float
    maximum: float


class NodeTrendPoint(BaseModel):
    node_name: str
    timestamp: datetime
    ph: MeasurementSummary | None
    temperature: MeasurementSummary | None


class TrendHistory(BaseModel):
    hours: int
    bucket_minutes: int
    temperature_unit: TemperatureUnit
    points: list[NodeTrendPoint]


class CurrentNodeSnapshot(NodeReport):
    """Live node values and their distance from configured ideals.

    The within-tolerance flags are hub-computed (inclusive bounds) so every
    client colors deviations identically; null when the node has no ideal,
    no tolerance, or no reading for that measurement.
    """

    ph_diff: float | None
    temp_diff: float | None
    ph_within_tolerance: bool | None
    temp_within_tolerance: bool | None
    assignment_attention_count: int


class NodeReadingsAll(BaseModel):
    """Every sensor reading on a node at one point in time."""

    node_name: str
    timestamp: datetime
    ph: float | None = None
    rtd1: float | None = None
    rtd2: float | None = None
    rtd3: float | None = None
    temperature_unit: TemperatureUnit


class RawSensorReading(BaseModel):
    """One role-keyed sensor reading exposed by the Hub API."""

    node_name: str
    role: SensorRole
    serial_number: str | None
    type: MeasurementType
    value: float | None
    unit: TemperatureUnit | Literal["PH"]
    timestamp: datetime
    status: StatusEnum


class DetectedDevice(BaseModel):
    serial_number: str
    device_type: NodeDeviceType
    status: StatusEnum
    assigned_node_name: str | None = None
    assigned_role: SensorRole | None = None
    available_roles: list[SensorRole]


class NodeSensorStatus(BaseModel):
    node_name: str
    node_ip: str
    node_hostname: str | None = None
    ph_sn: str | None
    ph_status: StatusEnum
    rtd1_sn: str | None
    rtd1_status: StatusEnum
    rtd2_sn: str | None
    rtd2_status: StatusEnum
    rtd3_sn: str | None
    rtd3_status: StatusEnum
    detected_devices: list[DetectedDevice]
    assignment_attention_count: int


class SensorSettings(BaseModel):
    """Hub API view of a node device's live settings."""

    serial_number: str
    device_type: NodeDeviceType
    status: StatusEnum
    current_value: float | None
    unit: TemperatureUnit | Literal["PH"]
    continuous_polling_enabled: bool
    led_enabled: bool
    response_codes_enabled: bool
    rtd_data_logger_enabled: bool | None = None
    rtd_memory_has_stored_readings: bool | None = None
