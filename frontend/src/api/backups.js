import { api } from "./client";

export const getBackupDataFileMetadata = async () => {
  const response = await api.get(`/backups`);
  return response.data;
};

/**
 * Write today's readings (so far) to their CSV on demand — the manual
 * counterpart of the hub's nightly export job.
 */
export const exportBackupNow = async () => {
  const response = await api.post(`/backups/export`);
  return response.data;
};

/**
 * Bulk download: the hub bundles the selected backup files into one zip.
 */
export const downloadBackupArchive = async (fileNames) => {
  const response = await api.post(
    `/backups/archive`,
    { file_names: fileNames },
    { responseType: "blob" },
  );
  const disposition = response.headers["content-disposition"];
  const fileName =
    disposition?.match(/filename="?([^"]+)"?/)?.[1] ?? "node-hub-backups.zip";

  return {
    blob: response.data,
    fileName,
  };
};

export const downloadBackupDataFile = async (fileName) => {
  const response = await api.get(`/backups/${fileName}`, {
    responseType: "blob",
  });
  return response.data;
};

export const deleteBackupDataFile = async (fileName) => {
  const response = await api.delete(`/backups/${fileName}`);
  return response.data;
};
