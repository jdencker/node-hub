import { Box, CircularProgress, Typography, useTheme } from "@mui/material";
import { Line } from "react-chartjs-2";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  TimeScale,
  Title,
  Tooltip,
} from "chart.js";
import "chartjs-adapter-date-fns";
import { getApiErrorDetail } from "../api";
import { formatMeasurementUnit } from "../domain/measurements";
import { formatHistoryHours } from "../domain/time";
import { nodeSeriesColor, tokens } from "../theme";

ChartJS.register(
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  TimeScale,
  Title,
  Tooltip,
);

const ChartMessage = ({ title, detail, color }) => (
  <Box
    sx={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      height: "100%",
      textAlign: "center",
      px: 2,
    }}
  >
    <Typography
      variant="h5"
      sx={{
        fontWeight: "bold",
        color,
        mb: 0.75,
      }}
    >
      {title}
    </Typography>
    <Typography
      variant="body1"
      sx={{
        color: "text.secondary",
      }}
    >
      {detail}
    </Typography>
  </Box>
);

const timeUnitForHorizon = (hours) => {
  if (hours <= 48) return "hour";
  if (hours <= 24 * 14) return "day";
  return "week";
};

// With `parsing: false`, chart.js's gap value is NaN: null breaks the
// dataset's own bounds computation and silently hides the whole line.
const gapless = (value) => value ?? NaN;

const formatTooltipValue = (value) => Number(value.toFixed(3)).toString();

const rangeDatasets = (nodeName, points, lineColor) => {
  const rangeColor = lineColor.replace(", 1)", ", 0.12)");

  return [
    {
      label: `${nodeName} minimum`,
      data: points.map((point) => ({ x: point.x, y: gapless(point.minimum) })),
      borderWidth: 0,
      pointRadius: 0,
      fill: false,
      rangeBoundary: true,
    },
    {
      label: `${nodeName} range`,
      data: points.map((point) => ({ x: point.x, y: gapless(point.maximum) })),
      borderWidth: 0,
      pointRadius: 0,
      backgroundColor: rangeColor,
      fill: "-1",
      rangeBoundary: true,
    },
  ];
};

const averageDataset = (nodeName, points, lineColor, pointColor) => ({
  label: nodeName,
  data: points.map((point) => ({
    x: point.x,
    y: gapless(point.average),
    minimum: point.minimum,
    maximum: point.maximum,
  })),
  fill: false,
  borderColor: lineColor,
  backgroundColor: lineColor,
  pointRadius: 0,
  pointHoverRadius: 4,
  pointHitRadius: 8,
  pointBackgroundColor: pointColor,
  pointBorderColor: lineColor,
  borderWidth: 2.5,
  // Straight segments do not invent intermediate peaks between samples.
  tension: 0,
});

const LineChart = ({
  valueType,
  chartData = [],
  nodeOrder = [],
  historyHours,
  temperatureUnit,
  loading,
  error,
}) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
        }}
      >
        <CircularProgress size={42} color="secondary" />
        <Typography
          variant="h6"
          sx={{
            mt: 2,
          }}
        >
          Loading chart history…
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <ChartMessage
        title="Chart Unavailable"
        detail={getApiErrorDetail(error, "Failed to load the trend history.")}
        color={colors.redAccent[400]}
      />
    );
  }

  const summaryKey = valueType === "temp" ? "temperature" : "ph";
  const measurementName = valueType === "temp" ? "temperature" : "pH";
  const measurementTitle = valueType === "temp" ? "Temperature" : "pH";
  const pointsWithValues = chartData.filter((entry) => entry[summaryKey] !== null);

  if (pointsWithValues.length === 0) {
    const horizon = historyHours
      ? ` during the last ${formatHistoryHours(historyHours)}`
      : "";

    return (
      <ChartMessage
        title={`No ${measurementTitle} History Yet`}
        detail={`No valid ${measurementName} values were recorded${horizon}.`}
        color={colors.grey[300]}
      />
    );
  }

  const valueUnitLabel =
    valueType === "temp" ? formatMeasurementUnit(temperatureUnit) : "";
  // Keep every bucket for every node — a null summary becomes a gap — so all
  // datasets stay index-aligned and "index" hover reads one row per node. A
  // node that stopped reporting (e.g. went offline mid-window) simply ends.
  const groupedData = chartData.reduce((byNode, entry) => {
    const summary = entry[summaryKey];
    const nodePoints = byNode[entry.node_name] ?? [];
    nodePoints.push({
      // parsing:false hands values straight to the scales, and the time
      // scale needs epoch milliseconds there — a Date object fails its
      // finite-number check, collapsing the axis to a one-day fallback.
      x: new Date(entry.timestamp).getTime(),
      average: summary?.average ?? null,
      minimum: summary?.minimum ?? null,
      maximum: summary?.maximum ?? null,
    });
    byNode[entry.node_name] = nodePoints;
    return byNode;
  }, {});

  for (const [nodeName, nodePoints] of Object.entries(groupedData)) {
    nodePoints.sort((left, right) => left.x - right.x);
    // A node that never reported this measurement has no line to draw.
    if (nodePoints.every((point) => point.average === null)) {
      delete groupedData[nodeName];
    }
  }

  const datasets = Object.entries(groupedData).flatMap(([nodeName, points]) => {
    const lineColor = nodeSeriesColor(nodeName, nodeOrder);
    return [
      ...rangeDatasets(nodeName, points, lineColor),
      averageDataset(nodeName, points, lineColor, colors.grey[100]),
    ];
  });
  const data = { datasets };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    normalized: true,
    parsing: false,
    interaction: {
      // One tooltip row per node at the hovered bucket. "nearest" would
      // usually select an invisible range-boundary point, whose row the
      // filter below removes — leaving an empty tooltip on most hovers.
      intersect: false,
      mode: "index",
    },
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          color: colors.grey[100],
          filter: (item) => !data.datasets[item.datasetIndex].rangeBoundary,
        },
      },
      tooltip: {
        filter: (context) =>
          !context.dataset.rangeBoundary && Number.isFinite(context.parsed.y),
        callbacks: {
          title: (items) =>
            new Date(items[0].parsed.x).toLocaleString(undefined, {
              dateStyle: "short",
              timeStyle: "medium",
            }),
          label: (context) => {
            const suffix = valueUnitLabel ? ` ${valueUnitLabel}` : "";
            const { minimum, maximum } = context.raw;
            const averageLabel = formatTooltipValue(context.parsed.y);
            const minimumLabel = formatTooltipValue(minimum);
            const maximumLabel = formatTooltipValue(maximum);

            return `${context.dataset.label}: ${averageLabel}${suffix} (range ${minimumLabel}–${maximumLabel}${suffix})`;
          },
        },
      },
    },
    scales: {
      x: {
        type: "time",
        time: { unit: timeUnitForHorizon(historyHours) },
        title: {
          display: true,
          text: "Time",
          color: colors.grey[300],
        },
        ticks: {
          color: colors.grey[300],
          maxTicksLimit: 8,
        },
        grid: { color: `${colors.grey[100]}18` },
      },
      y: {
        title: {
          display: true,
          text: valueType === "temp" ? `Temperature (${valueUnitLabel})` : "pH",
          color: colors.grey[300],
        },
        ticks: {
          color: colors.grey[300],
          maxTicksLimit: 7,
        },
        grid: { color: `${colors.grey[100]}18` },
      },
    },
  };

  return (
    <Box
      sx={{
        height: "100%",
        width: "100%",
      }}
    >
      <Line data={data} options={options} />
    </Box>
  );
};

export default LineChart;
