import { Box, Button, Divider, Typography, useTheme } from "@mui/material";
import { AutoFixHighOutlined } from "@mui/icons-material";
import { tokens } from "../../theme";
import { formatMeasurement } from "../../domain/measurements";
import DetectedDevicesSection from "./DetectedDevicesSection";
import SensorSections from "./SensorSections";

// One node's configuration view: read-only identity (the hub-configured
// address and ideal targets beside the node's self-reported hostname —
// editing lives in Settings), the autoconfigure action, and the per-slot
// card sections.
const NodeSensorDetail = ({
  nodeData,
  nodeConfig,
  onAutoconfigure,
  onAssignmentChanged,
  onSensorClick,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const identityItem = (label, value) => (
    <Box>
      <Typography variant="h6" sx={{ color: colors.grey[400] }}>
        {label}
      </Typography>
      <Typography variant="h3" sx={{ color: colors.grey[100], fontWeight: "bold" }}>
        {value}
      </Typography>
    </Box>
  );

  // "77 °F ± 3" — the target and how far a reading may drift from it.
  const targetText = (ideal, tolerance, unit) => {
    if (ideal == null) return "—";
    const base = formatMeasurement(ideal, unit);
    return tolerance != null ? `${base} ± ${tolerance}` : base;
  };

  return (
    <Box
      sx={{
        width: "100%",
      }}
    >
      <Box
        sx={{
          display: "flex",
          gap: { xs: 4, lg: 8 },
          mb: 3,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        {identityItem("Network Address", nodeData?.nodeIp ?? "Not configured")}
        {identityItem("Reported Hostname", nodeData?.nodeHostname ?? "—")}
        {identityItem(
          "Ideal Temp",
          targetText(
            nodeConfig?.ideal_temp,
            nodeConfig?.ideal_temp_tolerance,
            nodeConfig?.temperature_unit,
          ),
        )}
        {identityItem(
          "Ideal pH",
          targetText(nodeConfig?.ideal_ph, nodeConfig?.ideal_ph_tolerance, null),
        )}
        <Box
          sx={{
            flexGrow: 1,
          }}
        />
        {/* Map every unmapped device on this node's bus to a free role slot. */}
        <Button
          variant="contained"
          startIcon={<AutoFixHighOutlined />}
          onClick={onAutoconfigure}
          sx={{
            backgroundColor: colors.greenAccent[600],
            color: colors.grey[100],
            height: "48px",
            "&:hover": { backgroundColor: colors.greenAccent[700] },
          }}
        >
          Autoconfigure
        </Button>
      </Box>
      <Divider sx={{ backgroundColor: colors.grey[700], marginBottom: 2 }} />
      <DetectedDevicesSection
        nodeName={nodeConfig?.name}
        devices={nodeData?.detectedDevices ?? []}
        onAssignmentChanged={onAssignmentChanged}
      />
      {(nodeData?.detectedDevices?.length ?? 0) > 0 && (
        <Typography
          variant="h3"
          sx={{
            mt: 4,
            mb: 0.5,
            color: colors.grey[100],
            fontWeight: "bold",
          }}
        >
          Current Assigned Devices
        </Typography>
      )}
      <SensorSections nodeData={nodeData} onSensorClick={onSensorClick} />
    </Box>
  );
};

export default NodeSensorDetail;
