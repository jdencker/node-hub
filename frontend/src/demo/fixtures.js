import {
  temperatureDeltaToDisplayUnit,
  temperatureToDisplayUnit,
} from "../domain/targets";

const SENSOR_ROLES = ["PH", "RTD1", "RTD2", "RTD3"];

const round = (value, digits = 2) => Number(value.toFixed(digits));

const randomSignedOffset = (minimum, maximum, digits) => {
  const magnitude = minimum + Math.random() * (maximum - minimum);
  const sign = Math.random() < 0.5 ? -1 : 1;
  return round(sign * magnitude, digits);
};

const randomWithinTolerance = (ideal, tolerance, digits) =>
  round(ideal + randomSignedOffset(tolerance * 0.1, tolerance * 0.75, digits), digits);

const randomOutsideTolerance = (ideal, tolerance, digits) =>
  round(ideal + randomSignedOffset(tolerance * 1.25, tolerance * 3, digits), digits);

export const refreshDemoLiveReadings = (node) => {
  if (node.idealPh != null && node.idealPhTolerance != null) {
    node.livePh = randomWithinTolerance(node.idealPh, node.idealPhTolerance, 3);
  }

  if (node.idealTempCelsius != null && node.idealTempToleranceCelsius != null) {
    node.liveTempCelsius = randomOutsideTolerance(
      node.idealTempCelsius,
      node.idealTempToleranceCelsius,
      3,
    );
  }
};

const measurementTypeForRole = (role) => (role === "PH" ? "PH" : "TEMPERATURE");

const deviceTypeForRole = (role) => (role === "PH" ? "PH" : "RTD");

export const createDemoState = () => ({
  settings: {
    flash_seconds: 5,
    temperature_unit: "F",
    chart_history_hours: 72,
  },
  recordingIntervalMinutes: 20,
  flashingUntilBySerial: {},
  nodes: [
    {
      name: "A-Node",
      networkAddress: "10.0.0.50:8000",
      hostname: "sensor-node-a",
      reachable: true,
      idealTempCelsius: 25,
      idealPh: 7.1,
      // Live values put A-Node's pH inside its band (green ticker) and its
      // temperature just outside (red) — both verdict colors on one card.
      idealTempToleranceCelsius: 0.28,
      idealPhTolerance: 0.3,
      liveTempCelsius: randomOutsideTolerance(25, 0.28, 3),
      livePh: randomWithinTolerance(7.1, 0.3, 3),
      sensors: {
        PH: "PH-DEMO-A01",
        RTD1: "RTD-DEMO-A01",
        RTD2: null,
        RTD3: null,
      },
      inventory: [
        { serial_number: "PH-DEMO-A01", device_type: "PH" },
        { serial_number: "RTD-DEMO-A01", device_type: "RTD" },
        { serial_number: "RTD-DEMO-AVAILABLE", device_type: "RTD" },
      ],
    },
    {
      name: "B-Node",
      networkAddress: "10.0.0.127:8000",
      hostname: "sensor-node-b",
      reachable: false,
      idealTempCelsius: 24.5,
      idealPh: 7,
      idealTempToleranceCelsius: 0.56,
      idealPhTolerance: 0.2,
      liveTempCelsius: 24.7,
      livePh: 6.96,
      sensors: {
        PH: "PH-DEMO-B01",
        RTD1: "RTD-DEMO-B01",
        RTD2: "RTD-DEMO-B02",
        RTD3: null,
      },
      inventory: [
        { serial_number: "PH-DEMO-B01", device_type: "PH" },
        { serial_number: "RTD-DEMO-B01", device_type: "RTD" },
        { serial_number: "RTD-DEMO-B02", device_type: "RTD" },
      ],
    },
    {
      name: "C-Node",
      networkAddress: null,
      hostname: "sensor-node-c",
      reachable: true,
      idealTempCelsius: null,
      idealPh: null,
      idealTempToleranceCelsius: null,
      idealPhTolerance: null,
      liveTempCelsius: 23.9,
      livePh: 7.13,
      sensors: {
        PH: null,
        RTD1: null,
        RTD2: null,
        RTD3: null,
      },
      inventory: [
        { serial_number: "PH-DEMO-C01", device_type: "PH" },
        { serial_number: "RTD-DEMO-C01", device_type: "RTD" },
      ],
    },
  ],
  backupFiles: new Map([
    [
      "2026-07-20_readings.csv",
      "node_name,role,serial_number,value,unit,timestamp,status\nA-Node,PH,PH-DEMO-A01,7.08,PH,2026-07-20T12:00:00Z,ONLINE\n",
    ],
    [
      "2026-07-21_readings.csv",
      "node_name,role,serial_number,value,unit,timestamp,status\nA-Node,RTD1,RTD-DEMO-A01,77.72,F,2026-07-21T12:00:00Z,ONLINE\n",
    ],
  ]),
});

