from fastapi import APIRouter

from app.api.endpoints.monitoring import history, live

router = APIRouter()
router.include_router(live.router, prefix="/live", tags=["monitoring: live"])
router.include_router(history.router, prefix="/history", tags=["monitoring: history"])
