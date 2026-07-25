from fastapi import FastAPI
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html

from app import __version__
from app.api.exception_handlers import register_exception_handlers
from app.api.middleware import AppHeaderMiddleware
from app.api.router import api_router
from app.core.config import settings
from app.core.lifespan import app_lifespan
from app.core.logging_config import configure_logging


def create_app() -> FastAPI:
    configure_logging(
        log_directory=settings.log_directory,
        log_format=settings.log_format,
        time_format=settings.time_format,
        time_zone=settings.time_zone,
    )

    app = FastAPI(
        title="Node Hub API",
        description=(
            "Hub for a fleet of sensor nodes: DB-backed config, live monitoring, "
            "hardware control, and scheduled recording."
        ),
        version=__version__,
        lifespan=app_lifespan,
        docs_url=None,
        redoc_url=None,
        servers=[
            {
                "url": ".",
                "description": "Current Node Hub API (direct or proxied)",
            }
        ],
    )

    # Relative schema URLs work both through the UI's prefix-stripping
    # /api proxy and on the backend's loopback-only debug port.
    @app.get("/docs", include_in_schema=False)
    async def swagger_ui():
        return get_swagger_ui_html(
            openapi_url="./openapi.json",
            title=f"{app.title} - Swagger UI",
        )

    @app.get("/redoc", include_in_schema=False)
    async def redoc():
        return get_redoc_html(
            openapi_url="./openapi.json",
            title=f"{app.title} - ReDoc",
        )

    app.include_router(api_router)
    # No CORS middleware on purpose: every browser path is same-origin by
    # construction (nginx and the vite dev server both proxy /api to this app).
    app.add_middleware(AppHeaderMiddleware, expected=settings.app_client_header_value)
    register_exception_handlers(app)
    return app


app = create_app()