export const buildNodeConfig = (node, temperatureUnit) => ({
  name: node.name,
  network_address: node.networkAddress,
  ideal_temp: temperatureToDisplayUnit(node.idealTempCelsius, temperatureUnit),
  ideal_ph: node.idealPh,
  ideal_temp_tolerance: temperatureDeltaToDisplayUnit(
    node.idealTempToleranceCelsius,
    temperatureUnit,
  ),
  ideal_ph_tolerance: node.idealPhTolerance,
  temperature_unit: temperatureUnit,
  configured: node.networkAddress !== null,
  sensors: SENSOR_ROLES.map((role) => ({
    role,
    serial_number: node.sensors[role],
    type: measurementTypeForRole(role),
    configured: node.sensors[role] !== null,
  })),
});

const assignmentForSerial = (nodes, serialNumber) => {
  for (const node of nodes) {
    for (const [role, assignedSerial] of Object.entries(node.sensors)) {
      if (assignedSerial === serialNumber) {
        return { node_name: node.name, role };
      }
    }
  }
  return null;
};

const availableRolesForDevice = (node, deviceType) => {
  if (!["PH", "RTD"].includes(deviceType)) {
    return [];
  }

  return Object.entries(node.sensors)
    .filter(
      ([role, serialNumber]) =>
        serialNumber === null &&
        (deviceType === "PH" ? role === "PH" : role.startsWith("RTD")),
    )
    .map(([role]) => role);
};

export const buildNodeOverview = (node, nodes) => {
  const locallyAssignedSerials = new Set(Object.values(node.sensors).filter(Boolean));
  const detectedDevices = node.inventory
    .filter((device) => !locallyAssignedSerials.has(device.serial_number))
    .map((device) => {
      const assignment = assignmentForSerial(nodes, device.serial_number);
      return {
        serial_number: device.serial_number,
        device_type: device.device_type,
        status: device.status ?? "ONLINE",
        assigned_node_name: assignment?.node_name ?? null,
        assigned_role: assignment?.role ?? null,
        available_roles: availableRolesForDevice(node, device.device_type),
      };
    });

  return {
    node_name: node.name,
    node_ip: node.networkAddress,
    node_hostname: node.hostname,
    ph_sn: node.sensors.PH,
    ph_status: node.sensors.PH ? "ONLINE" : "OFFLINE",
    rtd1_sn: node.sensors.RTD1,
    rtd1_status: node.sensors.RTD1 ? "ONLINE" : "OFFLINE",
    rtd2_sn: node.sensors.RTD2,
    rtd2_status: node.sensors.RTD2 ? "ONLINE" : "OFFLINE",
    rtd3_sn: node.sensors.RTD3,
    rtd3_status: node.sensors.RTD3 ? "ONLINE" : "OFFLINE",
    detected_devices: detectedDevices,
    assignment_attention_count: detectedDevices.length,
  };
};

export const buildLiveReadings = (node, temperatureUnit) => {
  const timestamp = new Date().toISOString();

  return SENSOR_ROLES.flatMap((role) => {
    const serialNumber = node.sensors[role];
    if (!serialNumber) return [];

    const isPh = role === "PH";
    return [
      {
        node_name: node.name,
        role,
        serial_number: serialNumber,
        type: measurementTypeForRole(role),
        value: isPh
          ? node.livePh
          : temperatureToDisplayUnit(node.liveTempCelsius, temperatureUnit),
        unit: isPh ? "PH" : temperatureUnit,
        timestamp,
        status: "ONLINE",
      },
    ];
  });
};

export const buildSnapshot = (node, temperatureUnit) => {
  const temp = temperatureToDisplayUnit(node.liveTempCelsius, temperatureUnit);
  const idealTemp = temperatureToDisplayUnit(node.idealTempCelsius, temperatureUnit);
  const locallyAssignedSerials = new Set(Object.values(node.sensors).filter(Boolean));
  const assignmentAttentionCount = new Set(
    node.inventory
      .map((device) => device.serial_number)
      .filter((serialNumber) => !locallyAssignedSerials.has(serialNumber)),
  ).size;

  const phDifference =
    node.sensors.PH && node.idealPh != null ? node.livePh - node.idealPh : null;
  const tempDifference = temp != null && idealTemp != null ? temp - idealTemp : null;
  const hasAssignedTemperature = Object.entries(node.sensors).some(
    ([role, serial]) => role.startsWith("RTD") && serial,
  );

  return {
    node_name: node.name,
    timestamp: new Date().toISOString(),
    ph: node.sensors.PH ? node.livePh : null,
    temp: hasAssignedTemperature ? temp : null,
    temperature_unit: temperatureUnit,
    ph_diff: phDifference != null ? round(phDifference, 2) : null,
    temp_diff: tempDifference != null ? round(tempDifference, 1) : null,
    // Match the Hub: judge full-precision canonical values, then round only
    // the response fields above for presentation.
    ph_within_tolerance:
      phDifference != null && node.idealPhTolerance != null
        ? Math.abs(phDifference) <= node.idealPhTolerance
        : null,
    temp_within_tolerance:
      hasAssignedTemperature &&
      node.idealTempCelsius != null &&
      node.idealTempToleranceCelsius != null
        ? Math.abs(node.liveTempCelsius - node.idealTempCelsius) <=
          node.idealTempToleranceCelsius
        : null,
    assignment_attention_count: assignmentAttentionCount,
  };
};

