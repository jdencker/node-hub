import { Box, Button, Typography, useTheme } from "@mui/material";
import { SettingsOutlined } from "@mui/icons-material";
import { tokens } from "../theme";

const NodeNotConfigured = ({ centered = false, onConfigure }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: centered ? "center" : "flex-start",
        justifyContent: "center",
        height: "100%",
        gap: 1,
      }}
    >
      <Typography
        variant="h5"
        sx={{
          color: colors.grey[300],
          fontWeight: "bold",
        }}
      >
        Not configured
      </Typography>
      <Typography
        variant="h6"
        sx={{
          color: colors.grey[400],
          textAlign: centered ? "center" : "left",
        }}
      >
        Assign a network address before polling this node.
      </Typography>
      <Button
        variant="outlined"
        size="small"
        startIcon={<SettingsOutlined />}
        onClick={onConfigure}
        sx={{
          color: colors.blueAccent[400],
          borderColor: colors.blueAccent[400],
          textTransform: "none",
          "&:hover": {
            color: colors.blueAccent[300],
            borderColor: colors.blueAccent[300],
          },
        }}
      >
        Configure Address
      </Button>
    </Box>
  );
};

export default NodeNotConfigured;
