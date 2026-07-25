from enum import StrEnum


class StatusEnum(StrEnum):
    online = "ONLINE"
    offline = "OFFLINE"
    error = "ERROR"


class SensorRole(StrEnum):
    rtd1 = "RTD1"
    rtd2 = "RTD2"
    rtd3 = "RTD3"
    ph = "PH"

    @property
    def measurement_type(self) -> "MeasurementType":
        return MeasurementType.ph if self is SensorRole.ph else MeasurementType.temp


class MeasurementType(StrEnum):
    temp = "TEMPERATURE"
    ph = "PH"


class AppSettingKey(StrEnum):
    flash_seconds = "flash_seconds"
    temperature_unit = "temperature_unit"
    chart_history_hours = "chart_history_hours"


class AutoconfigureSkipReason(StrEnum):
    role_occupied = "ROLE_OCCUPIED"
    assigned_elsewhere = "ASSIGNED_ELSEWHERE"
    unsupported_device_type = "UNSUPPORTED_DEVICE_TYPE"
    duplicate_inventory_entry = "DUPLICATE_INVENTORY_ENTRY"


class ApiErrorCode(StrEnum):
    forbidden = "FORBIDDEN"
    validation_error = "VALIDATION_ERROR"
    node_not_found = "NODE_NOT_FOUND"
    sensor_not_found = "SENSOR_NOT_FOUND"
    node_not_configured = "NODE_NOT_CONFIGURED"
    invalid_ideal_temperature = "INVALID_IDEAL_TEMPERATURE"
    tolerance_requires_ideal = "TOLERANCE_REQUIRES_IDEAL"
    sensor_serial_conflict = "SENSOR_SERIAL_CONFLICT"
    sensor_assignment_conflict = "SENSOR_ASSIGNMENT_CONFLICT"
    node_unavailable = "NODE_UNAVAILABLE"
    node_request_failed = "NODE_REQUEST_FAILED"
    node_invalid_api_key = "NODE_INVALID_API_KEY"
    node_device_not_found = "NODE_DEVICE_NOT_FOUND"
    node_device_conflict = "NODE_DEVICE_CONFLICT"
    node_device_unavailable = "NODE_DEVICE_UNAVAILABLE"
    node_bus_unavailable = "NODE_BUS_UNAVAILABLE"
    node_service_unavailable = "NODE_SERVICE_UNAVAILABLE"
    node_validation_error = "NODE_VALIDATION_ERROR"
    invalid_backup_file_name = "INVALID_BACKUP_FILE_NAME"
    backup_file_not_found = "BACKUP_FILE_NOT_FOUND"
    backup_storage_unavailable = "BACKUP_STORAGE_UNAVAILABLE"
    internal_server_error = "INTERNAL_SERVER_ERROR"
