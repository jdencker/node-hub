import { api } from "./client";

/**
 * Hub runtime settings persisted in the database: device-control defaults,
 * display unit, and dashboard chart horizon.
 */
export const getAppSettings = async () => {
  const response = await api.get(`/config/settings`);
  return response.data;
};

export const updateAppSettings = async (patch) => {
  const response = await api.patch(`/config/settings`, patch);
  return response.data;
};

/**
 * Current measurement cadence: [{job_id, interval_minutes}].
 */
export const getIntervals = async () => {
  const response = await api.get(`/scheduling/intervals`);
  return response.data.results;
};

/**
 * Set how often one node poll produces raw rows and a trend report.
 */
export const setRecordingInterval = async (minutes) => {
  const response = await api.put(`/scheduling/interval/recording/${minutes}`);
  return response.data;
};
