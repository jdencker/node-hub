import { Box, Typography, useTheme } from "@mui/material";
import { tokens } from "../../theme";

// The shared bordered shell every settings control lives in: a title, an
// explanation of what the setting does, and the control row(s) beneath.
const SettingsCard = ({ title, description, maxWidth = "480px", children }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        border: `2px solid ${colors.selectionAccent}`,
        borderRadius: "8px",
        padding: "20px",
        maxWidth,
        width: "100%",
      }}
    >
      <Typography variant="h4" sx={{ fontWeight: "bold", color: colors.grey[100] }}>
        {title}
      </Typography>
      {description && (
        <Typography variant="body1" sx={{ color: colors.grey[300] }}>
          {description}
        </Typography>
      )}
      {children}
    </Box>
  );
};

export default SettingsCard;
