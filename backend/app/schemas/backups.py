from datetime import datetime

from pydantic import BaseModel, Field


class BackupDataFile(BaseModel):
    file_name: str
    last_modified: datetime


class BackupArchiveRequest(BaseModel):
    """Backup files to include in a downloadable ZIP archive."""

    file_names: list[str] = Field(
        min_length=1,
        max_length=500,
    )


class BackupExportResponse(BaseModel):
    message: str
    file_name: str | None
    rows: int = Field(ge=0)
