import { strToU8, zipSync } from "fflate";
import {
  buildCsv,
  buildLiveReadings,
  buildNodeConfig,
  buildNodeOverview,
  buildRawHistory,
  buildSensorDiagnostics,
  buildSnapshot,
  buildTrendHistory,
  createDemoState,
  refreshDemoLiveReadings,
  roleForDevice,
} from "../demo/fixtures";
import {
  RTD_TEMPERATURE_BOUNDS,
  temperatureDeltaToCelsius,
  temperatureToCelsius,
} from "../domain/targets";

let state = createDemoState();

const copy = (value) =>
  value instanceof Blob || value instanceof Uint8Array ? value : structuredClone(value);

const reply = (data, headers = {}) => ({
  data: copy(data),
  headers,
  status: 200,
});

const apiError = (status, code, detail) => {
  const error = new Error(detail);
  error.response = { status, data: { code, detail } };
  throw error;
};

const parsedUrl = (url) => new URL(url, "https://demo.node-hub.local");

const findNode = (nodeName) => {
  const node = state.nodes.find((candidate) => candidate.name === nodeName);
  if (!node) {
    apiError(404, "NODE_NOT_FOUND", `Node '${nodeName}' was not found.`);
  }
  return node;
};

const requireReachableNode = (nodeName) => {
  const node = findNode(nodeName);
  if (!node.networkAddress) {
    apiError(
      409,
      "NODE_NOT_CONFIGURED",
      `Node '${nodeName}' does not have a network address.`,
    );
  }
  if (!node.reachable) {
    apiError(
      503,
      "NODE_UNAVAILABLE",
      `Node '${nodeName}' did not respond at ${node.networkAddress}.`,
    );
  }
  return node;
};

const pathMatch = (pathname, pattern) => {
  const match = pathname.match(pattern);
  return match?.slice(1).map(decodeURIComponent) ?? null;
};

const backupMetadata = () =>
  [...state.backupFiles.keys()].map((fileName, index) => ({
    file_name: fileName,
    last_modified: new Date(Date.now() - index * 24 * 60 * 60 * 1000).toISOString(),
  }));

const get = async (url) => {
  const { pathname, searchParams } = parsedUrl(url);

  if (pathname === "/config/nodes") {
    return reply(
      state.nodes.map((node) => buildNodeConfig(node, state.settings.temperature_unit)),
    );
  }

  if (pathname === "/config/settings") {
    return reply(state.settings);
  }

  if (pathname === "/scheduling/intervals") {
    return reply({
      results: [
        {
          job_id: "record_measurements_job",
          interval_minutes: state.recordingIntervalMinutes,
        },
      ],
    });
  }

  const snapshotRoute = pathMatch(
    pathname,
    /^\/monitoring\/live\/nodes\/([^/]+)\/snapshot$/,
  );
  if (snapshotRoute) {
    const node = requireReachableNode(snapshotRoute[0]);
    refreshDemoLiveReadings(node);
    return reply(buildSnapshot(node, state.settings.temperature_unit));
  }

  const sensorOverviewRoute = pathMatch(
    pathname,
    /^\/monitoring\/live\/nodes\/([^/]+)\/sensors$/,
  );
  if (sensorOverviewRoute) {
    return reply(
      buildNodeOverview(requireReachableNode(sensorOverviewRoute[0]), state.nodes),
    );
  }

  const liveReadingsRoute = pathMatch(
    pathname,
    /^\/monitoring\/live\/nodes\/([^/]+)\/raw-readings$/,
  );
  if (liveReadingsRoute) {
    const node = requireReachableNode(liveReadingsRoute[0]);
    return reply(buildLiveReadings(node, state.settings.temperature_unit));
  }

  const sensorDetailRoute = pathMatch(
    pathname,
    /^\/monitoring\/live\/nodes\/([^/]+)\/sensors\/([^/]+)$/,
  );
  if (sensorDetailRoute) {
    const [nodeName, role] = sensorDetailRoute;
    const node = requireReachableNode(nodeName);
    return reply(buildSensorDiagnostics(node, role, state.settings.temperature_unit));
  }

  if (pathname === "/monitoring/history/trends") {
    const hours = Number(searchParams.get("hours"));
    return reply(buildTrendHistory(state, hours));
  }

  if (pathname === "/monitoring/history/raw-readings") {
    const hours = Number(searchParams.get("hours"));
    return reply(buildRawHistory(state, hours));
  }

  if (pathname === "/backups") {
    return reply(backupMetadata());
  }

  const backupRoute = pathMatch(pathname, /^\/backups\/([^/]+)$/);
  if (backupRoute) {
    const [fileName] = backupRoute;
    const content = state.backupFiles.get(fileName);
    if (content == null) {
      apiError(404, "BACKUP_FILE_NOT_FOUND", `Backup '${fileName}' was not found.`);
    }
    return reply(new Blob([content], { type: "text/csv" }));
  }

  return apiError(404, "DEMO_ROUTE_NOT_FOUND", `No demo GET route for '${pathname}'.`);
};

