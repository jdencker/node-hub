import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_generic_debug_environment_variable_is_ignored(monkeypatch):
    monkeypatch.setenv("DEBUG", "release")
    monkeypatch.delenv("NODE_HUB_DEBUG", raising=False)

    config = Settings(
        _env_file=None,
        database_password="test-password",
    )

    assert config.debug is False


def test_namespaced_environment_variable_is_loaded(monkeypatch):
    monkeypatch.setenv("NODE_HUB_DEBUG", "true")
    monkeypatch.setenv("NODE_HUB_NODE_SERVER_API_KEY", "test-api-key")

    config = Settings(
        _env_file=None,
        database_password="test-password",
    )

    assert config.debug is True
    assert config.node_server_api_key.get_secret_value() == "test-api-key"


def test_database_password_is_required(monkeypatch):
    monkeypatch.delenv("NODE_HUB_DATABASE_PASSWORD", raising=False)

    with pytest.raises(ValidationError):
        Settings(_env_file=None)


@pytest.mark.parametrize(
    ("field_name", "invalid_value"),
    [
        ("database_password", ""),
        ("database_port", 0),
        ("database_port", 65536),
        ("default_recording_interval_minutes", 0),
        ("default_recording_interval_minutes", 1441),
        ("default_chart_history_hours", 0),
        ("default_chart_history_hours", 24 * 365 + 1),
        ("time_zone", "Not/A-Time-Zone"),
        ("bootstrap_node_names", []),
        ("bootstrap_node_names", ["A-Node", "  "]),
        ("bootstrap_node_names", ["A-Node", "a-node"]),
    ],
)
def test_invalid_configuration_is_rejected(
    field_name,
    invalid_value,
):
    values = {
        "database_password": "test-password",
        field_name: invalid_value,
    }

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            **values,
        )


def test_node_names_are_stripped():
    config = Settings(
        _env_file=None,
        database_password="test-password",
        bootstrap_node_names=[" A-Node ", "B-Node"],
    )

    assert config.bootstrap_node_names == ["A-Node", "B-Node"]
