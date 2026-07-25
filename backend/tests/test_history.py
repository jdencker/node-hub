from app.domain.history import MAX_TREND_POINTS_PER_NODE, trend_bucket_minutes


def test_trend_bucket_bounds_each_node_series():
    hours = 24 * 30
    bucket_minutes = trend_bucket_minutes(hours)

    assert hours * 60 / bucket_minutes <= MAX_TREND_POINTS_PER_NODE


def test_short_horizons_keep_whole_minute_resolution():
    assert trend_bucket_minutes(1) == 1
    assert trend_bucket_minutes(24) == 5
    assert trend_bucket_minutes(72) == 15