const patch = async (url, body) => {
  const { pathname } = parsedUrl(url);

  if (pathname === "/config/settings") {
    if (body.temperature_unit && !["C", "F"].includes(body.temperature_unit)) {
      apiError(422, "VALIDATION_ERROR", "Temperature unit must be C or F.");
    }
    state.settings = { ...state.settings, ...body };
    return reply(state.settings);
  }

  const sensorRoute = pathMatch(
    pathname,
    /^\/config\/nodes\/([^/]+)\/sensors\/([^/]+)$/,
  );
  if (sensorRoute) {
    const [nodeName, role] = sensorRoute;
    const node = findNode(nodeName);
    if (!Object.hasOwn(node.sensors, role)) {
      apiError(404, "SENSOR_NOT_FOUND", `${role} does not exist on ${nodeName}.`);
    }
    node.sensors[role] = body.serial_number;
    return reply(buildNodeConfig(node, state.settings.temperature_unit));
  }

  const nodeRoute = pathMatch(pathname, /^\/config\/nodes\/([^/]+)$/);
  if (nodeRoute) {
    const node = findNode(nodeRoute[0]);
    if (Object.hasOwn(body, "network_address")) {
      node.networkAddress = body.network_address;
    }
    if (Object.hasOwn(body, "ideal_ph")) {
      if (body.ideal_ph != null && (body.ideal_ph < 0 || body.ideal_ph > 14)) {
        apiError(422, "VALIDATION_ERROR", "Ideal pH must be between 0 and 14.");
      }
      node.idealPh = body.ideal_ph;
      // Clearing an ideal drops its now-meaningless tolerance, like the hub.
      if (body.ideal_ph == null) {
        node.idealPhTolerance = null;
      }
    }
    if (Object.hasOwn(body, "ideal_ph_tolerance")) {
      if (body.ideal_ph_tolerance != null && node.idealPh == null) {
        apiError(
          422,
          "TOLERANCE_REQUIRES_IDEAL",
          "Set an ideal pH before setting a pH tolerance.",
        );
      }
      if (body.ideal_ph_tolerance != null && body.ideal_ph_tolerance < 0) {
        apiError(422, "VALIDATION_ERROR", "Tolerance must be zero or more.");
      }
      node.idealPhTolerance = body.ideal_ph_tolerance;
    }
    if (Object.hasOwn(body, "ideal_temp")) {
      // Arrives in the display unit; stored canonically in Celsius — and
      // bounded by the RTD probe's range, exactly like the hub.
      const unit = state.settings.temperature_unit;
      const celsius = temperatureToCelsius(body.ideal_temp, unit);
      if (celsius != null && (celsius < -200 || celsius > 850)) {
        const [low, high] = RTD_TEMPERATURE_BOUNDS[unit];
        apiError(
          422,
          "VALIDATION_ERROR",
          `Ideal temperature must be between ${low}°${unit} and ${high}°${unit}.`,
        );
      }
      node.idealTempCelsius = celsius;
      if (celsius == null) {
        node.idealTempToleranceCelsius = null;
      }
    }
    if (Object.hasOwn(body, "ideal_temp_tolerance")) {
      if (body.ideal_temp_tolerance != null && node.idealTempCelsius == null) {
        apiError(
          422,
          "TOLERANCE_REQUIRES_IDEAL",
          "Set an ideal temperature before setting a temperature tolerance.",
        );
      }
      if (body.ideal_temp_tolerance != null && body.ideal_temp_tolerance < 0) {
        apiError(422, "VALIDATION_ERROR", "Tolerance must be zero or more.");
      }
      node.idealTempToleranceCelsius = temperatureDeltaToCelsius(
        body.ideal_temp_tolerance,
        state.settings.temperature_unit,
      );
    }
    return reply(buildNodeConfig(node, state.settings.temperature_unit));
  }

  return apiError(
    404,
    "DEMO_ROUTE_NOT_FOUND",
    `No demo PATCH route for '${pathname}'.`,
  );
};

