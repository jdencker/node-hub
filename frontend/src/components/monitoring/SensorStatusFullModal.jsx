import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  CircularProgress,
  Typography,
  Box,
  useTheme,
} from "@mui/material";
import { tokens } from "../../theme";
import {
  formatEnabled,
  formatMeasurement,
  formatMeasurementUnit,
} from "../../domain/measurements";
import {
  RestartAlt as RecoverIcon,
  DeviceThermostat as TemperatureIcon,
  Opacity as PhIcon,
  WbIncandescent as LEDIcon,
  Close as CloseIcon,
} from "@mui/icons-material";
import UnassignSensorButton from "./UnassignSensorButton";

// The modal shows a LIVE reading (fetched when it opens — same pattern as the
// dashboard node boxes) plus the slot's identity and the two live device
// actions. Below that, READ-ONLY device diagnostics: the node-enforced
// settings (units, polling mode, ...), queried live so a human can rule out
// misconfiguration — displayed, never editable.
const SensorStatusFullModal = ({
  open,
  onClose,
  sensor,
  sensorName,
  diagnostics,
  onReset,
  onFlash,
  onUnassign,
  loading,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  // `sensorName` is the slot card ({name, serialNumber, status, type});
  // `sensor` is the live RawSensorReading (or null if the read failed).
  const status = (sensor?.status || sensorName.status || "unknown").toUpperCase();
  const isOnline = status === "ONLINE";
  const isError = status === "ERROR";
  const statusColor = isOnline ? colors.greenAccent[300] : colors.redAccent[500];

  const modalIconConfig = {
    temp: <TemperatureIcon sx={{ color: statusColor, fontSize: 40 }} />,
    ph: <PhIcon sx={{ color: statusColor, fontSize: 40 }} />,
  };
  const icon = modalIconConfig[sensorName.type];
  const title = sensorName.name + " - (" + sensorName.serialNumber + ")";

  // Read-only diagnostics rows (Hub API SensorSettings shape); the RTD-only
  // flags are null for pH devices and their rows render only when present.
  const diagnosticRows = diagnostics?.data
    ? [
        ["Units", formatMeasurementUnit(diagnostics.data.unit)],
        [
          "Continuous Polling",
          formatEnabled(diagnostics.data.continuous_polling_enabled),
        ],
        ["LED", formatEnabled(diagnostics.data.led_enabled)],
        ["Response Codes", formatEnabled(diagnostics.data.response_codes_enabled)],
        ...(diagnostics.data.rtd_data_logger_enabled != null
          ? [
              [
                "Internal Data Logger",
                formatEnabled(diagnostics.data.rtd_data_logger_enabled),
              ],
            ]
          : []),
        ...(diagnostics.data.rtd_memory_has_stored_readings != null
          ? [
              [
                "Internal Memory",
                diagnostics.data.rtd_memory_has_stored_readings
                  ? "Stored readings present"
                  : "Empty",
              ],
            ]
          : []),
      ]
    : [];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      sx={{
        "& .MuiDialog-paper": {
          border: `3px solid ${statusColor}`,
          borderRadius: "8px",
        },
      }}
    >
      {/* Header */}
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          backgroundColor: colors.primary[400],
          color: colors.grey[100],
          fontSize: "30px",
          fontWeight: "bold",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          {icon}
          {title}
        </Box>
        <IconButton
          onClick={onClose}
          aria-label="Close"
          sx={{
            backgroundColor: colors.redAccent[500],
            color: colors.grey[100],
            borderRadius: "4px",
            "&:hover": { backgroundColor: colors.redAccent[600] },
          }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      {/* Content */}
      <DialogContent sx={{ backgroundColor: colors.primary[500], padding: "20px" }}>
        {loading ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: "20px",
            }}
          >
            <CircularProgress size={28} color="secondary" />
            <Typography variant="h6" sx={{ color: colors.grey[300] }}>
              Reading device...
            </Typography>
          </Box>
        ) : (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
              pt: "10px",
            }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Typography variant="h4" sx={{ color: statusColor, fontWeight: "bold" }}>
                Status: {status.charAt(0) + status.slice(1).toLowerCase()}
              </Typography>
              <Typography
                variant="h4"
                sx={{ color: colors.grey[100], fontWeight: "bold" }}
              >
                {/* The live reading carries its own display unit from the hub. */}
                {sensor?.value != null
                  ? formatMeasurement(sensor.value, sensor.unit)
                  : "No reading"}
              </Typography>
            </Box>
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1,
                mt: "4px",
              }}
            >
              <Typography variant="body1" sx={{ color: colors.grey[100] }}>
                <strong>Sensor Type:</strong>{" "}
                {sensorName.type === "temp"
                  ? "RTD temperature (Atlas EZO)"
                  : "pH (Atlas EZO)"}
              </Typography>
              <Typography variant="body1" sx={{ color: colors.grey[100] }}>
                <strong>Device Serial:</strong> {sensorName.serialNumber}
              </Typography>
            </Box>

            {/* Device diagnostics — read-only, enforced by the node */}
            <Typography
              variant="h6"
              sx={{
                color: colors.grey[300],
                fontWeight: "bold",
                mt: "8px",
                mb: "-8px",
              }}
            >
              Device Settings
            </Typography>
            <Box
              component="hr"
              sx={{ border: 0, borderTop: `1px solid ${colors.grey[700]}`, m: 0 }}
            />
            {diagnostics?.loading && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                }}
              >
                <CircularProgress size={16} color="secondary" />
                <Typography variant="body1" sx={{ color: colors.grey[300] }}>
                  Interrogating device...
                </Typography>
              </Box>
            )}
            {diagnostics?.error && (
              <Typography variant="body1" sx={{ color: colors.grey[300] }}>
                Unavailable — the node did not answer the settings query.
              </Typography>
            )}
            {diagnostics?.data && (
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 0.5,
                }}
              >
                {diagnosticRows.map(([label, value]) => (
                  <Typography
                    key={label}
                    variant="body1"
                    sx={{ color: colors.grey[100] }}
                  >
                    <strong>{label}:</strong> {value ?? "Unknown"}
                  </Typography>
                ))}
              </Box>
            )}
          </Box>
        )}
      </DialogContent>
      {/* Assignment release is always available. Hardware actions remain
          gated by the device's live status. */}
      {!loading && (
        <DialogActions
          sx={{
            backgroundColor: colors.primary[400],
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 1,
          }}
        >
          <UnassignSensorButton sensor={sensorName} onConfirm={onUnassign} />
          {/* Recover only does something on an errored device, so it's disabled
              otherwise — shown (not hidden) so the capability is always visible. */}
          <Button
            onClick={() => onReset(sensorName.name)}
            variant="contained"
            disabled={!isError}
            startIcon={<RecoverIcon />}
            sx={{
              backgroundColor: colors.greenAccent[600],
              "&:hover": {
                backgroundColor: colors.greenAccent[700],
              },
              "&.Mui-disabled": {
                backgroundColor: colors.grey[700],
                color: colors.grey[500],
              },
            }}
          >
            Recover Device
          </Button>
          <Button
            onClick={() => onFlash(sensorName.name)}
            variant="contained"
            disabled={!isOnline}
            startIcon={<LEDIcon />}
            sx={{
              backgroundColor: colors.yellowAccent[600],
              "&:hover": {
                backgroundColor: colors.yellowAccent[800],
              },
              "&.Mui-disabled": {
                backgroundColor: colors.grey[700],
                color: colors.grey[500],
              },
            }}
          >
            Flash LED
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
};

export default SensorStatusFullModal;
