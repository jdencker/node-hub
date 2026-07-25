import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Typography, CircularProgress, useTheme } from "@mui/material";
import { tokens } from "../theme";
import FleetOverview from "../components/monitoring/FleetOverview";
import FirstRunOnboarding from "../components/FirstRunOnboarding";
import Header from "../components/Header";
import MonitoringStatusKey from "../components/monitoring/MonitoringStatusKey";
import NodeSelector from "../components/monitoring/NodeSelector";
import NodeSensorDetail from "../components/monitoring/NodeSensorDetail";
import SensorDetailModalContainer from "../components/monitoring/SensorDetailModalContainer";
import { getApiErrorDetail, autoconfigureNodeSensors } from "../api";
import { useNotification } from "../hooks/useNotification";
import { useFleetSensors } from "../hooks/useFleetSensors";
import { ArrowBackOutlined } from "@mui/icons-material";
import { Link as MuiLink } from "@mui/material";
import { buildAutoconfigureSummary } from "../domain/sensors";

const SensorMonitoringPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  // The selected node lives in the URL (?node=A-Node)
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedNode = searchParams.get("node");
  const [selectedSensor, setSelectedSensor] = useState(null);
  const notify = useNotification();
  const {
    fleet,
    nodes,
    nodeAddresses,
    sensorData,
    unreachableNodes,
    unconfiguredNodes,
    isFirstRun,
    loading: pageLoading,
    error: pageError,
    loadNodeData,
    loadFleetData,
  } = useFleetSensors();

  // The selected node's hub-side config (address, ideal targets) — the
  // sensor overview above only carries what the node itself reports.
  const selectedNodeConfig = useMemo(
    () => fleet.find((node) => node.name === selectedNode) ?? null,
    [fleet, selectedNode],
  );

  const handleTabClick = (node) => {
    setSearchParams({ node });
  };

  // Land on the Fleet tab with that node's address field focused (the
  // first-run card passes no node — plain tab landing).
  const handleConfigureNode = (nodeName) => {
    navigate(
      nodeName
        ? `/settings?tab=fleet&node=${encodeURIComponent(nodeName)}`
        : "/settings?tab=fleet",
    );
  };

  // React to the URL's selection once the fleet is known: load a valid
  // node's data, or drop an unknown ?node= back to the overview.
  useEffect(() => {
    if (nodes.length === 0) return;
    if (!selectedNode) {
      loadFleetData();
      return;
    }
    if (!nodes.includes(selectedNode)) {
      setSearchParams({}, { replace: true });
      return;
    }
    if (unconfiguredNodes.has(selectedNode)) {
      navigate(`/settings?tab=fleet&node=${encodeURIComponent(selectedNode)}`, {
        replace: true,
      });
      return;
    }
    loadNodeData(selectedNode);
  }, [
    selectedNode,
    nodes,
    unconfiguredNodes,
    loadFleetData,
    loadNodeData,
    navigate,
    setSearchParams,
  ]);

  const handleBackClick = () => {
    setSearchParams({});
  };

  const handleAutoconfigure = async () => {
    try {
      // Hub-side autoconfigure: every unmapped device on the node's bus gets
      // assigned to a free role slot of matching type (PH -> PH, RTD -> RTD1-3).
      const response = await autoconfigureNodeSensors(selectedNode);
      const { message, severity } = buildAutoconfigureSummary(selectedNode, response);
      notify(message, severity);
    } catch (error) {
      notify(
        getApiErrorDetail(
          error,
          `Autoconfigure failed — ${selectedNode} did not respond.`,
        ),
        "error",
      );
    } finally {
      // Refresh the slot cards with any newly created assignments.
      await loadNodeData(selectedNode);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        m: { xs: "12px", sm: "20px" },
      }}
    >
      {/* Page identity — the shared Header keeps title size and placement
          consistent with every other page. */}
      {selectedNode === null ? (
        <Header
          title="Sensor Configuration"
          subtitle="Role assignments and live device status across the fleet"
        />
      ) : (
        <Box>
          {/* Breadcrumb up to the fleet overview */}
          <MuiLink
            component="button"
            onClick={handleBackClick}
            underline="none"
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              color: colors.greenAccent[400],
              fontSize: "1rem",
              mb: "6px",
              "&:hover": { color: colors.selectionAccent },
            }}
          >
            <ArrowBackOutlined sx={{ fontSize: 18 }} /> Overview
          </MuiLink>
          <Header
            title={`${selectedNode} Sensor Configuration`}
            subtitle="Live slot status, diagnostics, and device controls"
          />
        </Box>
      )}
      {selectedNode === null && !pageLoading && !pageError && isFirstRun && (
        <FirstRunOnboarding onConfigure={handleConfigureNode} />
      )}
      {/* Node selector cards — overview only */}
      {selectedNode === null && !pageLoading && !pageError && (
        <NodeSelector
          nodes={nodes}
          unconfiguredNodes={unconfiguredNodes}
          unreachableNodes={unreachableNodes}
          sensorData={sensorData}
          onSelectNode={handleTabClick}
          onConfigureNode={handleConfigureNode}
        />
      )}
      {/* Content Area */}
      {pageLoading ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "100%",
          }}
        >
          <CircularProgress
            sx={{ color: colors.yellowAccent[500] }}
            aria-label="Loading sensor configuration"
          />
        </Box>
      ) : pageError ? (
        <Typography variant="h6" role="alert" sx={{ color: colors.redAccent[400] }}>
          {pageError}
        </Typography>
      ) : selectedNode === null && !isFirstRun ? (
        <FleetOverview
          nodes={nodes}
          sensorData={sensorData}
          unconfiguredNodes={unconfiguredNodes}
          unreachableNodes={unreachableNodes}
          nodeAddresses={nodeAddresses}
          onConfigureNode={handleConfigureNode}
        />
      ) : selectedNode !== null ? (
        <NodeSensorDetail
          nodeData={sensorData[selectedNode]}
          nodeConfig={selectedNodeConfig}
          onAutoconfigure={handleAutoconfigure}
          onAssignmentChanged={() => loadNodeData(selectedNode)}
          onSensorClick={setSelectedSensor}
        />
      ) : null}
      {selectedNode === null && !pageLoading && !pageError && <MonitoringStatusKey />}
      {/* Modal */}
      {selectedSensor && (
        <SensorDetailModalContainer
          nodeName={selectedNode}
          sensor={selectedSensor}
          onClose={() => setSelectedSensor(null)}
          onAssignmentChanged={() => loadNodeData(selectedNode)}
        />
      )}
    </Box>
  );
};

export default SensorMonitoringPage;
