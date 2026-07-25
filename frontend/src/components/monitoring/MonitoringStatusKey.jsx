import { Box, Divider, Typography, useTheme } from "@mui/material";
import { tokens } from "../../theme";

const StatusGroup = ({ label, items }) => (
  <Box
    sx={{
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 1.5,
    }}
  >
    <Typography
      variant="h6"
      sx={{
        fontWeight: "bold",
      }}
    >
      {label}
    </Typography>

    {items.map((item) => (
      <Box
        key={item.label}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
        }}
      >
        <Box
          component="span"
          aria-hidden="true"
          sx={{
            width: 9,
            height: 9,
            borderRadius: item.shape === "square" ? "2px" : "50%",
            backgroundColor: item.outlined ? "transparent" : item.color,
            border: item.outlined ? `2px solid ${item.color}` : "none",
          }}
        />
        <Typography variant="body2">{item.label}</Typography>
      </Box>
    ))}
  </Box>
);

const MonitoringStatusKey = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const nodeStatuses = [
    { label: "Reachable", color: colors.greenAccent[500] },
    { label: "Unreachable", color: colors.redAccent[500] },
    {
      label: "Not configured",
      color: colors.grey[500],
      outlined: true,
      shape: "square",
    },
  ];
  const sensorStatuses = [
    { label: "Online", color: colors.greenAccent[700] },
    { label: "Error", color: colors.redAccent[700] },
    { label: "Offline", color: colors.grey[600] },
    {
      label: "Unassigned",
      color: colors.grey[500],
      outlined: true,
    },
  ];

  return (
    <Box
      component="section"
      aria-label="Monitoring status key"
      sx={{
        width: "100%",
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 2,
        px: 2,
        py: 1.25,
        color: colors.grey[300],
        backgroundColor: colors.primary[400],
        border: `1px solid ${colors.grey[700]}`,
        borderRadius: "6px",
      }}
    >
      <Typography variant="h6" sx={{ color: colors.grey[100], fontWeight: "bold" }}>
        Status key
      </Typography>
      <StatusGroup label="Nodes" items={nodeStatuses} />
      <Divider flexItem orientation="vertical" sx={{ borderColor: colors.grey[700] }} />
      <StatusGroup label="Sensors" items={sensorStatuses} />
    </Box>
  );
};

export default MonitoringStatusKey;
