import { useEffect } from "react";
import { Box, Link, Typography } from "@mui/material";

const ApiDocsRedirect = ({ destination }) => {
  useEffect(() => {
    // This must be a document navigation, not a React Router transition:
    // /api is served by the dev/nginx reverse proxy rather than the SPA.
    window.location.replace(destination);
  }, [destination]);

  return (
    <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
      <Typography variant="h3">Opening API documentation…</Typography>
      <Typography variant="body1">
        If the redirect does not start,{" "}
        <Link href={destination}>open the API documentation</Link>.
      </Typography>
    </Box>
  );
};

export default ApiDocsRedirect;
