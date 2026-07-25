from app.domain.enums import ApiErrorCode, SensorRole
from app.domain.temperature import TemperatureUnit


class ResourceNotFoundError(Exception):
    """Looked up by key, not found → 404."""

    error_code: ApiErrorCode


class NodeNotFoundError(ResourceNotFoundError):
    error_code = ApiErrorCode.node_not_found

    def __init__(self, node_name: str):
        self.node_name = node_name
        super().__init__(f"Node '{node_name}' not found")


class NodeNotConfiguredError(Exception):
    """A known node is missing configuration required for live operations."""

    error_code = ApiErrorCode.node_not_configured

    def __init__(self, node_name: str):
        self.node_name = node_name
        super().__init__(f"Node '{node_name}' is not configured")


class InvalidIdealTemperatureError(ValueError):
    """An ideal temperature is outside the RTD's supported range."""

    error_code = ApiErrorCode.invalid_ideal_temperature

    def __init__(
        self,
        unit: TemperatureUnit,
        minimum: float,
        maximum: float,
    ):
        self.unit = unit
        self.minimum = minimum
        self.maximum = maximum
        super().__init__(
            f"Ideal temperature must be between {minimum:g}°{unit.value} "
            f"and {maximum:g}°{unit.value}."
        )


class ToleranceRequiresIdealError(ValueError):
    """A tolerance was set for a measurement that has no ideal target."""

    error_code = ApiErrorCode.tolerance_requires_ideal

    def __init__(self, measurement: str):
        self.measurement = measurement
        super().__init__(
            f"Set an ideal {measurement} before setting a {measurement} tolerance."
        )


class SensorNotFoundError(ResourceNotFoundError):
    error_code = ApiErrorCode.sensor_not_found

    def __init__(self, node_name: str, role: SensorRole):
        self.node_name = node_name
        self.role = role
        super().__init__(f"Sensor '{role}' on node '{node_name}' not found")


class SensorSerialConflictError(Exception):
    """A physical sensor serial is already owned by another Hub role."""

    error_code = ApiErrorCode.sensor_serial_conflict

    def __init__(
        self,
        serial_number: str | None = None,
        assigned_node_name: str | None = None,
        assigned_role: SensorRole | None = None,
    ):
        self.serial_number = serial_number
        self.assigned_node_name = assigned_node_name
        self.assigned_role = assigned_role

        if serial_number and assigned_node_name and assigned_role:
            message = (
                f"Sensor '{serial_number}' is assigned to "
                f"{assigned_node_name} / {assigned_role.value}. "
                "Unassign it there before moving it."
            )
        elif serial_number:
            message = (
                f"Sensor '{serial_number}' is already assigned. "
                "Unassign it before assigning it elsewhere."
            )
        else:
            message = (
                "One or more sensor serial numbers were assigned concurrently. "
                "Reload the configuration and try again."
            )

        super().__init__(message)


class SensorAssignmentConflictError(Exception):
    """A requested live-device assignment is not currently safe."""

    error_code = ApiErrorCode.sensor_assignment_conflict


class NodeRequestError(Exception):
    """A node responded with an error status."""

    def __init__(
        self,
        node_name: str,
        status_code: int,
        detail: str,
        error_code: ApiErrorCode = ApiErrorCode.node_request_failed,
    ):
        self.node_name = node_name
        self.status_code = status_code
        self.detail = detail
        self.error_code = error_code
        super().__init__(f"Node '{node_name}' request failed ({status_code})")


class NodeUnavailableError(Exception):
    """Raised when a node can't be reached (connection refused, timeout, etc.)."""

    error_code = ApiErrorCode.node_unavailable

    def __init__(self, node_name: str, reason: str | None = None):
        self.node_name = node_name
        self.reason = reason
        msg = f"Node '{node_name}' is unreachable"
        if reason:
            msg += f" ({reason})"
        super().__init__(msg)


class BackupStorageUnavailableError(RuntimeError):
    """The configured backup directory is unavailable."""

    error_code = ApiErrorCode.backup_storage_unavailable


class InvalidBackupFileNameError(ValueError):
    """A requested file name could escape the backup directory."""

    error_code = ApiErrorCode.invalid_backup_file_name


class BackupFileNotFoundError(FileNotFoundError):
    """One or more requested backup files do not exist."""

    error_code = ApiErrorCode.backup_file_not_found

    def __init__(self, file_names: list[str]):
        self.file_names = file_names
        super().__init__(", ".join(file_names))
