/**
 * Shape the hub's per-slot sensor overview for the UI: split the four role
 * slots into pH/temperature groups, normalize statuses to lowercase, and
 * carry the node identity for the read-only Configuration Details section.
 */
export const transformSensorData = (apiResponse) => {
  const sensors = [
    { name: "PH", snField: "ph_sn", statusField: "ph_status", type: "ph" },
    { name: "RTD1", snField: "rtd1_sn", statusField: "rtd1_status", type: "temp" },
    { name: "RTD2", snField: "rtd2_sn", statusField: "rtd2_status", type: "temp" },
    { name: "RTD3", snField: "rtd3_sn", statusField: "rtd3_status", type: "temp" },
  ];

  const transformedData = sensors.map((sensor, index) => {
    const serialNumber = apiResponse[sensor.snField];

    return {
      id: index + 1,
      name: sensor.name,
      serialNumber,
      // An empty Hub role is unassigned, not an offline physical sensor.
      // Preserve that distinction even though the API's status fallback is
      // OFFLINE in both cases.
      status: serialNumber
        ? apiResponse[sensor.statusField].toLowerCase()
        : "unassigned",
      type: sensor.type,
    };
  });

  return {
    phSensors: transformedData.filter((sensor) => sensor.type === "ph"),
    tempSensors: transformedData.filter((sensor) => sensor.type === "temp"),
    detectedDevices: (apiResponse.detected_devices ?? []).map((device) => ({
      serialNumber: device.serial_number,
      deviceType: device.device_type,
      status: device.status.toLowerCase(),
      assignment:
        device.assigned_node_name && device.assigned_role
          ? {
              nodeName: device.assigned_node_name,
              role: device.assigned_role,
            }
          : null,
      availableRoles: device.available_roles,
    })),
    assignmentAttentionCount: apiResponse.assignment_attention_count ?? 0,
    nodeIp: apiResponse.node_ip,
    nodeHostname: apiResponse.node_hostname,
  };
};

/**
 * One notification for an autoconfigure response.
 *
 * The hub answers with structured results: `assigned` maps role -> serial for
 * every new assignment, and each `skipped` entry carries a server-built,
 * reason-specific message (role occupied, unsupported device type, duplicate
 * inventory entry). Surface those messages verbatim instead of guessing at a
 * single cause.
 */
export const buildAutoconfigureSummary = (nodeName, response) => {
  const assigned = Object.entries(response.assigned ?? {});
  const skipped = response.skipped ?? [];

  const parts = [];
  if (assigned.length > 0) {
    parts.push(
      `${nodeName}: assigned ` +
        assigned.map(([role, serial]) => `${role} ← ${serial}`).join(", ") +
        ".",
    );
  } else if (skipped.length === 0) {
    parts.push(
      response.connected_device_count === 0
        ? `${nodeName}: no connected devices were found. Existing assignments were preserved.`
        : `${nodeName}: nothing to assign — every connected device already has a role.`,
    );
  } else {
    parts.push(`${nodeName}: nothing assigned.`);
  }
  parts.push(...skipped.map((device) => device.message));

  return {
    message: parts.join(" "),
    severity: skipped.length > 0 ? "warning" : "success",
  };
};
