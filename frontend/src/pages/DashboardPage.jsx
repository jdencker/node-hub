import { Box, Button, Typography, useTheme } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { tokens } from "../theme";
import CachedOutlinedIcon from "@mui/icons-material/CachedOutlined";
import FirstRunOnboarding from "../components/FirstRunOnboarding";
import Header from "../components/Header";
import NodeStatBox from "../components/NodeStatBox";
import TrendChartPanel from "../components/TrendChartPanel";
import { getAppSettings, getNodeTrendHistory, getNodes } from "../api";
import { useApiData } from "../hooks/useApiData";
import { useNotification } from "../hooks/useNotification";

const DashboardPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const notify = useNotification();
  const navigate = useNavigate();
  const [updateTrigger, setUpdateTrigger] = useState(false);
  // The fleet comes from the hub's config — nothing hardcoded here. Full
  // objects, so unreachable boxes can show the configured address.
  const fetchFleet = useCallback(
    () =>
      getNodes().then((nodes) =>
        [...nodes].sort((a, b) => a.name.localeCompare(b.name)),
      ),
    [],
  );
  const { data: fleet, error: fleetError } = useApiData(fetchFleet);

  // Both charts show fields from the same node-report rows. Load the global
  // horizon first, then make one shared history request for the dashboard.
  const fetchChartHistory = useCallback(async () => {
    const appSettings = await getAppSettings();
    return getNodeTrendHistory(appSettings.chart_history_hours);
  }, []);
  const {
    data: chartHistory,
    loading: chartsLoading,
    error: chartsError,
  } = useApiData(fetchChartHistory);

  useEffect(() => {
    if (fleetError) {
      console.error("Error loading fleet:", fleetError);
      notify("Failed to load the fleet.", "error");
    }
  }, [fleetError, notify]);

  const handleUpdate = () => {
    setUpdateTrigger((prev) => !prev);
  };

  // A fleet with no configured node has nothing to read or chart — surface
  // the same onboarding card the monitoring page shows instead of a wall of
  // "no address configured" boxes.
  const isFirstRun =
    (fleet ?? []).length > 0 && fleet.every((node) => !node.configured);
  const nodeOrder = (fleet ?? []).map((node) => node.name);

  return (
    <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
      {/* Page identity stays separate from the two data grains below. */}
      <Header
        title="Hub Overview Dashboard"
        subtitle="Live node readings and recorded trend history"
      />

      {isFirstRun ? (
        <FirstRunOnboarding onConfigure={() => navigate("/settings?tab=fleet")} />
      ) : (
        <>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "center" },
              flexDirection: { xs: "column", sm: "row" },
              gap: 2,
              mb: 1.5,
            }}
          >
            <Box>
              <Typography
                variant="h3"
                color={colors.grey[100]}
                sx={{ fontWeight: "600" }}
              >
                Current Node Readings
              </Typography>
              <Typography variant="body1" color={colors.grey[300]}>
                Live values fetched directly from each node. Refreshing does not record
                a measurement.
              </Typography>
            </Box>
            <Button
              startIcon={<CachedOutlinedIcon />}
              sx={{
                backgroundColor: colors.blueAccent[700],
                color: colors.grey[100],
                fontSize: "14px",
                fontWeight: "bold",
                padding: "10px 14px",
                whiteSpace: "nowrap",
              }}
              onClick={handleUpdate}
            >
              Refresh Readings
            </Button>
          </Box>

          {/* Live, non-persisted node snapshots. */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(18, 1fr)",
              gridAutoRows: "minmax(140px, auto)",
              gap: "10px",
              mb: 3,
            }}
          >
            {(fleet ?? []).map((node) => (
              <Box
                key={node.name}
                sx={{
                  backgroundColor: colors.primary[400],
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gridColumn: { xs: "span 18", sm: "span 9", md: "span 6" },
                }}
              >
                <NodeStatBox
                  thisNodeName={node.name}
                  nodeOrder={nodeOrder}
                  address={node.network_address}
                  targets={{
                    ph: {
                      ideal: node.ideal_ph,
                      tolerance: node.ideal_ph_tolerance,
                    },
                    temperature: {
                      ideal: node.ideal_temp,
                      tolerance: node.ideal_temp_tolerance,
                    },
                  }}
                  updateTrigger={updateTrigger}
                />
              </Box>
            ))}
          </Box>
        </>
      )}

      <Box sx={{ mb: 1.5 }}>
        <Typography variant="h3" color={colors.grey[100]} sx={{ fontWeight: "600" }}>
          Recorded History
        </Typography>
        <Typography variant="body1" color={colors.grey[300]}>
          Database-backed measurements collected by the Hub recording schedule.
        </Typography>
      </Box>

      {/* Persisted, server-aggregated trend history. Side by side on wide
          screens so both charts fit the viewport; stacked (scroll) only when
          the width can't carry two readable charts. */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(18, 1fr)",
          gap: "10px",
        }}
      >
        <TrendChartPanel
          title="Node Temperatures"
          valueType="temp"
          gridColumn={{ xs: "span 18", lg: "span 9" }}
          points={chartHistory?.points}
          nodeOrder={nodeOrder}
          historyHours={chartHistory?.hours}
          bucketMinutes={chartHistory?.bucket_minutes}
          temperatureUnit={chartHistory?.temperature_unit}
          loading={chartsLoading}
          error={chartsError}
        />

        <TrendChartPanel
          title="Node pH"
          valueType="ph"
          gridColumn={{ xs: "span 18", lg: "span 9" }}
          points={chartHistory?.points}
          nodeOrder={nodeOrder}
          historyHours={chartHistory?.hours}
          bucketMinutes={chartHistory?.bucket_minutes}
          temperatureUnit={chartHistory?.temperature_unit}
          loading={chartsLoading}
          error={chartsError}
        />
      </Box>
    </Box>
  );
};
export default DashboardPage;
