import { Box, Typography, useTheme } from "@mui/material";
import { tokens } from "../theme";
import { formatBucketMinutes, formatHistoryHours } from "../domain/time";
import LineChart from "./LineChart";

const TrendChartPanel = ({
  title,
  valueType,
  points,
  nodeOrder,
  historyHours,
  bucketMinutes,
  temperatureUnit,
  loading,
  error,
  // Parent-grid placement; responsive values let two panels share a row.
  gridColumn = "span 18",
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  return (
    <Box
      sx={{
        gridColumn,
        backgroundColor: colors.primary[400],
        minHeight: "clamp(320px, 38dvh, 520px)",
        display: "flex",
        flexDirection: "column",
        p: { xs: "20px 16px", sm: "24px 30px" },
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "baseline" },
          flexDirection: { xs: "column", sm: "row" },
          gap: 0.5,
          mb: 1,
        }}
      >
        <Typography
          variant="h3"
          color={colors.grey[100]}
          sx={{
            fontWeight: "600",
          }}
        >
          {title}
        </Typography>
        {historyHours && bucketMinutes && (
          <Typography variant="body2" color={colors.grey[300]}>
            Last {formatHistoryHours(historyHours)} ·{" "}
            {formatBucketMinutes(bucketMinutes)}
          </Typography>
        )}
      </Box>
      <Box
        sx={{
          flexGrow: 1,
          minHeight: "280px",
        }}
      >
        <LineChart
          valueType={valueType}
          chartData={points}
          nodeOrder={nodeOrder}
          historyHours={historyHours}
          temperatureUnit={temperatureUnit}
          loading={loading}
          error={error}
        />
      </Box>
    </Box>
  );
};

export default TrendChartPanel;
