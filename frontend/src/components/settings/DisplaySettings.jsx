import { useCallback, useEffect, useState } from "react";
import { Box, Button, TextField, useTheme } from "@mui/material";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import { tokens } from "../../theme";
import { getAppSettings, updateAppSettings } from "../../api";
import {
  MAX_HISTORY_HOURS,
  formatHistoryHours,
  isValidHistoryHours,
} from "../../domain/time";
import { useApiData } from "../../hooks/useApiData";
import { useNotification } from "../../hooks/useNotification";
import SettingsCard from "./SettingsCard";
import { CONTROL_HEIGHT, CONTROL_WIDTH } from "./controlDimensions";

const DisplaySettings = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const notify = useNotification();

  const [chartHistoryHours, setChartHistoryHours] = useState("");
  const [appliedChartHistoryHours, setAppliedChartHistoryHours] = useState("");

  const fetchAppSettings = useCallback(() => getAppSettings(), []);
  const { data: appSettings, error: appSettingsError } = useApiData(fetchAppSettings);

  useEffect(() => {
    if (!appSettings) return;
    setChartHistoryHours(appSettings.chart_history_hours);
    setAppliedChartHistoryHours(appSettings.chart_history_hours);
  }, [appSettings]);

  useEffect(() => {
    if (appSettingsError) notify("Failed to load display settings.", "error");
  }, [appSettingsError, notify]);

  const applyChartHistoryHours = async () => {
    const hours = Number(chartHistoryHours);

    try {
      const updated = await updateAppSettings({ chart_history_hours: hours });
      setChartHistoryHours(updated.chart_history_hours);
      setAppliedChartHistoryHours(updated.chart_history_hours);
      notify(
        `Dashboard charts now show ${formatHistoryHours(updated.chart_history_hours)}.`,
        "success",
      );
    } catch {
      notify("Failed to update the chart history horizon.", "error");
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <SettingsCard
        title="Chart History"
        description="How many hours of recorded node reports appear on the dashboard
          trend charts. Chart resolution adjusts automatically for longer horizons."
      >
        <Box
          sx={{
            display: "flex",
            gap: 2,
            alignItems: "flex-start",
            flexDirection: { xs: "column", sm: "row" },
          }}
        >
          <TextField
            label="Hours"
            type="number"
            value={chartHistoryHours}
            error={chartHistoryHours !== "" && !isValidHistoryHours(chartHistoryHours)}
            helperText={
              isValidHistoryHours(chartHistoryHours)
                ? formatHistoryHours(chartHistoryHours)
                : `Enter a whole number from 1 to ${MAX_HISTORY_HOURS}.`
            }
            slotProps={{
              htmlInput: {
                min: 1,
                max: MAX_HISTORY_HOURS,
                step: 1,
              },
            }}
            onChange={(event) => setChartHistoryHours(event.target.value)}
            sx={{ width: { xs: "100%", sm: CONTROL_WIDTH } }}
          />
          <Button
            variant="contained"
            startIcon={<SaveOutlinedIcon />}
            disabled={
              !isValidHistoryHours(chartHistoryHours) ||
              Number(chartHistoryHours) === appliedChartHistoryHours
            }
            onClick={applyChartHistoryHours}
            sx={{
              width: { xs: "100%", sm: CONTROL_WIDTH },
              height: CONTROL_HEIGHT,
              backgroundColor: colors.blueAccent[700],
              color: colors.grey[100],
              "&:hover": { backgroundColor: colors.selectionAccent },
            }}
          >
            Apply
          </Button>
        </Box>
      </SettingsCard>
    </Box>
  );
};

export default DisplaySettings;
