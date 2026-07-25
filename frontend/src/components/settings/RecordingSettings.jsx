import { useCallback, useEffect, useState } from "react";
import { Box } from "@mui/material";
import { getIntervals, setRecordingInterval } from "../../api";
import { useApiData } from "../../hooks/useApiData";
import { useNotification } from "../../hooks/useNotification";
import SelectSettingCard from "./SelectSettingCard";

// Cadence choices, in minutes. 1-2 min suits live demos; longer suits unattended runs.
const INTERVAL_CHOICES = [1, 2, 5, 10, 15, 20, 30, 60].map((minutes) => ({
  value: minutes,
  label: `${minutes} minute${minutes > 1 ? "s" : ""}`,
}));

const RECORDING_JOB_ID = "record_measurements_job";

const RecordingSettings = () => {
  const notify = useNotification();
  const [recordingMinutes, setRecordingMinutes] = useState("");
  const [appliedRecordingMinutes, setAppliedRecordingMinutes] = useState("");

  const fetchIntervals = useCallback(() => getIntervals(), []);
  const { data: intervals, error: intervalsError } = useApiData(fetchIntervals);

  // Sync the editable form state from what the scheduler is actually running.
  useEffect(() => {
    for (const job of intervals ?? []) {
      if (job.job_id === RECORDING_JOB_ID) {
        const minutes = Math.round(job.interval_minutes);
        setRecordingMinutes(minutes);
        setAppliedRecordingMinutes(minutes);
      }
    }
  }, [intervals]);

  useEffect(() => {
    if (intervalsError) notify("Failed to load current intervals.", "error");
  }, [intervalsError, notify]);

  const applyInterval = async () => {
    try {
      await setRecordingInterval(recordingMinutes);
      setAppliedRecordingMinutes(recordingMinutes);
      notify(
        `Node measurements now recorded every ${recordingMinutes} minute(s).`,
        "success",
      );
    } catch {
      notify("Failed to update the node measurements interval.", "error");
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <SelectSettingCard
        title="Node Measurements"
        description="How often the hub polls each node once, storing both its
          sensor-level Raw Data rows and its node-level dashboard trend point."
        selectLabel="Every"
        choices={INTERVAL_CHOICES}
        value={recordingMinutes}
        appliedValue={appliedRecordingMinutes}
        onChange={setRecordingMinutes}
        onApply={applyInterval}
      />
    </Box>
  );
};

export default RecordingSettings;
