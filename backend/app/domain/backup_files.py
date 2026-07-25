from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True, slots=True)
class BackupFileInfo:
    file_name: str
    last_modified: datetime


@dataclass(frozen=True, slots=True)
class BackupExportResult:
    file_name: str | None
    rows: int


@dataclass(frozen=True, slots=True)
class BackupArchive:
    file_name: str
    content: bytes
