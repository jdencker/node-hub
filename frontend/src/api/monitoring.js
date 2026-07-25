import { api } from "./client";

/**
 * Live snapshot for one node: current pH / temperature and, when the node
 * has configured ideals, the distance from them.
 */
export const getNodeSnapshot = async (nodeName) => {
  const response = await api.get(`/monitoring/live/nodes/${nodeName}/snapshot`);
  return response.data;
};

/**
 * Per-slot serial + live status for one node (PH, RTD1-3), as the hub
 * reports it. Shape it for the UI with domain/sensors.transformSensorData.
 */
export const getNodeSensorOverview = async (nodeName) => {
  const response = await api.get(`/monitoring/live/nodes/${nodeName}/sensors`);
  return response.data;
};

/**
 * A live reading for one sensor slot, straight off the device — the same
 * live-poll pattern as the dashboard node boxes, scoped to one node.
 * Null if the slot isn't in the node's current report.
 */
export const getSensorReading = async (nodeName, sensorName) => {
  const response = await api.get(`/monitoring/live/nodes/${nodeName}/raw-readings`);
  return response.data.find((reading) => reading.role === sensorName) ?? null;
};

/**
 * Read-only device diagnostics for one sensor slot: the node-enforced
 * settings (units, polling mode, ...) queried live from the device, so a
 * human can rule out misconfiguration. Not editable by design.
 */
export const getSensorDiagnostics = async (nodeName, sensorName) => {
  const response = await api.get(
    `/monitoring/live/nodes/${nodeName}/sensors/${sensorName}`,
  );
  return response.data;
};

// --------------------------- history ------------------------------ //

/**
 * Bounded node-grain trend buckets for the dashboard charts.
 */
export const getNodeTrendHistory = async (hours) => {
  const response = await api.get(`/monitoring/history/trends?hours=${hours}`);
  return response.data;
};

/**
 * Sensor-grain raw reading rows for the data grid.
 */
export const getRawReadingHistory = async (hours) => {
  const response = await api.get(`/monitoring/history/raw-readings?hours=${hours}`);
  return response.data;
};
