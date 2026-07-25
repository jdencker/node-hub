import { useState } from "react";
import { Box, Divider, Typography, useTheme } from "@mui/material";
import { tokens } from "../../theme";
import AssignDetectedDeviceDialog from "./AssignDetectedDeviceDialog";
import DetectedDeviceCard from "./DetectedDeviceCard";

const DetectedDevicesSection = ({ nodeName, devices, onAssignmentChanged }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const [selectedDevice, setSelectedDevice] = useState(null);

  if (devices.length === 0) {
    return null;
  }

  return (
    <>
      <Typography
        variant="h3"
        sx={{
          mt: 3,
          mb: 0.5,
          color: colors.yellowAccent[400],
          fontWeight: "bold",
        }}
      >
        Detected Devices
      </Typography>
      <Typography variant="body1" sx={{ color: colors.grey[300], mb: 2 }}>
        Connected sensors that are not assigned to a role on this node.
      </Typography>
      <Divider sx={{ backgroundColor: colors.grey[700], mb: 2 }} />
      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
        {devices.map((device) => (
          <DetectedDeviceCard
            key={device.serialNumber}
            device={device}
            onClick={() => setSelectedDevice(device)}
          />
        ))}
      </Box>
      <AssignDetectedDeviceDialog
        nodeName={nodeName}
        device={selectedDevice}
        onClose={() => setSelectedDevice(null)}
        onAssigned={onAssignmentChanged}
      />
    </>
  );
};

export default DetectedDevicesSection;