const put = async (url) => {
  const { pathname } = parsedUrl(url);
  const intervalRoute = pathMatch(
    pathname,
    /^\/scheduling\/interval\/recording\/(\d+)$/,
  );
  if (intervalRoute) {
    state.recordingIntervalMinutes = Number(intervalRoute[0]);
    return reply({
      message: `Measurement interval set to ${state.recordingIntervalMinutes} minute(s).`,
    });
  }

  return apiError(404, "DEMO_ROUTE_NOT_FOUND", `No demo PUT route for '${pathname}'.`);
};

const findSerialAssignment = (serialNumber) => {
  for (const node of state.nodes) {
    for (const [role, assignedSerial] of Object.entries(node.sensors)) {
      if (assignedSerial === serialNumber) {
        return { node, role };
      }
    }
  }
  return null;
};

const autoconfigure = (node) => {
  const mappedSerials = new Set(Object.values(node.sensors).filter(Boolean));
  const freeRoles = Object.entries(node.sensors)
    .filter(([, serial]) => serial === null)
    .map(([role]) => role);
  const assigned = {};
  const skipped = [];

  node.inventory.forEach((device) => {
    if (mappedSerials.has(device.serial_number)) return;

    const existingAssignment = findSerialAssignment(device.serial_number);
    if (existingAssignment) {
      skipped.push({
        serial_number: device.serial_number,
        device_type: device.device_type,
        reason: "ASSIGNED_ELSEWHERE",
        message: `Sensor '${device.serial_number}' was detected on ${node.name} but is assigned to ${existingAssignment.node.name} / ${existingAssignment.role}. Move or unassign it first.`,
      });
      return;
    }

    const role = roleForDevice(device, freeRoles);
    if (!role) {
      skipped.push({
        serial_number: device.serial_number,
        device_type: device.device_type,
        reason: "ROLE_OCCUPIED",
        message: `${device.device_type} sensor '${device.serial_number}' was not assigned because every matching role is occupied.`,
      });
      return;
    }

    node.sensors[role] = device.serial_number;
    assigned[role] = device.serial_number;
    mappedSerials.add(device.serial_number);
    freeRoles.splice(freeRoles.indexOf(role), 1);
  });

  return {
    node_name: node.name,
    assigned,
    skipped,
    connected_device_count: new Set(
      node.inventory.map((device) => device.serial_number),
    ).size,
  };
};

