import { Box, Typography } from "@mui/material";
import { useTheme } from "@mui/system";
import { tokens } from "../theme";

// The ONE unreachable-node notice, shared by every surface that shows one
// (dashboard node boxes, sensor configuration cards) so the wording always
// matches. Two distinct messages by design — they imply different first
// debugging steps:
//   address configured  -> "No response from <address>"  (check network/hardware)
//   no address          -> "... no address configured"    (fix it in Settings)
const NodeUnreachable = ({ address, centered = false }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: centered ? "center" : "flex-start",
        justifyContent: centered ? "center" : "flex-start",
        height: centered ? "100%" : undefined,
        gap: 0.5,
      }}
    >
      <Typography
        variant="h5"
        sx={{
          mt: "8px",
          color: colors.redAccent[400],
          fontWeight: "bold",
        }}
      >
        Unreachable
      </Typography>
      <Typography
        variant="h6"
        sx={{ color: colors.grey[300], textAlign: centered ? "center" : "left" }}
      >
        {address
          ? `No response from ${address}`
          : "No response from this node — no address configured"}
      </Typography>
    </Box>
  );
};

export default NodeUnreachable;
