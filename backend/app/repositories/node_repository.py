from collections.abc import Collection

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.db.session import DatabaseSessionManager
from app.db.tables import NodeDB, SensorDB
from app.domain.enums import SensorRole
from app.domain.exceptions import (
    NodeNotFoundError,
    SensorAssignmentConflictError,
    SensorNotFoundError,
    SensorSerialConflictError,
)
from app.domain.nodes import SensorAssignment


class NodeRepository:
    """Database access for the Hub's configured node fleet.

    Loads nodes and sensor assignments and persists configuration changes.
    Returns NodeDB records with their sensor relationships loaded. Live node
    communication belongs to NodeClient; this repository only handles stored
    configuration.
    """

    def __init__(self, db_session_manager: DatabaseSessionManager):
        self._db_session_manager = db_session_manager

    async def require_node_by_name(self, name: str) -> NodeDB:
        node = await self.get_node_by_name(name)
        if node is None:
            raise NodeNotFoundError(name)
        return node

    async def get_all_nodes(self) -> list[NodeDB]:
        async with self._db_session_manager.session_factory() as session:
            result = await session.scalars(select(NodeDB))
            return list(result.all())

    async def get_node_by_name(self, name: str) -> NodeDB | None:
        async with self._db_session_manager.session_factory() as session:
            result = await session.scalar(
                select(NodeDB).where(func.lower(NodeDB.name) == name.lower())
            )
            return result

    async def get_sensor_assignments(
        self,
        serial_numbers: Collection[str],
    ) -> dict[str, SensorAssignment]:
        """Return the Hub owner, if any, for each requested physical serial."""

        if not serial_numbers:
            return {}

        async with self._db_session_manager.session_factory() as session:
            result = await session.execute(
                select(
                    SensorDB.serial_number,
                    NodeDB.name,
                    SensorDB.role,
                )
                .join(NodeDB)
                .where(SensorDB.serial_number.in_(set(serial_numbers)))
            )

            return {
                serial_number: SensorAssignment(
                    serial_number=serial_number,
                    node_name=node_name,
                    role=role,
                )
                for serial_number, node_name, role in result.all()
            }

    async def update_node(self, name: str, fields: dict) -> None:
        async with (
            self._db_session_manager.session_factory() as session,
            session.begin(),
        ):
            node = await session.scalar(
                select(NodeDB).where(func.lower(NodeDB.name) == name.lower())
            )
            if node is None:
                raise NodeNotFoundError(name)
            for key, value in fields.items():
                setattr(node, key, value)

    async def update_sensor_serial(
        self,
        node_name: str,
        role: SensorRole,
        serial: str | None,
    ) -> None:
        await self.update_sensor_serials(
            node_name,
            {role: serial},
        )

    async def update_sensor_serials(
        self,
        node_name: str,
        assignments: dict[SensorRole, str | None],
    ) -> None:
        """Apply one node's sensor assignments in a single transaction."""

        if not assignments:
            return

        attempted_serials = [
            serial_number
            for serial_number in assignments.values()
            if serial_number is not None
        ]

        if len(attempted_serials) != len(set(attempted_serials)):
            duplicate_serial = next(
                serial_number
                for serial_number in attempted_serials
                if attempted_serials.count(serial_number) > 1
            )
            raise SensorSerialConflictError(duplicate_serial)

        try:
            async with (
                self._db_session_manager.session_factory() as session,
                session.begin(),
            ):
                node = await session.scalar(
                    select(NodeDB)
                    .where(func.lower(NodeDB.name) == node_name.lower())
                    .with_for_update()
                )

                if node is None:
                    raise NodeNotFoundError(node_name)

                sensors_by_role = {sensor.role: sensor for sensor in node.sensors}

                for role in assignments:
                    if role not in sensors_by_role:
                        raise SensorNotFoundError(node_name, role)

                if attempted_serials:
                    result = await session.execute(
                        select(
                            SensorDB.serial_number,
                            NodeDB.name,
                            SensorDB.role,
                        )
                        .join(NodeDB)
                        .where(SensorDB.serial_number.in_(attempted_serials))
                    )

                    role_by_serial = {
                        serial_number: role
                        for role, serial_number in assignments.items()
                        if serial_number is not None
                    }

                    for serial_number, owner_name, owner_role in result.all():
                        requested_role = role_by_serial[serial_number]
                        is_same_assignment = (
                            owner_name.casefold() == node.name.casefold()
                            and owner_role is requested_role
                        )

                        if not is_same_assignment:
                            raise SensorSerialConflictError(
                                serial_number,
                                owner_name,
                                owner_role,
                            )

                for role, serial_number in assignments.items():
                    sensors_by_role[role].serial_number = serial_number

                await session.flush()

        except IntegrityError as exc:
            raise SensorSerialConflictError() from exc

    async def assign_sensor_to_role(
        self,
        *,
        serial_number: str,
        destination_node_name: str,
        destination_role: SensorRole,
        move_existing: bool,
    ) -> SensorAssignment | None:
        """Assign one serial, optionally moving its existing owner atomically.

        Returns the previous assignment when a cross-role or cross-node move
        occurred. The destination must be vacant; replacing an occupied role
        is deliberately a separate user decision.
        """

        try:
            async with (
                self._db_session_manager.session_factory() as session,
                session.begin(),
            ):
                destination_node = await session.scalar(
                    select(NodeDB)
                    .where(func.lower(NodeDB.name) == destination_node_name.lower())
                    .with_for_update()
                )
                if destination_node is None:
                    raise NodeNotFoundError(destination_node_name)

                destination_sensor = await session.scalar(
                    select(SensorDB)
                    .where(
                        SensorDB.node_id == destination_node.id,
                        SensorDB.role == destination_role,
                    )
                    .with_for_update()
                )
                if destination_sensor is None:
                    raise SensorNotFoundError(
                        destination_node.name,
                        destination_role,
                    )

                if destination_sensor.serial_number not in {
                    None,
                    serial_number,
                }:
                    raise SensorAssignmentConflictError(
                        f"{destination_node.name} / {destination_role.value} "
                        f"is assigned to sensor "
                        f"'{destination_sensor.serial_number}'. Unassign that "
                        "role before assigning another sensor."
                    )

                owner_result = await session.execute(
                    select(
                        SensorDB,
                        NodeDB.name,
                    )
                    .join(NodeDB)
                    .where(SensorDB.serial_number == serial_number)
                    .with_for_update()
                )
                owner_row = owner_result.one_or_none()

                if owner_row is None:
                    destination_sensor.serial_number = serial_number
                    await session.flush()
                    return None

                owner_sensor, owner_node_name = owner_row
                is_destination = owner_sensor.id == destination_sensor.id
                if is_destination:
                    return None

                previous_assignment = SensorAssignment(
                    serial_number=serial_number,
                    node_name=owner_node_name,
                    role=owner_sensor.role,
                )
                if not move_existing:
                    raise SensorSerialConflictError(
                        serial_number,
                        owner_node_name,
                        owner_sensor.role,
                    )

                # Flush the release before claiming the unique serial on its
                # destination role; both writes remain in this transaction.
                owner_sensor.serial_number = None
                await session.flush()
                destination_sensor.serial_number = serial_number
                await session.flush()
                return previous_assignment

        except IntegrityError as exc:
            raise SensorSerialConflictError(serial_number) from exc
