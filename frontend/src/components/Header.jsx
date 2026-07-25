import { Typography, Box, useTheme } from "@mui/material";
import { tokens } from "../theme";

const Header = ({ title, subtitle }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  return (
    <Box
      sx={{
        mb: "30px",
      }}
    >
      <Typography
        variant="h2"
        color={colors.grey[100]}
        sx={{
          fontWeight: "bold",
          m: "0 0 0px 0",
        }}
      >
        {title}
      </Typography>
      <Typography variant="h5" color={colors.greenAccent[300]}>
        {subtitle}
      </Typography>
    </Box>
  );
};

export default Header;
