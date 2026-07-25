import logging
from typing import Protocol, runtime_checkable

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.domain.enums import ApiErrorCode
from app.domain.exceptions import (
    BackupFileNotFoundError,
    BackupStorageUnavailableError,
    InvalidBackupFileNameError,
    InvalidIdealTemperatureError,
    NodeNotConfiguredError,
    NodeRequestError,
    NodeUnavailableError,
    ResourceNotFoundError,
    SensorAssignmentConflictError,
    SensorSerialConflictError,
    ToleranceRequiresIdealError,
)

logger = logging.getLogger(__name__)


@runtime_checkable
class ErrorCodedException(Protocol):
    """Exception shape required by the table-driven HTTP handlers."""

    error_code: ApiErrorCode


NODE_REQUEST_STATUS_CODES = {
    ApiErrorCode.node_invalid_api_key: status.HTTP_502_BAD_GATEWAY,
    ApiErrorCode.node_device_not_found: status.HTTP_404_NOT_FOUND,
    ApiErrorCode.node_device_conflict: status.HTTP_409_CONFLICT,
    ApiErrorCode.node_device_unavailable: status.HTTP_503_SERVICE_UNAVAILABLE,
    ApiErrorCode.node_bus_unavailable: status.HTTP_503_SERVICE_UNAVAILABLE,
    ApiErrorCode.node_service_unavailable: status.HTTP_503_SERVICE_UNAVAILABLE,
    ApiErrorCode.node_validation_error: status.HTTP_502_BAD_GATEWAY,
    ApiErrorCode.node_request_failed: status.HTTP_502_BAD_GATEWAY,
}

# Domain exceptions whose handler is pure translation: the exception's own
# message at a fixed status, under its class-level error_code.
SIMPLE_STATUS_BY_EXCEPTION: dict[type[Exception], int] = {
    ResourceNotFoundError: status.HTTP_404_NOT_FOUND,
    NodeNotConfiguredError: status.HTTP_409_CONFLICT,
    InvalidIdealTemperatureError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    ToleranceRequiresIdealError: status.HTTP_422_UNPROCESSABLE_CONTENT,
    SensorAssignmentConflictError: status.HTTP_409_CONFLICT,
    SensorSerialConflictError: status.HTTP_409_CONFLICT,
    NodeUnavailableError: status.HTTP_503_SERVICE_UNAVAILABLE,
}


def error_response(
    status_code: int,
    error_code: ApiErrorCode,
    detail: str,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "code": error_code.value,
            "detail": detail,
        },
    )


def register_exception_handlers(app: FastAPI) -> None:
    def register_simple_handler(
        exception_type: type[Exception],
        status_code: int,
    ) -> None:
        async def handler(_request: Request, exc: Exception) -> JSONResponse:
            if not isinstance(exc, ErrorCodedException):
                raise TypeError(
                    f"{type(exc).__name__} must define an ApiErrorCode error_code"
                )
            return error_response(status_code, exc.error_code, str(exc))

        app.add_exception_handler(exception_type, handler)

    for exception_type, status_code in SIMPLE_STATUS_BY_EXCEPTION.items():
        register_simple_handler(exception_type, status_code)

    @app.exception_handler(RequestValidationError)
    async def request_validation_error_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        first_error = exc.errors()[0]
        location = ".".join(str(part) for part in first_error["loc"])
        detail = f"{location}: {first_error['msg']}"

        return error_response(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            ApiErrorCode.validation_error,
            detail,
        )

    @app.exception_handler(NodeRequestError)
    async def node_request_error_handler(
        request: Request,
        exc: NodeRequestError,
    ) -> JSONResponse:
        detail = (
            "Node authentication failed. Verify that the Hub and node API keys match."
            if exc.error_code is ApiErrorCode.node_invalid_api_key
            else exc.detail
        )
        return error_response(
            NODE_REQUEST_STATUS_CODES[exc.error_code],
            exc.error_code,
            detail,
        )

    @app.exception_handler(InvalidBackupFileNameError)
    async def invalid_backup_file_handler(
        request: Request,
        exc: InvalidBackupFileNameError,
    ) -> JSONResponse:
        logger.warning(
            "Rejected unsafe backup file name on %s: %s",
            request.url.path,
            exc,
        )
        return error_response(
            status.HTTP_400_BAD_REQUEST,
            exc.error_code,
            "Invalid backup file name.",
        )

    @app.exception_handler(BackupFileNotFoundError)
    async def backup_file_not_found_handler(
        request: Request,
        exc: BackupFileNotFoundError,
    ) -> JSONResponse:
        missing_files = ", ".join(exc.file_names)

        return error_response(
            status.HTTP_404_NOT_FOUND,
            exc.error_code,
            f"File(s) not found: {missing_files}",
        )

    @app.exception_handler(BackupStorageUnavailableError)
    async def backup_storage_unavailable_handler(
        request: Request,
        exc: BackupStorageUnavailableError,
    ) -> JSONResponse:
        logger.error(
            "Backup storage unavailable on %s: %s",
            request.url.path,
            exc,
        )
        return error_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            exc.error_code,
            "Backup storage unavailable.",
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.error(
            "Unhandled exception on %s %s",
            request.method,
            request.url.path,
            exc_info=exc,
        )
        return error_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            ApiErrorCode.internal_server_error,
            "Internal Server Error",
        )
