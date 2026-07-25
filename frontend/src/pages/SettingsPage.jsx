import { useSearchParams } from "react-router-dom";
import { Box, Tab, Tabs, useTheme } from "@mui/material";
import { tokens } from "../theme";
import Header from "../components/Header";
import ControlSettings from "../components/settings/ControlSettings";
import DisplaySettings from "../components/settings/DisplaySettings";
import FleetSettings from "../components/settings/FleetSettings";
import RecordingSettings from "../components/settings/RecordingSettings";

// Settings live under tabs; other pages can deep-link one with ?tab=<key>
// (the dashboard's "Configure node address" button lands on Fleet). Each tab
// is a self-contained component that loads its own data on mount, so
// returning to a tab always shows the hub's current state.
const TAB_KEYS = ["fleet", "recording", "control", "display"];

const SettingsPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab = TAB_KEYS.includes(tabParam) ? tabParam : "fleet";

  return (
    <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
      <Header
        title="Settings"
        subtitle="Fleet, recording, device control, and display settings"
      />
      <Tabs
        variant="scrollable"
        scrollButtons="auto"
        value={tab}
        onChange={(_, value) => setSearchParams({ tab: value }, { replace: true })}
        sx={{
          mb: "20px",
          "& .MuiTab-root": {
            color: colors.grey[300],
            fontWeight: "bold",
            fontSize: "0.95rem",
          },
          "& .Mui-selected": { color: `${colors.greenAccent[300]} !important` },
          "& .MuiTabs-indicator": { backgroundColor: colors.selectionAccent },
        }}
      >
        <Tab label="Fleet" value="fleet" />
        <Tab label="Recording" value="recording" />
        <Tab label="Control" value="control" />
        <Tab label="Display" value="display" />
      </Tabs>
      {tab === "fleet" && <FleetSettings />}
      {tab === "recording" && <RecordingSettings />}
      {tab === "control" && <ControlSettings />}
      {tab === "display" && <DisplaySettings />}
    </Box>
  );
};

export default SettingsPage;
