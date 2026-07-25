from sqlalchemy import select

from app.db.tables import NodeDB, SensorDB
from app.domain.enums import SensorRole


async def seed_db(session, node_names: list[str]) -> None:
    """First boot only: one node row per configured name, with empty sensor slots."""
    async with session.begin():
        existing = await session.scalar(select(NodeDB.id).limit(1))
        if existing is not None:
            return
        nodes = [
            NodeDB(
                name=node_name,
                sensors=[SensorDB(role=role) for role in SensorRole],
            )
            for node_name in node_names
        ]
        session.add_all(nodes)
