import uuid
from datetime import datetime

from sqlalchemy import (
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.domain.enums import SensorRole, StatusEnum


class Base(DeclarativeBase):
    pass


class NodeDB(Base):
    __tablename__ = "nodes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name: Mapped[str] = mapped_column(String, unique=True)
    network_address: Mapped[str | None] = mapped_column(String)
    ideal_temp_celsius: Mapped[float | None] = mapped_column(Float)
    ideal_ph: Mapped[float | None] = mapped_column(Float)
    # Symmetric ± tolerances around the ideals; only meaningful (and only
    # storable) while the matching ideal is set.
    ideal_temp_tolerance_celsius: Mapped[float | None] = mapped_column(Float)
    ideal_ph_tolerance: Mapped[float | None] = mapped_column(Float)
    sensors: Mapped[list["SensorDB"]] = relationship(
        back_populates="node",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class SensorDB(Base):
    __tablename__ = "sensors"
    __table_args__ = (UniqueConstraint("node_id", "role"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    serial_number: Mapped[str | None] = mapped_column(String, unique=True)
    role: Mapped[SensorRole] = mapped_column(Enum(SensorRole))
    node_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("nodes.id"),
    )
    node: Mapped["NodeDB"] = relationship(back_populates="sensors")


class RawSensorReadingDB(Base):
    __tablename__ = "raw_sensor_readings"
    __table_args__ = (
        Index(
            "idx_raw_sensor_readings_node_timestamp",
            "node_id",
            "timestamp",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    # role + serial denormalized: serial-at-reading-time is real history (a join
    # returns the slot's CURRENT serial after a probe swap); also the CSV-export shape.
    role: Mapped[SensorRole] = mapped_column(Enum(SensorRole))
    serial_number: Mapped[str | None] = mapped_column(String)
    value: Mapped[float | None] = mapped_column(Float)
    # timezone=True: node/hub timestamps arrive tz-aware; naive TIMESTAMP
    # columns reject them under asyncpg.
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[StatusEnum] = mapped_column(Enum(StatusEnum))
    node_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("nodes.id"),
    )
    sensor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("sensors.id"),
    )


class NodeReportDB(Base):
    __tablename__ = "node_reports"
    __table_args__ = (
        Index(
            "idx_node_reports_node_timestamp",
            "node_id",
            "timestamp",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    # timezone=True: node/hub timestamps arrive tz-aware; naive TIMESTAMP
    # columns reject them under asyncpg.
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ph: Mapped[float | None] = mapped_column(Float)
    temp_celsius: Mapped[float | None] = mapped_column(Float)
    node_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("nodes.id"),
    )


class AppSettingDB(Base):
    """Hub-owned runtime settings, one key/value row each.

    Values set from the dashboard (e.g. recording cadences) persist here so
    they survive hub restarts; environment variables are first-boot defaults
    only. Values are stored as strings — the consumer owns the parsing.
    """

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(String)
