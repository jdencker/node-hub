from fastapi import APIRouter, Response
from fastapi.responses import FileResponse

from app.api.dependencies import BackupServiceDependency
from app.api.error_responses import (
    BACKUP_MUTATION_ERROR_RESPONSES,
    BACKUP_READ_ERROR_RESPONSES,
)
from app.schemas.backups import (
    BackupArchiveRequest,
    BackupDataFile,
    BackupExportResponse,
)
from app.schemas.common import DetailResponse

router = APIRouter()


@router.get(
    "/backups",
    response_model=list[BackupDataFile],
    responses=BACKUP_READ_ERROR_RESPONSES,
)
async def list_backups(
    backup_service: BackupServiceDependency,
) -> list[BackupDataFile]:
    files = await backup_service.list_files()

    return [
        BackupDataFile(
            file_name=file.file_name,
            last_modified=file.last_modified,
        )
        for file in files
    ]


@router.post(
    "/backups/export",
    response_model=BackupExportResponse,
    responses=BACKUP_MUTATION_ERROR_RESPONSES,
)
async def export_backup_now(
    backup_service: BackupServiceDependency,
) -> BackupExportResponse:
    result = await backup_service.export_day()

    message = (
        "No readings recorded today — nothing to export."
        if result.file_name is None
        else f"Exported {result.rows} reading(s) to {result.file_name}."
    )

    return BackupExportResponse(
        message=message,
        file_name=result.file_name,
        rows=result.rows,
    )


@router.post(
    "/backups/archive",
    responses=BACKUP_MUTATION_ERROR_RESPONSES,
)
async def download_backup_archive(
    body: BackupArchiveRequest,
    backup_service: BackupServiceDependency,
) -> Response:
    archive = await backup_service.create_archive(body.file_names)

    return Response(
        content=archive.content,
        media_type="application/zip",
        headers={
            "Content-Disposition": (f'attachment; filename="{archive.file_name}"')
        },
    )


@router.get(
    "/backups/{file_name}",
    responses=BACKUP_READ_ERROR_RESPONSES,
)
async def download_backup(
    file_name: str,
    backup_service: BackupServiceDependency,
) -> FileResponse:
    file_path = await backup_service.get_file(file_name)

    return FileResponse(
        path=file_path,
        media_type="text/csv",
        filename=file_name,
    )


@router.delete(
    "/backups/{file_name}",
    response_model=DetailResponse,
    responses=BACKUP_MUTATION_ERROR_RESPONSES,
)
async def delete_backup(
    file_name: str,
    backup_service: BackupServiceDependency,
) -> DetailResponse:
    await backup_service.delete_file(file_name)

    return DetailResponse(detail=f"File '{file_name}' successfully deleted.")
