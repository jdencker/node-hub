import { Alert, AlertTitle } from "@mui/material";
import { ScienceOutlined } from "@mui/icons-material";

const DemoModeBanner = () => (
  <Alert
    severity="info"
    icon={<ScienceOutlined />}
    sx={{
      borderRadius: 0,
      py: 0.5,
      "& .MuiAlert-message": {
        display: "flex",
        alignItems: "baseline",
        gap: 1,
        flexWrap: "wrap",
      },
    }}
  >
    <AlertTitle sx={{ mb: 0, fontWeight: "bold" }}>Interactive demo</AlertTitle>
    Simulated fleet data—no hardware commands are sent.
  </Alert>
);

export default DemoModeBanner;
