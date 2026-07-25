from app.schemas.common import ErrorResponse


def documented_error(description: str) -> dict[str, object]:
    return {
        "model": ErrorResponse,
        "description": description,
    }


FORBIDDEN_RESPONSE = documented_error("Missing or invalid application client header.")
NOT_FOUND_RESPONSE = documented_error("The requested Hub resource was not found.")
CONFLICT_RESPONSE = documented_error(
    "The request conflicts with the Hub's current configuration."
)
VALIDATION_RESPONSE = documented_error("The request failed validation.")
NODE_GATEWAY_RESPONSE = documented_error("The Node Server rejected the Hub request.")
NODE_UNAVAILABLE_RESPONSE = documented_error("The Node Server is unavailable.")
BACKUP_NAME_RESPONSE = documented_error("A backup file name is invalid.")
BACKUP_STORAGE_RESPONSE = documented_error("Backup storage is unavailable.")

VALIDATION_ERROR_RESPONSES = {
    422: VALIDATION_RESPONSE,
}

MUTATION_VALIDATION_ERROR_RESPONSES = {
    403: FORBIDDEN_RESPONSE,
    422: VALIDATION_RESPONSE,
}

CONFIG_READ_ERROR_RESPONSES = {
    404: NOT_FOUND_RESPONSE,
    422: VALIDATION_RESPONSE,
}

CONFIG_MUTATION_ERROR_RESPONSES = {
    403: FORBIDDEN_RESPONSE,
    404: NOT_FOUND_RESPONSE,
    409: CONFLICT_RESPONSE,
    422: VALIDATION_RESPONSE,
}

NODE_READ_ERROR_RESPONSES = {
    404: NOT_FOUND_RESPONSE,
    409: CONFLICT_RESPONSE,
    422: VALIDATION_RESPONSE,
    502: NODE_GATEWAY_RESPONSE,
    503: NODE_UNAVAILABLE_RESPONSE,
}

NODE_MUTATION_ERROR_RESPONSES = {
    403: FORBIDDEN_RESPONSE,
    **NODE_READ_ERROR_RESPONSES,
}

BACKUP_READ_ERROR_RESPONSES = {
    404: NOT_FOUND_RESPONSE,
    422: VALIDATION_RESPONSE,
    500: BACKUP_STORAGE_RESPONSE,
}

BACKUP_MUTATION_ERROR_RESPONSES = {
    400: BACKUP_NAME_RESPONSE,
    403: FORBIDDEN_RESPONSE,
    404: NOT_FOUND_RESPONSE,
    422: VALIDATION_RESPONSE,
    500: BACKUP_STORAGE_RESPONSE,
}
