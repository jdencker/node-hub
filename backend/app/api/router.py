from fastapi import APIRouter

from app.api.endpoints import backups, config, control, root, scheduling
from app.api.endpoints.monitoring.router import router as monitoring_router

api_router = APIRouter()
api_router.include_router(root.router, prefix="", tags=["system"])
api_router.include_router(scheduling.router, prefix="/scheduling", tags=["scheduling"])
api_router.include_router(backups.router, tags=["backups"])
api_router.include_router(config.router, prefix="/config", tags=["config"])
api_router.include_router(control.router, prefix="/control", tags=["control"])
api_router.include_router(monitoring_router, prefix="/monitoring")
