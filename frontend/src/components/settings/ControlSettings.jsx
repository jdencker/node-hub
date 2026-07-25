import { useCallback, useEffect, useState } from "react";
import { Box } from "@mui/material";
import { getAppSettings, updateAppSettings } from "../../api";
import { useApiData } from "../../hooks/useApiData";
import { useNotification } from "../../hooks/useNotification";
import SelectSettingCard from "./SelectSettingCard";

// Flash duration choices, in seconds (node caps at 60 — long enough to walk
// to the hardware and watch it blink).
const FLASH_CHOICES = [5, 10, 15, 30, 60].map((seconds) => ({
  value: seconds,
  label: `${seconds} second${seconds > 1 ? "s" : ""}`,
}));

const ControlSettings = () => {
  const notify = useNotification();
  const [flashSeconds, setFlashSeconds] = useState("");
  const [appliedFlashSeconds, setAppliedFlashSeconds] = useState("");

  const fetchAppSettings = useCallback(() => getAppSettings(), []);
  const { data: appSettings, error: appSettingsError } = useApiData(fetchAppSettings);

  useEffect(() => {
    if (!appSettings) return;
    setFlashSeconds(appSettings.flash_seconds);
    setAppliedFlashSeconds(appSettings.flash_seconds);
  }, [appSettings]);

  useEffect(() => {
    if (appSettingsError) notify("Failed to load device control settings.", "error");
  }, [appSettingsError, notify]);

  const applyFlashSeconds = async () => {
    try {
      const updated = await updateAppSettings({ flash_seconds: flashSeconds });
      setAppliedFlashSeconds(updated.flash_seconds);
      notify(
        `LED flash duration is now ${updated.flash_seconds} second(s).`,
        "success",
      );
    } catch {
      notify("Failed to update the LED flash duration.", "error");
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <SelectSettingCard
        title="LED Flash Duration"
        description="How long a sensor's locate LED blinks when flashed from the
          Sensor Configuration page. Readings from a flashing sensor are allowed
          through on 5s intervals — none are lost."
        selectLabel="Duration"
        choices={FLASH_CHOICES}
        value={flashSeconds}
        appliedValue={appliedFlashSeconds}
        onChange={setFlashSeconds}
        onApply={applyFlashSeconds}
      />
    </Box>
  );
};

export default ControlSettings;
