from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, Mock

import pytest
from sqlalchemy.dialects import postgresql

from app.db.session import DatabaseSessionManager
from app.repositories.measurement_repository import MeasurementRepository

pytestmark = pytest.mark.asyncio


async def test_trend_history_is_aggregated_in_postgres_before_returning():
    timestamp = datetime(2026, 7, 22, 12, tzinfo=UTC)
    result = Mock()
    result.all.return_value = [
        (
            "A-Node",
            timestamp,
            Decimal("7.10"),
            7.0,
            7.2,
            Decimal("25.0"),
            24.0,
            26.0,
        )
    ]

    session = Mock()
    session.execute = AsyncMock(return_value=result)
    session_context = MagicMock()
    session_context.__aenter__ = AsyncMock(return_value=session)
    session_context.__aexit__ = AsyncMock(return_value=False)

    db_session_manager = Mock(spec=DatabaseSessionManager)
    db_session_manager.session_factory = Mock(return_value=session_context)
    repository = MeasurementRepository(db_session_manager)

    buckets = await repository.get_trend_buckets(72, 15)

    assert len(buckets) == 1
    assert buckets[0].node_name == "A-Node"
    assert buckets[0].ph_average == pytest.approx(7.1)
    assert buckets[0].temp_minimum_celsius == pytest.approx(24.0)

    statement = session.execute.await_args.args[0]
    sql = str(statement.compile(dialect=postgresql.dialect()))
    assert "date_bin" in sql
    assert "avg(node_reports.ph)" in sql
    assert "min(node_reports.temp_celsius)" in sql
    assert "GROUP BY" in sql
