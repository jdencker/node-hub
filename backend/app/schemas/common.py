from pydantic import BaseModel

from app.domain.enums import ApiErrorCode


class RootResponse(BaseModel):
    message: str
    version: str


class MessageResponse(BaseModel):
    message: str


class DetailResponse(BaseModel):
    detail: str


class ErrorResponse(BaseModel):
    """Stable error envelope returned by the Hub API."""

    code: ApiErrorCode
    detail: str
