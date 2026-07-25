import { useCallback, useEffect, useState } from "react";
import {
  flashSensorLED,
  getApiErrorDetail,
  getApiErrorStatus,
  getSensorDiagnostics,
  getSensorReading,
  resetSensor,
  unassignNodeSensor,
} from "../../api";
import { formatMeasurement } from "../../domain/measurements";
import { useNotification } from "../../hooks/useNotification";
import SensorStatusFullModal from "./SensorStatusFullModal";

/**
 * Live sensor-detail workflow: reading, diagnostics, recovery, and LED flash.
 * The page selects a sensor; this container owns everything inside its modal.
 */
const SensorDetailModalContainer = ({
  nodeName,
  sensor,
  onClose,
  onAssignmentChanged,
}) => {
  const notify = useNotification();
  const [reading, setReading] = useState(null);
  const [diagnostics, setDiagnostics] = useState({ loading: true });
  const [loading, setLoading] = useState(true);

  const loadDiagnostics = useCallback(
    (sensorName) => {
      setDiagnostics({ loading: true });
      getSensorDiagnostics(nodeName, sensorName)
        .then((details) =>
          setDiagnostics(details ? { data: details } : { error: true }),
        )
        .catch(() => setDiagnostics({ error: true }));
    },
    [nodeName],
  );

  const loadReading = useCallback(
    async (sensorName) => {
      setLoading(true);
      try {
        setReading(await getSensorReading(nodeName, sensorName));
      } catch {
        setReading(null);
        notify(`Could not read ${sensorName} — node did not respond.`, "error");
      } finally {
        setLoading(false);
      }
    },
    [nodeName, notify],
  );

  useEffect(() => {
    if (sensor.status === "offline") {
      setReading(null);
      setDiagnostics({ error: true });
      setLoading(false);
      return;
    }

    loadDiagnostics(sensor.name);
    loadReading(sensor.name);
  }, [loadDiagnostics, loadReading, sensor.name, sensor.status]);

  const handleReset = async (sensorName) => {
    setLoading(true);
    try {
      const response = await resetSensor(nodeName, sensorName);

      if (response.status !== "ONLINE") {
        notify(`${sensorName} did not recover (status: ${response.status}).`, "error");
        console.error("Recovery did not restore the device:", response);
        return;
      }

      notify(
        `Sensor ${sensorName} recovered — reading ${formatMeasurement(
          response.value,
          response.unit,
        )}.`,
        "success",
      );
      setReading(await getSensorReading(nodeName, sensorName));
      loadDiagnostics(sensorName);
    } catch (error) {
      notify(
        getApiErrorDetail(error, `${sensorName} could not be recovered.`),
        "error",
      );
      console.error("Error recovering sensor:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleFlash = async (sensorName) => {
    try {
      const response = await flashSensorLED(nodeName, sensorName);
      notify(
        `${response.role} - SN: ${response.serial_number} flashing for ${response.seconds} seconds`,
        "success",
      );
    } catch (error) {
      const alreadyFlashing = getApiErrorStatus(error) === 409;
      notify(
        alreadyFlashing
          ? `${sensorName} is already flashing — wait for it to finish.`
          : getApiErrorDetail(
              error,
              `Unknown Error: ${sensorName} could not be reached.`,
            ),
        alreadyFlashing ? "warning" : "error",
      );
    }
  };

  const handleUnassign = async () => {
    try {
      await unassignNodeSensor(nodeName, sensor.name);
      notify(
        `Unassigned ${sensor.serialNumber} from ${nodeName} / ${sensor.name}.`,
        "success",
      );
      await onAssignmentChanged?.();
      onClose();
    } catch (error) {
      notify(
        getApiErrorDetail(error, `Could not unassign ${sensor.serialNumber}.`),
        "error",
      );
    }
  };

  const handleClose = (_, reason) => {
    if (reason !== "backdropClick" && reason !== "escapeKeyDown") {
      onClose();
    }
  };

  return (
    <SensorStatusFullModal
      open
      onClose={handleClose}
      sensor={reading}
      sensorName={sensor}
      diagnostics={diagnostics}
      loading={loading}
      onReset={handleReset}
      onFlash={handleFlash}
      onUnassign={handleUnassign}
    />
  );
};

export default SensorDetailModalContainer;
