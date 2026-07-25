import logging
from datetime import datetime, tzinfo
from logging.handlers import TimedRotatingFileHandler
from pathlib import Path
from zoneinfo import ZoneInfo


class TimezoneFormatter(logging.Formatter):
    def __init__(
        self,
        fmt: str,
        datefmt: str,
        timezone: tzinfo,
    ):
        super().__init__(
            fmt=fmt,
            datefmt=datefmt,
        )
        self.timezone = timezone

    def formatTime(
        self,
        record: logging.LogRecord,
        datefmt: str | None = None,
    ) -> str:
        timestamp = datetime.fromtimestamp(
            record.created,
            self.timezone,
        )

        if datefmt:
            return timestamp.strftime(datefmt)

        return timestamp.strftime("%Y-%m-%d %H:%M:%S,%f")[:-3]


def setup_logging_handler(
    log_directory: Path,
    log_file_name: str,
    log_format: str,
    time_format: str,
    timezone: tzinfo,
    logging_level: int = logging.INFO,
    log_period_days: int = 1,
    log_retention_days: int = 3,
) -> TimedRotatingFileHandler:
    log_file_path = log_directory / f"{log_file_name}.log"

    handler = TimedRotatingFileHandler(
        log_file_path,
        when="D",
        interval=log_period_days,
        backupCount=log_retention_days,
        delay=True,
    )
    handler.setFormatter(
        TimezoneFormatter(
            fmt=log_format,
            datefmt=time_format,
            timezone=timezone,
        )
    )
    handler.setLevel(logging_level)

    return handler


def _replace_rotating_handlers(
    logger: logging.Logger,
    handler: TimedRotatingFileHandler,
) -> None:
    for existing_handler in logger.handlers[:]:
        if isinstance(existing_handler, TimedRotatingFileHandler):
            logger.removeHandler(existing_handler)
            existing_handler.close()

    logger.addHandler(handler)


def configure_logging(
    *,
    log_directory: Path,
    log_format: str,
    time_format: str,
    time_zone: str,
) -> None:
    log_directory.mkdir(
        parents=True,
        exist_ok=True,
    )
    timezone = ZoneInfo(time_zone)

    app_log_handler = setup_logging_handler(
        log_directory=log_directory,
        log_file_name="hub-app",
        log_format=log_format,
        time_format=time_format,
        timezone=timezone,
    )
    access_log_handler = setup_logging_handler(
        log_directory=log_directory,
        log_file_name="access",
        log_format=log_format,
        time_format=time_format,
        timezone=timezone,
        logging_level=logging.DEBUG,
    )

    logging.basicConfig(
        level=logging.INFO,
        handlers=[app_log_handler],
        force=True,
    )

    uvicorn_logger = logging.getLogger("uvicorn")
    uvicorn_logger.propagate = False
    _replace_rotating_handlers(
        uvicorn_logger,
        app_log_handler,
    )

    access_logger = logging.getLogger("uvicorn.access")
    access_logger.propagate = False
    _replace_rotating_handlers(
        access_logger,
        access_log_handler,
    )

    logging.getLogger(__name__).info("Logging initialized.")
