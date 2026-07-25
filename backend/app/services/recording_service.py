import asyncio
import logging
from dataclasses import dataclass
from datetime import UTC, datetime

from app.clients.node_client import NodeClient, NodeRef
from app.db.tables import NodeDB, NodeReportDB, RawSensorReadingDB
from app.domain.enums import SensorRole, StatusEnum
from app.domain.readings import (
    NodeReading,
    ReadingIssue,
    average_temp,
    describe_reading_issue,
    diagnose_reading,
)
from app.repositories.measurement_repository import MeasurementRepository
from app.repositories.node_repository import NodeRepository

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class NodeMeasurementBatch:
    """Raw sensor rows and their node-level summary from one hardware poll."""

    raw_readings: list[RawSensorReadingDB]
    report: NodeReportDB


class RecordingService:
    """Poll configured nodes and persist one internally consistent measurement batch.

    Each node is contacted once per acquisition. That response produces both the
    sensor-grain history used by Raw Data/CSV exports and the node-grain summary used
    by trend charts. The repository commits all successful node batches together.
    """

    def __init__(
        self,
        node_client: NodeClient,
        node_repository: NodeRepository,
        measurement_repository: MeasurementRepository,
    ):
        self._node_client = node_client
        self._node_repository = node_repository
        self._measurement_repository = measurement_repository

    async def collect_node_measurements(
        self,
        node: NodeDB,
    ) -> NodeMeasurementBatch:
        """Poll one node once and shape its response for both persistence grains."""

        ref = NodeRef.for_configured_node(
            name=node.name,
            address=node.network_address,
        )
        readings = await self._node_client.get_all_readings(ref)
        return self._shape_measurements(node, readings)

    @staticmethod
    def _shape_measurements(
        node: NodeDB,
        readings: list[NodeReading],
    ) -> NodeMeasurementBatch:
        sensor_by_serial = {sensor.serial_number: sensor for sensor in node.sensors}
        raw_rows: list[RawSensorReadingDB] = []
        value_by_role: dict[SensorRole, float | None] = {}

        for reading in readings:
            sensor = sensor_by_serial.get(reading.serial_number)
            role = sensor.role if sensor is not None else None
            issue = diagnose_reading(role, reading)

            if issue is ReadingIssue.unmapped_serial:
                logger.warning(
                    "%s: %s — skipped (assign it a role in hub config)",
                    node.name,
                    describe_reading_issue(issue, reading, role),
                )
                continue

            value = reading.value
            status = reading.status
            if issue is not None:
                logger.warning(
                    "%s: %s — recorded as ERROR and excluded from report",
                    node.name,
                    describe_reading_issue(issue, reading, role),
                )
                value = None
                status = StatusEnum.error
            else:
                value_by_role[sensor.role] = reading.value

            raw_rows.append(
                RawSensorReadingDB(
                    node_id=node.id,
                    sensor_id=sensor.id,
                    role=sensor.role,
                    serial_number=sensor.serial_number,
                    value=value,
                    timestamp=reading.timestamp,
                    status=status,
                )
            )

        average_temperature = average_temp(
            [
                value_by_role.get(SensorRole.rtd1),
                value_by_role.get(SensorRole.rtd2),
                value_by_role.get(SensorRole.rtd3),
            ]
        )
        ph_value = value_by_role.get(SensorRole.ph)
        report = NodeReportDB(
            node_id=node.id,
            timestamp=datetime.now(UTC),
            ph=round(ph_value, 3) if ph_value is not None else None,
            temp_celsius=(
                round(average_temperature, 2)
                if average_temperature is not None
                else None
            ),
        )

        return NodeMeasurementBatch(
            raw_readings=raw_rows,
            report=report,
        )

    async def record_all_measurements(self) -> None:
        """Record every reachable node, without one failure blocking its siblings."""

        nodes = await self._node_repository.get_all_nodes()
        results = await asyncio.gather(
            *(self.collect_node_measurements(node) for node in nodes),
            return_exceptions=True,
        )

        rows: list[RawSensorReadingDB | NodeReportDB] = []
        for node, result in zip(nodes, results, strict=True):
            if isinstance(result, Exception):
                logger.warning("Skipped %s: %s", node.name, result)
                continue

            rows.extend(result.raw_readings)
            rows.append(result.report)

        await self._measurement_repository.insert_rows(rows)
