from datetime import UTC, datetime, timedelta

from sqlalchemy import cast, func, literal, select
from sqlalchemy.dialects.postgresql import INTERVAL

from app.db.session import DatabaseSessionManager
from app.db.tables import NodeDB, NodeReportDB, RawSensorReadingDB
from app.domain.history import TrendBucket


def _optional_float(value) -> float | None:
    return float(value) if value is not None else None


class MeasurementRepository:
    """Gateway to the node_reports and raw_sensor_readings tables.

    Presents a collection-like view over our own persisted measurements. Hides SQL,
    the session, and the engine. Returns ORM rows, paired with the owning node's
    name where the read side needs it.
    """

    def __init__(self, db_session_manager: DatabaseSessionManager):
        self._db_session_manager = db_session_manager

    async def insert_rows(
        self,
        rows: list[NodeReportDB | RawSensorReadingDB],
    ) -> None:
        if not rows:
            return

        async with (
            self._db_session_manager.session_factory() as session,
            session.begin(),
        ):
            session.add_all(rows)

    async def get_trend_buckets(
        self,
        hours: int,
        bucket_minutes: int,
    ) -> list[TrendBucket]:
        """Aggregate node reports in Postgres before returning chart data."""

        cutoff = datetime.now(UTC) - timedelta(hours=hours)
        origin = datetime(1970, 1, 1, tzinfo=UTC)
        bucket_timestamp = func.date_bin(
            cast(literal(f"{bucket_minutes} minutes"), INTERVAL),
            NodeReportDB.timestamp,
            literal(origin),
        ).label("bucket_timestamp")

        async with self._db_session_manager.session_factory() as session:
            result = await session.execute(
                select(
                    NodeDB.name,
                    bucket_timestamp,
                    func.avg(NodeReportDB.ph),
                    func.min(NodeReportDB.ph),
                    func.max(NodeReportDB.ph),
                    func.avg(NodeReportDB.temp_celsius),
                    func.min(NodeReportDB.temp_celsius),
                    func.max(NodeReportDB.temp_celsius),
                )
                .join(NodeDB, NodeReportDB.node_id == NodeDB.id)
                .where(NodeReportDB.timestamp >= cutoff)
                .group_by(NodeDB.id, NodeDB.name, bucket_timestamp)
                .order_by(bucket_timestamp.asc(), NodeDB.name.asc())
            )
            return [
                TrendBucket(
                    node_name=node_name,
                    timestamp=timestamp,
                    ph_average=_optional_float(ph_average),
                    ph_minimum=_optional_float(ph_minimum),
                    ph_maximum=_optional_float(ph_maximum),
                    temp_average_celsius=_optional_float(temp_average),
                    temp_minimum_celsius=_optional_float(temp_minimum),
                    temp_maximum_celsius=_optional_float(temp_maximum),
                )
                for (
                    node_name,
                    timestamp,
                    ph_average,
                    ph_minimum,
                    ph_maximum,
                    temp_average,
                    temp_minimum,
                    temp_maximum,
                ) in result.all()
            ]

    async def get_raw_readings_between(
        self, start: datetime, end: datetime
    ) -> list[tuple[RawSensorReadingDB, str]]:
        """Raw readings in [start, end) with the owning node's name — the
        daily CSV-export window. Bounds must be tz-aware (timestamptz columns)."""
        async with self._db_session_manager.session_factory() as session:
            result = await session.execute(
                select(RawSensorReadingDB, NodeDB.name)
                .join(NodeDB, RawSensorReadingDB.node_id == NodeDB.id)
                .where(
                    RawSensorReadingDB.timestamp >= start,
                    RawSensorReadingDB.timestamp < end,
                )
                .order_by(RawSensorReadingDB.timestamp.asc())
            )
            return [(reading, name) for reading, name in result.all()]

    async def get_raw_readings_since(
        self, hours: int
    ) -> list[tuple[RawSensorReadingDB, str]]:
        # Columns are timestamptz, so the cutoff must remain timezone-aware.
        cutoff = datetime.now(UTC) - timedelta(hours=hours)

        async with self._db_session_manager.session_factory() as session:
            result = await session.execute(
                select(RawSensorReadingDB, NodeDB.name)
                .join(NodeDB, RawSensorReadingDB.node_id == NodeDB.id)
                .where(RawSensorReadingDB.timestamp >= cutoff)
                .order_by(RawSensorReadingDB.timestamp.desc())
            )
            return [(reading, name) for reading, name in result.all()]
