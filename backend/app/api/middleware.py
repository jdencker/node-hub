from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.domain.enums import ApiErrorCode


class AppHeaderMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, expected: str):
        super().__init__(app)
        self.expected = expected

    async def dispatch(self, request: Request, call_next):
        is_mutating_request = request.method in {"POST", "PUT", "PATCH", "DELETE"}
        has_valid_client_header = request.headers.get("x-app-client") == self.expected

        if is_mutating_request and not has_valid_client_header:
            return JSONResponse(
                status_code=403,
                content={
                    "code": ApiErrorCode.forbidden.value,
                    "detail": "Forbidden",
                },
            )

        return await call_next(request)
