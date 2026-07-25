import { Box, Button, Typography, useTheme } from "@mui/material";
import { ArrowForwardOutlined, WarningAmberOutlined } from "@mui/icons-material";
import { tokens } from "../../theme";

// One card per node: unconfigured nodes lead to Settings, reachable nodes lead
// to detail, and configured-but-unreachable nodes render red and unclickable.
const NodeSelector = ({
  nodes,
  unconfiguredNodes,
  unreachableNodes,
  sensorData = {},
  onSelectNode,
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
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
        gap: 2,
      }}
    >
      {nodes.map((node) => {
        const unconfigured = unconfiguredNodes.has(node);
        const unreachable = !unconfigured && unreachableNodes.has(node);
        const attentionCount = sensorData[node]?.assignmentAttentionCount ?? 0;
        const needsAssignment = !unconfigured && !unreachable && attentionCount > 0;
        const accent = unconfigured
          ? colors.grey[500]
          : unreachable
            ? colors.redAccent[500]
            : colors.greenAccent[500];

        return (
          <Button
            key={node}
            onClick={() => (unconfigured ? onConfigureNode(node) : onSelectNode(node))}
            disabled={unreachable}
            variant="outlined"
            sx={{
              minWidth: 0,
              border: `2px solid ${accent}`,
              color: colors.grey[100],
              borderRadius: "8px",
              textTransform: "none",
              padding: "14px",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              "&.Mui-disabled": {
                border: `2px solid ${colors.redAccent[700]}`,
                color: colors.grey[300],
                opacity: 0.8,
              },
              "&:hover": {
                backgroundColor: colors.grey[700],
                borderColor: colors.selectionAccent,
                "& .configure-hint": { color: colors.selectionAccent },
              },
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.2,
              }}
            >
              {/* An outlined square means "configuration is missing"; filled
                  circles represent runtime reachability states. */}
              <Box
                component="span"
                sx={{
                  width: 12,
                  height: 12,
                  borderRadius: unconfigured ? "3px" : "50%",
                  backgroundColor: unconfigured ? "transparent" : accent,
                  border: unconfigured ? `2px solid ${accent}` : "none",
                  display: "inline-block",
                }}
              />
              <Typography
                variant="h3"
                sx={{
                  fontWeight: "bold",
                }}
              >
                {node}
              </Typography>
            </Box>
            <Typography
              className="configure-hint"
              variant="h6"
              sx={{
                color: unconfigured
                  ? colors.grey[300]
                  : unreachable
                    ? colors.redAccent[400]
                    : needsAssignment
                      ? colors.yellowAccent[400]
                      : colors.greenAccent[500],
              }}
            >
              {unconfigured ? (
                "Configure address"
              ) : unreachable ? (
                "Unreachable"
              ) : needsAssignment ? (
                <>
                  <WarningAmberOutlined
                    sx={{ fontSize: 14, verticalAlign: "middle", mr: 0.5 }}
                  />
                  {attentionCount} detected{" "}
                  {attentionCount === 1 ? "device needs" : "devices need"} assignment{" "}
                  <ArrowForwardOutlined
                    sx={{ fontSize: 14, verticalAlign: "middle" }}
                  />
                </>
              ) : (
                <>
                  View configuration{" "}
                  <ArrowForwardOutlined
                    sx={{ fontSize: 14, verticalAlign: "middle" }}
                  />
                </>
              )}
            </Typography>
          </Button>
        );
      })}
    </Box>
  );
};

export default NodeSelector;
