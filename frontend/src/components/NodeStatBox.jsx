import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  Button,
  Tooltip,
  useTheme,
  CircularProgress,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { nodeSeriesColor, tokens } from "../theme";
import {
  OilBarrelOutlined,
  SettingsOutlined,
  WarningAmberOutlined,
} from "@mui/icons-material";
import { getNodeSnapshot } from "../api";
import { formatMeasurementUnit } from "../domain/measurements";
import { useApiData } from "../hooks/useApiData";
import NodeUnreachable from "./NodeUnreachable";

const NodeStatBox = ({
  thisNodeName,
  nodeOrder = [],
  address,
  targets = {},
  updateTrigger,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const identityColor = nodeSeriesColor(thisNodeName, nodeOrder);
  const attentionColor =
    theme.palette.mode === "dark" ? colors.yellowAccent[400] : colors.yellowAccent[200];
  const navigate = useNavigate();

  // An unconfigured node has nowhere to fetch from — the body shows the
  // configure call-to-action instead of a doomed request's error state.
  const fetchSnapshot = useCallback(
    () => (address ? getNodeSnapshot(thisNodeName) : Promise.resolve(null)),
    // updateTrigger intentionally re-runs the fetch when the dashboard's
    // Update button toggles it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [thisNodeName, address, updateTrigger],
  );
  const { data: nodeReadings, loading, error } = useApiData(fetchSnapshot);

  const {
    timestamp,
    ph,
    ph_diff,
    ph_within_tolerance,
    temp,
    temp_diff,
    temp_within_tolerance,
    temperature_unit,
    assignment_attention_count,
  } = nodeReadings ?? {};
  // The hub converts values into its configured display unit and names it in
  // the snapshot — render what it says, never an assumed unit.
  const temperatureUnitLabel = formatMeasurementUnit(temperature_unit);
  const phTarget = targets.ph ?? {};
  const temperatureTarget = targets.temperature ?? {};

  // The deviation renders ticker-style: signed, small, judged by the hub's
  // within-tolerance verdict — green inside the tolerance band, red outside
  // it in either direction (drifting high is no healthier than drifting
  // low), neutral when the node has no tolerance to judge against.
  const tickerColor = (withinTolerance) => {
    if (withinTolerance === true) return colors.greenAccent[400];
    if (withinTolerance === false) return colors.redAccent[400];
    return colors.grey[300];
  };

  // A missing value means "no sensor mapped / not reporting" — show a muted
  // em-dash rather than a blank or an error; a node without an ideal target
  // has no deviation, so the ticker disappears entirely.
  const readingRow = ({
    label,
    value,
    diff,
    withinTolerance,
    ideal,
    tolerance,
    unitLabel = "",
  }) => {
    const suffix = unitLabel ? ` ${unitLabel}` : "";
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          mt: "2px",
        }}
      >
        <Typography
          variant="h5"
          sx={{ color: value == null ? colors.grey[500] : colors.greenAccent[300] }}
        >
          {label}: {value == null ? "—" : `${value}${suffix}`}
        </Typography>
        {diff != null && (
          <Tooltip
            title={
              ideal != null
                ? `Ideal: ${ideal}${tolerance != null ? ` ± ${tolerance}` : ""}${suffix}`
                : ""
            }
            placement="top"
            arrow
            describeChild
          >
            <Typography
              variant="h6"
              sx={{
                fontStyle: "italic",
                color: tickerColor(withinTolerance),
              }}
            >
              {diff > 0 ? `+${diff}` : diff}
              {suffix}
            </Typography>
          </Tooltip>
        )}
      </Box>
    );
  };

  // "Jul 15, 11:48:13 AM" — clearly a timestamp, without ISO noise.
  const readingTime = new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });

  // The header (name + icon) always renders; only the readings area below it
  // switches between unconfigured / loading / unreachable / data.
  let body;
  if (!address) {
    // Seeded but never pointed at hardware — offer the fix, not an error.
    body = (
      <Box
        sx={{
          minHeight: "72px",
          display: "flex",
          flexDirection: "column",
          gap: 1,
          mt: "8px",
        }}
      >
        <Typography variant="h6" sx={{ color: colors.grey[300] }}>
          No address configured
        </Typography>
        <Button
          variant="outlined"
          size="small"
          startIcon={<SettingsOutlined />}
          onClick={() =>
            navigate(`/settings?tab=fleet&node=${encodeURIComponent(thisNodeName)}`)
          }
          sx={{
            alignSelf: "flex-start",
            color: colors.greenAccent[400],
            borderColor: colors.greenAccent[400],
            textTransform: "none",
            "&:hover": {
              borderColor: colors.selectionAccent,
              color: colors.selectionAccent,
            },
          }}
        >
          Configure Node Address
        </Button>
      </Box>
    );
  } else if (loading) {
    body = (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          mt: "8px",
          minHeight: "72px",
        }}
      >
        <CircularProgress size={24} color="primary" />
        <Typography variant="h6" sx={{ color: colors.grey[300] }}>
          Loading readings...
        </Typography>
      </Box>
    );
  } else if (error) {
    // An unreachable node is a normal fleet condition — show the shared
    // notice (identical wording everywhere), not a raw error dump.
    body = (
      <Box
        sx={{
          minHeight: "72px",
        }}
      >
        <NodeUnreachable address={address} />
      </Box>
    );
  } else {
    body = (
      <Box
        sx={{
          minHeight: "72px",
        }}
      >
        {readingRow({
          label: "pH",
          value: ph,
          diff: ph_diff,
          withinTolerance: ph_within_tolerance,
          ideal: phTarget.ideal,
          tolerance: phTarget.tolerance,
        })}
        {readingRow({
          label: "Temp",
          value: temp,
          diff: temp_diff,
          withinTolerance: temp_within_tolerance,
          ideal: temperatureTarget.ideal,
          tolerance: temperatureTarget.tolerance,
          unitLabel: temperatureUnitLabel,
        })}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            mt: "6px",
          }}
        >
          <Typography
            variant="h6"
            sx={{
              fontStyle: "italic",
              color: colors.grey[300],
            }}
          >
            as of {readingTime}
          </Typography>
          {assignment_attention_count > 0 && (
            <Tooltip
              title={
                assignment_attention_count === 1
                  ? "Click to review this connected device’s role assignment."
                  : "Click to review these connected devices’ role assignments."
              }
              placement="top"
              arrow
            >
              <Button
                variant="outlined"
                size="small"
                startIcon={<WarningAmberOutlined />}
                aria-label={`${assignment_attention_count} detected ${
                  assignment_attention_count === 1 ? "device" : "devices"
                }`}
                onClick={() =>
                  navigate(
                    `/monitoring/sensors?node=${encodeURIComponent(thisNodeName)}`,
                  )
                }
                sx={{
                  color: attentionColor,
                  borderColor: attentionColor,
                  backgroundColor: alpha(attentionColor, 0.08),
                  fontSize: "0.72rem",
                  lineHeight: 1.2,
                  textTransform: "none",
                  justifyContent: "flex-start",
                  ml: "auto",
                  px: 1.25,
                  py: 0.5,
                  transition:
                    "background-color 150ms ease, border-color 150ms ease, transform 150ms ease",
                  "&:hover": {
                    color: attentionColor,
                    borderColor: attentionColor,
                    backgroundColor: alpha(attentionColor, 0.18),
                    transform: "translateY(-1px)",
                  },
                }}
              >
                {assignment_attention_count} Detected{" "}
                {assignment_attention_count === 1 ? "Device" : "Devices"}
              </Button>
            </Tooltip>
          )}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: "100%",
        mx: { xs: 2, sm: 3.75 },
        py: { xs: 2, sm: 0 },
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <Typography
          variant="h4"
          sx={{
            fontWeight: "bold",
            color: colors.grey[100],
          }}
        >
          {thisNodeName}
        </Typography>
        <OilBarrelOutlined
          data-testid="node-series-icon"
          sx={{ color: identityColor }}
        />
      </Box>
      {body}
    </Box>
  );
};

export default NodeStatBox;
