from fastapi import APIRouter

from app import __version__
from app.schemas.common import RootResponse

router = APIRouter()


@router.get(
    "/",
    response_model=RootResponse,
)
async def read_root() -> RootResponse:
    return RootResponse(
        message="Welcome to the Node Hub API",
        version=__version__,
    )
