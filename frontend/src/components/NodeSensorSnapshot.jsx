import { tokens } from "../theme";
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  useTheme,
} from "@mui/material";

const NodeSensorSnapshot = ({ title, sensors }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const getStatusColor = (status) => {
    switch (status) {
      case "online":
        return colors.greenAccent[700];
      case "error":
        return colors.redAccent[700];
      case "offline":
        return colors.grey[700];
      case "unassigned":
        return colors.grey[500];
      default:
        return "black";
    }
  };

  return (
    <Box
      sx={{
        width: "100%",
        mb: 4,
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        flexShrink: 1,
      }}
    >
      {/* Title Section */}
      <Typography
        variant="h5"
        gutterBottom
        sx={{
          color: colors.grey[100],
          fontWeight: "bold",
          textAlign: "center",
          flex: 1,
        }}
      >
        {title}
      </Typography>
      {/* Table Section */}
      <Box>
        <Table
          sx={{
            width: "100%",
            backgroundColor: "background.paper",
            borderCollapse: "collapse",
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell align="center" sx={{ fontWeight: "bold" }}>
                Status
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: "bold" }}>
                Name
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: "bold" }}>
                Serial
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sensors.map((sensor) => (
              <TableRow key={sensor.id} sx={{ borderBottom: "1px solid grey" }}>
                <TableCell align="center">
                  <Box
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.75,
                    }}
                  >
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: "12px",
                        height: "12px",
                        borderRadius: "50%",
                        backgroundColor:
                          sensor.status === "unassigned"
                            ? "transparent"
                            : getStatusColor(sensor.status),
                        border:
                          sensor.status === "unassigned"
                            ? `2px solid ${getStatusColor(sensor.status)}`
                            : "none",
                      }}
                    />
                    <Typography
                      component="span"
                      variant="body2"
                      sx={{ color: getStatusColor(sensor.status) }}
                    >
                      {sensor.status === "unassigned"
                        ? "Unassigned"
                        : sensor.status.charAt(0).toUpperCase() +
                          sensor.status.slice(1)}
                    </Typography>
                  </Box>
                </TableCell>

                {/* Device Name */}
                <TableCell align="center" sx={{ fontWeight: "bold" }}>
                  {sensor.name}
                </TableCell>

                {/* Serial Number */}
                <TableCell align="center" sx={{ color: "grey.500" }}>
                  {sensor.serialNumber ?? "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
};

export default NodeSensorSnapshot;
