"""Create the initial Node Hub schema.

Revision ID: 20260724_0001
Revises:
Create Date: 2026-07-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260724_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SENSOR_ROLE_VALUES = ("rtd1", "rtd2", "rtd3", "ph")
STATUS_VALUES = ("online", "offline", "error")


def upgrade() -> None:

    bind = op.get_bind()
    sensor_role = postgresql.ENUM(*SENSOR_ROLE_VALUES, name="sensorrole")
    status = postgresql.ENUM(*STATUS_VALUES, name="statusenum")
    sensor_role.create(bind, checkfirst=True)
    status.create(bind, checkfirst=True)

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(), nullable=False),
        sa.Column("value", sa.String(), nullable=False),
        sa.PrimaryKeyConstraint("key"),
    )
    op.create_table(
        "nodes",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("network_address", sa.String(), nullable=True),
        sa.Column("ideal_temp_celsius", sa.Float(), nullable=True),
        sa.Column("ideal_ph", sa.Float(), nullable=True),
        sa.Column("ideal_temp_tolerance_celsius", sa.Float(), nullable=True),
        sa.Column("ideal_ph_tolerance", sa.Float(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )
    op.create_table(
        "node_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ph", sa.Float(), nullable=True),
        sa.Column("temp_celsius", sa.Float(), nullable=True),
        sa.Column("node_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.ForeignKeyConstraint(["node_id"], ["nodes.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "idx_node_reports_node_timestamp",
        "node_reports",
        ["node_id", "timestamp"],
    )
    op.create_table(
        "sensors",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("serial_number", sa.String(), nullable=True),
        sa.Column(
            "role",
            postgresql.ENUM(
                *SENSOR_ROLE_VALUES,
                name="sensorrole",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column("node_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.ForeignKeyConstraint(["node_id"], ["nodes.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("node_id", "role"),
        sa.UniqueConstraint("serial_number"),
    )
    op.create_table(
        "raw_sensor_readings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "role",
            postgresql.ENUM(
                *SENSOR_ROLE_VALUES,
                name="sensorrole",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column("serial_number", sa.String(), nullable=True),
        sa.Column("value", sa.Float(), nullable=True),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status",
            postgresql.ENUM(
                *STATUS_VALUES,
                name="statusenum",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column("node_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sensor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.ForeignKeyConstraint(["node_id"], ["nodes.id"]),
        sa.ForeignKeyConstraint(["sensor_id"], ["sensors.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "idx_raw_sensor_readings_node_timestamp",
        "raw_sensor_readings",
        ["node_id", "timestamp"],
    )


def downgrade() -> None:
    """Remove the complete Node Hub schema."""

    op.drop_index(
        "idx_raw_sensor_readings_node_timestamp",
        table_name="raw_sensor_readings",
    )
    op.drop_table("raw_sensor_readings")
    op.drop_table("sensors")
    op.drop_index(
        "idx_node_reports_node_timestamp",
        table_name="node_reports",
    )
    op.drop_table("node_reports")
    op.drop_table("nodes")
    op.drop_table("app_settings")

    bind = op.get_bind()
    postgresql.ENUM(*STATUS_VALUES, name="statusenum").drop(
        bind,
        checkfirst=True,
    )
    postgresql.ENUM(*SENSOR_ROLE_VALUES, name="sensorrole").drop(
        bind,
        checkfirst=True,
    )