export const buildSensorDiagnostics = (node, role, temperatureUnit) => {
  const serialNumber = node.sensors[role];
  if (!serialNumber) return null;

  const isPh = role === "PH";
  return {
    serial_number: serialNumber,
    device_type: deviceTypeForRole(role),
    status: "ONLINE",
    current_value: isPh
      ? node.livePh
      : temperatureToDisplayUnit(node.liveTempCelsius, temperatureUnit),
    unit: isPh ? "PH" : temperatureUnit,
    continuous_polling_enabled: false,
    led_enabled: true,
    response_codes_enabled: false,
    rtd_data_logger_enabled: isPh ? null : false,
    rtd_memory_has_stored_readings: isPh ? null : false,
  };
};

const summary = (average, spread, digits = 2) => ({
  average: round(average, digits),
  minimum: round(average - spread, digits),
  maximum: round(average + spread, digits),
});

// An unreachable node stopped reporting partway through the window: buckets
// after this fraction carry null summaries — exactly what the hub returns
// when a node has no recorded rows — so its trend line visibly ends while
// healthy nodes keep going.
const OFFLINE_CUTOFF_FRACTION = 0.62;

export const buildTrendHistory = (state, hours) => {
  const bucketMinutes = Math.max(1, Math.ceil((hours * 60) / 300));
  const bucketCount = Math.max(1, Math.floor((hours * 60) / bucketMinutes));
  const pointCount = Math.min(120, bucketCount);
  const stepMilliseconds = (hours * 60 * 60 * 1000) / pointCount;
  const now = Date.now();
  const historicNodes = state.nodes.filter((node) => node.name !== "C-Node");
  const points = [];

  for (let index = 0; index < pointCount; index += 1) {
    const timestamp = new Date(now - (pointCount - index) * stepMilliseconds);

    historicNodes.forEach((node, nodeIndex) => {
      const offline = !node.reachable && index / pointCount >= OFFLINE_CUTOFF_FRACTION;
      const wave = Math.sin(index / 6 + nodeIndex * 0.8);
      const phAverage = node.livePh + wave * 0.08;
      const tempAverageCelsius = node.liveTempCelsius + wave * 0.65;
      const temperature = summary(tempAverageCelsius, 0.22);

      points.push({
        node_name: node.name,
        timestamp: timestamp.toISOString(),
        ph: offline ? null : summary(phAverage, 0.025, 3),
        temperature: offline
          ? null
          : {
              average: temperatureToDisplayUnit(
                temperature.average,
                state.settings.temperature_unit,
              ),
              minimum: temperatureToDisplayUnit(
                temperature.minimum,
                state.settings.temperature_unit,
              ),
              maximum: temperatureToDisplayUnit(
                temperature.maximum,
                state.settings.temperature_unit,
              ),
            },
      });
    });
  }

  return {
    hours,
    bucket_minutes: bucketMinutes,
    temperature_unit: state.settings.temperature_unit,
    points,
  };
};

export const buildRawHistory = (state, hours) => {
  const now = Date.now();
  const rowCount = Math.min(96, Math.max(16, hours * 2));
  const rows = [];

  for (let index = 0; index < rowCount; index += 1) {
    const node = state.nodes[index % 2];
    const role = index % 3 === 0 ? "PH" : "RTD1";
    const isPh = role === "PH";
    const wave = Math.sin(index / 5);
    const value = isPh
      ? round(node.livePh + wave * 0.06, 3)
      : temperatureToDisplayUnit(
          node.liveTempCelsius + wave * 0.5,
          state.settings.temperature_unit,
        );

    rows.push({
      node_name: node.name,
      role,
      serial_number: node.sensors[role],
      type: measurementTypeForRole(role),
      value,
      unit: isPh ? "PH" : state.settings.temperature_unit,
      timestamp: new Date(
        now - ((index + 1) * hours * 60 * 60 * 1000) / rowCount,
      ).toISOString(),
      status: "ONLINE",
    });
  }

  return rows;
};

export const buildCsv = (state) => {
  const header = "node_name,role,serial_number,value,unit,timestamp,status";
  const rows = buildRawHistory(state, 24).map((reading) =>
    [
      reading.node_name,
      reading.role,
      reading.serial_number,
      reading.value,
      reading.unit,
      reading.timestamp,
      reading.status,
    ].join(","),
  );

  return [header, ...rows].join("\n") + "\n";
};

export const roleForDevice = (device, freeRoles) =>
  device.device_type === "PH"
    ? freeRoles.find((role) => role === "PH")
    : freeRoles.find((role) => role.startsWith("RTD"));
