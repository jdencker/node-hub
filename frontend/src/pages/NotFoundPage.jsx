import { Box, Button, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import Header from "../components/Header";

const NotFoundPage = () => (
  <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
    <Header
      title="Page Not Found"
      subtitle="The requested Node Hub page does not exist"
    />
    <Typography variant="h1" component="p" sx={{ mb: 2 }}>
      404
    </Typography>
    <Button
      component={RouterLink}
      to="/"
      variant="contained"
      startIcon={<HomeOutlinedIcon />}
    >
      Return to Dashboard
    </Button>
  </Box>
);

export default NotFoundPage;
