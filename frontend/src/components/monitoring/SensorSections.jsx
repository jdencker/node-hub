import { Box, Divider, Typography, useTheme } from "@mui/material";
import {
  DeviceThermostat as TemperatureIcon,
  Opacity as PhIcon,
} from "@mui/icons-material";
import { tokens } from "../../theme";
import SensorStatusCard from "../SensorStatusCard";

// One card per assigned role slot, grouped by device type. Offline assignments
// remain clickable so they can be released; truly unassigned slots are inert.
const SensorSections = ({ nodeData, onSensorClick }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const section = (title, sensors, icon, emptyText) => (
    <>
      <Typography
        variant="h4"
        sx={{
          mt: 3,
          mb: 2,
          color: colors.greenAccent[300],
          fontWeight: "bold",
        }}
      >
        {title}
      </Typography>
      <Divider sx={{ backgroundColor: colors.grey[700], marginBottom: 2 }} />
      <Box
        sx={{
          display: "flex",
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        {sensors?.length > 0 ? (
          sensors.map((sensor) => (
            <SensorStatusCard
              key={sensor.id}
              name={sensor.name}
              serialNumber={sensor.serialNumber}
              status={sensor.status}
              icon={icon}
              onClick={
                sensor.status === "unassigned" ? null : () => onSensorClick(sensor)
              }
            />
          ))
        ) : (
          <Typography variant="body1" color={colors.grey[500]}>
            {emptyText}
          </Typography>
        )}
      </Box>
    </>
  );

  return (
    <>
      {/* nodeData is briefly undefined on a direct deep link (?node=...)
          while the node's first fetch is still being scheduled. */}
      {section(
        "Atlas pH Devices",
        nodeData?.phSensors,
        PhIcon,
        "No pH sensors available for this node.",
      )}
      {section(
        "Atlas Temperature Devices",
        nodeData?.tempSensors,
        TemperatureIcon,
        "No temperature sensors available for this node.",
      )}
    </>
  );
};

export default SensorSections;
