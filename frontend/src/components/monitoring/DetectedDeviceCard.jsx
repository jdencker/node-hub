import {
  Box,
  ButtonBase,
  Card,
  CardContent,
  Typography,
  useTheme,
} from "@mui/material";
import {
  DeviceThermostat as TemperatureIcon,
  Opacity as PhIcon,
} from "@mui/icons-material";
import { tokens } from "../../theme";

const DetectedDeviceCard = ({ device, onClick }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const available = device.availableRoles.length > 0;
  const Icon = device.deviceType === "PH" ? PhIcon : TemperatureIcon;
  const typeLabel =
    device.deviceType === "PH"
      ? "Atlas pH Sensor"
      : device.deviceType === "RTD"
        ? "Atlas RTD Sensor"
        : "Unsupported Sensor";
  const assignmentLabel = device.assignment
    ? `Assigned to ${device.assignment.nodeName} / ${device.assignment.role}`
    : "Available for assignment";
  const actionLabel = available
    ? device.assignment
      ? "Move Assignment"
      : "Assign to Role"
    : "No Compatible Role Available";

  return (
    <Card
      sx={{
        width: "250px",
        backgroundColor: colors.primary[400],
        border: `2px solid ${colors.yellowAccent[600]}`,
        borderRadius: "8px",
      }}
    >
      <ButtonBase
        disabled={!available}
        onClick={onClick}
        aria-label={
          available ? `${actionLabel} for Sensor ${device.serialNumber}` : undefined
        }
        sx={{
          width: "100%",
          textAlign: "left",
          borderRadius: "8px",
          "&:hover": {
            backgroundColor: colors.primary[300],
          },
          "&.Mui-disabled": {
            opacity: 0.72,
          },
        }}
      >
        <CardContent sx={{ width: "100%" }}>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Icon
              sx={{
                fontSize: 40,
                color: colors.yellowAccent[500],
                mb: 1,
              }}
            />
            <Typography
              variant="h5"
              sx={{
                color: colors.grey[100],
                textAlign: "center",
              }}
            >
              {typeLabel}
            </Typography>
          </Box>
          <Typography
            variant="body2"
            sx={{ color: colors.grey[200], textAlign: "center" }}
          >
            Serial Number: {device.serialNumber}
          </Typography>
          <Typography
            variant="body2"
            sx={{
              color: colors.yellowAccent[400],
              textAlign: "center",
              mt: 0.5,
            }}
          >
            {assignmentLabel}
          </Typography>
          <Typography
            variant="body2"
            sx={{
              color: available ? colors.yellowAccent[300] : colors.grey[400],
              textAlign: "center",
              fontWeight: "bold",
              mt: 1.5,
            }}
          >
            {actionLabel}
          </Typography>
        </CardContent>
      </ButtonBase>
    </Card>
  );
};

export default DetectedDeviceCard;
