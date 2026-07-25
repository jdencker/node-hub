from dataclasses import dataclass
from datetime import datetime
from math import ceil

MIN_HISTORY_HOURS = 1
MAX_HISTORY_HOURS = 24 * 365
MAX_TREND_POINTS_PER_NODE = 300


def trend_bucket_minutes(hours: int) -> int:
    """Choose a whole-minute bucket that bounds each node series to ~300 points."""

    return max(1, ceil(hours * 60 / MAX_TREND_POINTS_PER_NODE))


@dataclass(frozen=True, slots=True)
class TrendBucket:
    """Database-level aggregates; temperature values remain canonical Celsius."""

    node_name: str
    timestamp: datetime
    ph_average: float | None
    ph_minimum: float | None
    ph_maximum: float | None
    temp_average_celsius: float | None
    temp_minimum_celsius: float | None
    temp_maximum_celsius: float | None
