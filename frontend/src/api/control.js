import { api } from "./client";

/**
 * Assign each unmapped device to a free role slot of matching type.
 */
export const autoconfigureNodeSensors = async (nodeName) => {
  const response = await api.post(`/control/nodes/${nodeName}/autoconfigure`);
  return response.data;
};

/**
 * Assign a live device to an open Hub role. `moveExisting` explicitly allows
 * the Hub to release the serial's previous owner in the same transaction.
 */
export const assignNodeSensor = async (
  nodeName,
  serialNumber,
  role,
  moveExisting = false,
) => {
  const response = await api.post(`/control/nodes/${nodeName}/sensor-assignments`, {
    serial_number: serialNumber,
    role,
    move_existing: moveExisting,
  });
  return response.data;
};

/**
 * Drop and reclaim a sensor’s USB connection, then verify recovery.
 */
export const resetSensor = async (nodeName, sensorName) => {
  const response = await api.post(
    `/control/nodes/${nodeName}/sensors/${sensorName}/reset`,
  );
  return response.data;
};

/**
 * Blink a sensor board’s LED so it can be physically identified.
 */
export const flashSensorLED = async (nodeName, sensorName) => {
  const response = await api.post(
    `/control/nodes/${nodeName}/sensors/${sensorName}/flash`,
  );
  return response.data;
};
