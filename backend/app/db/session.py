from sqlalchemy import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine


class DatabaseSessionManager:
    """Own the database engine, session factory, and their lifecycle."""

    def __init__(self, database_url: URL, echo: bool = False):
        self.engine = create_async_engine(
            url=database_url,
            echo=echo,
        )
        self.session_factory = async_sessionmaker(
            self.engine,
            expire_on_commit=True,
        )

    async def dispose(self) -> None:
        await self.engine.dispose()
