import { Box, Button, Typography, useTheme } from "@mui/material";
import { SettingsOutlined } from "@mui/icons-material";
import { tokens } from "../theme";

const FirstRunOnboarding = ({ onConfigure }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      component="section"
      sx={{
        width: "100%",
        mb: 2,
        p: 3,
        backgroundColor: colors.primary[400],
        border: `1px solid ${colors.blueAccent[700]}`,
        borderRadius: "8px",
      }}
    >
      <Typography
        component="h2"
        variant="h3"
        sx={{ color: colors.grey[100], fontWeight: "bold", mb: 1 }}
      >
        Welcome to Node Hub
      </Typography>
      <Typography variant="h5" sx={{ color: colors.grey[300], mb: 2 }}>
        Configure a node network address to begin monitoring its sensors.
      </Typography>
      <Button
        variant="contained"
        startIcon={<SettingsOutlined />}
        onClick={onConfigure}
        sx={{
          backgroundColor: colors.blueAccent[700],
          textTransform: "none",
          "&:hover": { backgroundColor: colors.blueAccent[600] },
        }}
      >
        Configure Nodes
      </Button>
    </Box>
  );
};

export default FirstRunOnboarding;
