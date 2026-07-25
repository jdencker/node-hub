import { api } from "./client";

/**
 * Fetch the fleet: every node the hub knows about, with its sensor slots.
 */
export const getNodes = async () => {
  const response = await api.get(`/config/nodes`);
  return response.data;
};

/**
 * Update a node's hub-side configuration. Accepts any subset of
 * `network_address` (host:port the hub reaches it at — the node itself
 * never learns this), `ideal_temp` (in the hub's display unit), and
 * `ideal_ph`. Null clears a value.
 */
export const updateNodeConfig = async (nodeName, patch) => {
  const response = await api.patch(`/config/nodes/${nodeName}`, patch);
  return response.data;
};

/**
 * Release one role's physical serial while preserving the permanent role,
 * node configuration, and all historical readings.
 */
export const unassignNodeSensor = async (nodeName, role) => {
  const response = await api.patch(`/config/nodes/${nodeName}/sensors/${role}`, {
    serial_number: null,
  });
  return response.data;
};
