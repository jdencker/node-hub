import { Box, useTheme } from "@mui/material";
import { tokens } from "../../theme";
import NodeNotConfigured from "../NodeNotConfigured";
import NodeSensorSnapshot from "../NodeSensorSnapshot";
import NodeUnreachable from "../NodeUnreachable";

// The fleet-wide snapshot: one bordered panel per node with its pH/RTD
// slot tables.
const FleetOverview = ({
  nodes,
  sensorData,
  unconfiguredNodes,
  unreachableNodes,
  nodeAddresses,
  onConfigureNode,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      sx={{
        width: "100%",
        mb: 3,
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
        gap: 2,
      }}
    >
      {nodes.map((node) => (
        <Box
          key={node}
          sx={{
            display: "flex",
            flexDirection: "column",

            border: `2px solid ${
              unconfiguredNodes.has(node)
                ? colors.grey[600]
                : unreachableNodes.has(node)
                  ? colors.redAccent[700]
                  : colors.selectionAccent
            }`,
            borderStyle: unconfiguredNodes.has(node) ? "dashed" : "solid",

            padding: "20px",
            borderRadius: "8px",
            minWidth: 0,
          }}
        >
          {unconfiguredNodes.has(node) ? (
            <NodeNotConfigured centered onConfigure={() => onConfigureNode(node)} />
          ) : unreachableNodes.has(node) ? (
            // No hollow tables for a dead node — the shared notice
            // (identical wording everywhere), address as breadcrumb.
            <NodeUnreachable address={nodeAddresses[node]} centered />
          ) : (
            <>
              <NodeSensorSnapshot
                title="Atlas pH Devices"
                sensors={sensorData[node]?.phSensors || []}
              />
              <NodeSensorSnapshot
                title="Atlas RTD Devices"
                sensors={sensorData[node]?.tempSensors || []}
              />
            </>
          )}
        </Box>
      ))}
    </Box>
  );
};

export default FleetOverview;