const post = async (url, body = {}) => {
  const { pathname } = parsedUrl(url);

  const autoconfigureRoute = pathMatch(
    pathname,
    /^\/control\/nodes\/([^/]+)\/autoconfigure$/,
  );
  if (autoconfigureRoute) {
    return reply(autoconfigure(requireReachableNode(autoconfigureRoute[0])));
  }

  const assignmentRoute = pathMatch(
    pathname,
    /^\/control\/nodes\/([^/]+)\/sensor-assignments$/,
  );
  if (assignmentRoute) {
    const node = requireReachableNode(assignmentRoute[0]);
    const device = node.inventory.find(
      (candidate) => candidate.serial_number === body.serial_number,
    );
    if (!device) {
      apiError(
        409,
        "SENSOR_ASSIGNMENT_CONFLICT",
        `Sensor '${body.serial_number}' is not currently detected on ${node.name}.`,
      );
    }
    if (!Object.hasOwn(node.sensors, body.role)) {
      apiError(404, "SENSOR_NOT_FOUND", `${body.role} does not exist on ${node.name}.`);
    }
    if (roleForDevice(device, [body.role]) !== body.role) {
      apiError(
        409,
        "SENSOR_ASSIGNMENT_CONFLICT",
        `${device.device_type} sensor '${device.serial_number}' cannot be assigned to ${body.role}.`,
      );
    }
    if (node.sensors[body.role] && node.sensors[body.role] !== body.serial_number) {
      apiError(
        409,
        "SENSOR_ASSIGNMENT_CONFLICT",
        `${node.name} / ${body.role} is already assigned.`,
      );
    }

    const previous = findSerialAssignment(body.serial_number);
    if (previous && (previous.node.name !== node.name || previous.role !== body.role)) {
      if (!body.move_existing) {
        apiError(
          409,
          "SENSOR_SERIAL_CONFLICT",
          `Sensor '${body.serial_number}' is assigned to ${previous.node.name} / ${previous.role}.`,
        );
      }
      previous.node.sensors[previous.role] = null;
    }

    node.sensors[body.role] = body.serial_number;
    return reply({
      node_name: node.name,
      role: body.role,
      serial_number: body.serial_number,
      moved_from_node: previous?.node.name ?? null,
      moved_from_role: previous?.role ?? null,
    });
  }

  const sensorActionRoute = pathMatch(
    pathname,
    /^\/control\/nodes\/([^/]+)\/sensors\/([^/]+)\/(reset|flash)$/,
  );
  if (sensorActionRoute) {
    const [nodeName, role, action] = sensorActionRoute;
    const node = requireReachableNode(nodeName);
    const serialNumber = node.sensors[role];
    if (!serialNumber) {
      apiError(404, "SENSOR_NOT_FOUND", `${role} is not assigned on ${nodeName}.`);
    }

    if (action === "flash") {
      const now = Date.now();
      if ((state.flashingUntilBySerial[serialNumber] ?? 0) > now) {
        apiError(409, "NODE_DEVICE_CONFLICT", `${serialNumber} is already flashing.`);
      }
      state.flashingUntilBySerial[serialNumber] =
        now + state.settings.flash_seconds * 1000;
      return reply({
        status: "success",
        message: "LED flash scheduled.",
        role,
        serial_number: serialNumber,
        seconds: state.settings.flash_seconds,
      });
    }

    const reading = buildLiveReadings(node, state.settings.temperature_unit).find(
      (candidate) => candidate.role === role,
    );
    return reply({
      role,
      serial_number: serialNumber,
      type: reading.type,
      value: reading.value,
      unit: reading.unit,
      timestamp: reading.timestamp,
      status: "ONLINE",
    });
  }

  if (pathname === "/backups/export") {
    const date = new Date().toISOString().slice(0, 10);
    // One derived artifact per calendar day, matching the real Hub. Repeated
    // manual exports refresh the day's complete CSV instead of creating copies.
    const fileName = `${date}_readings.csv`;
    const content = buildCsv(state);
    const rowCount = content.trim().split("\n").length - 1;
    state.backupFiles.set(fileName, content);
    return reply({
      message: `Exported ${rowCount} reading(s) to ${fileName}.`,
      file_name: fileName,
      rows: rowCount,
    });
  }

  if (pathname === "/backups/archive") {
    const files = Object.fromEntries(
      body.file_names.map((fileName) => {
        const content = state.backupFiles.get(fileName);
        if (content == null) {
          apiError(404, "BACKUP_FILE_NOT_FOUND", `Backup '${fileName}' was not found.`);
        }
        return [fileName, strToU8(content)];
      }),
    );
    const archive = zipSync(files);
    return reply(new Blob([archive], { type: "application/zip" }), {
      "content-disposition": 'attachment; filename="node-hub-backups_demo.zip"',
    });
  }

  return apiError(404, "DEMO_ROUTE_NOT_FOUND", `No demo POST route for '${pathname}'.`);
};

const remove = async (url) => {
  const { pathname } = parsedUrl(url);
  const backupRoute = pathMatch(pathname, /^\/backups\/([^/]+)$/);
  if (backupRoute) {
    const [fileName] = backupRoute;
    if (!state.backupFiles.delete(fileName)) {
      apiError(404, "BACKUP_FILE_NOT_FOUND", `Backup '${fileName}' was not found.`);
    }
    return reply({ detail: `File '${fileName}' successfully deleted.` });
  }

  return apiError(
    404,
    "DEMO_ROUTE_NOT_FOUND",
    `No demo DELETE route for '${pathname}'.`,
  );
};

export const demoApi = {
  get,
  patch,
  put,
  post,
  delete: remove,
};

// Match the live transport's public interface for the build-time alias.
export { demoApi as api };

export const resetDemoState = () => {
  state = createDemoState();
};
