import { Card, CardContent, Typography, Box, useTheme, Tooltip } from "@mui/material";
import { tokens } from "../theme";

const disabledStyle = {
  cursor: "not-allowed",
};

const SensorStatusCard = ({ name, serialNumber, status, icon: Icon, onClick }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const statusColors = {
    online: colors.greenAccent[500],
    error: colors.redAccent[500],
    offline: colors.grey[500],
    unassigned: colors.grey[500],
  };

  const borderColor = statusColors[status] || colors.grey[500];
  const iconColor = borderColor;

  // Offline means an assigned device is absent, so its assignment details
  // remain actionable even though hardware controls are unavailable.
  // Unassigned means the Hub role has no serial at all and remains inert.
  const isUnassigned = status === "unassigned";
  const isOffline = status === "offline";
  const isInteractive = !isUnassigned && Boolean(onClick);
  const backgroundColor = isOffline ? colors.grey[800] : colors.primary[400];
  const tooltip = isUnassigned
    ? "No sensor is assigned to this role"
    : isOffline
      ? "Open assignment details for this offline sensor"
      : "";

  return (
    <Tooltip
      title={tooltip}
      slotProps={{
        tooltip: {
          sx: {
            fontSize: "0.85rem",
            backgroundColor: colors.grey[700],
            color: colors.grey[100],
          },
        },
      }}
    >
      <Card
        role={isInteractive ? "button" : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        aria-label={isInteractive ? `Open ${name} sensor details` : undefined}
        onKeyDown={(event) => {
          if (isInteractive && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            onClick();
          }
        }}
        sx={{
          ...(!isInteractive ? disabledStyle : {}),
          opacity: isUnassigned ? 0.5 : 1,
          cursor: isInteractive ? "pointer" : "default",
          backgroundColor,
          border: `1px solid ${borderColor}`,
          borderStyle: isUnassigned ? "dashed" : "solid",
          marginBottom: 2,
          borderRadius: "8px",
          width: "250px",
          "&:hover": {
            backgroundColor: isInteractive ? colors.primary[300] : backgroundColor,
          },
        }}
        onClick={isInteractive ? onClick : null}
      >
        <CardContent>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              marginBottom: 2,
            }}
          >
            <Icon sx={{ fontSize: 40, color: iconColor, marginBottom: 1 }} />
            <Typography
              variant="h5"
              component="div"
              color={colors.primary[100]}
              sx={{
                textAlign: "center",
              }}
            >
              {name}
            </Typography>
          </Box>
          <Typography
            variant="body2"
            color={colors.primary[100]}
            sx={{
              textAlign: "center",
            }}
          >
            Serial Number: {serialNumber ?? "Not assigned"}
          </Typography>
          <Typography
            variant="body2"
            color={borderColor}
            sx={{
              textAlign: "center",
            }}
          >
            Status: {status.charAt(0).toUpperCase() + status.slice(1)}
          </Typography>
        </CardContent>
      </Card>
    </Tooltip>
  );
};

export default SensorStatusCard;
