import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LineChart from "./LineChart";

const { captureLineProps } = vi.hoisted(() => ({
  captureLineProps: vi.fn(),
}));

vi.mock("react-chartjs-2", () => ({
  Line: (props) => {
    captureLineProps(props);
    return <div data-testid="line-chart" />;
  },
}));

vi.mock("chart.js", () => ({
  Chart: { register: vi.fn() },
  Filler: {},
  LineElement: {},
  PointElement: {},
  LinearScale: {},
  Title: {},
  Tooltip: {},
  Legend: {},
  TimeScale: {},
  CategoryScale: {},
}));

vi.mock("chartjs-adapter-date-fns", () => ({}));

describe("LineChart states", () => {
  it("shows a meaningful empty state for the configured horizon", () => {
    render(
      <LineChart
        valueType="temp"
        chartData={[]}
        historyHours={72}
        loading={false}
        error={null}
      />,
    );

    expect(screen.getByText("No Temperature History Yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "No valid temperature values were recorded during the last 72 hours (3 days).",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
  });

  it("uses the Hub API error detail instead of a raw client error", () => {
    render(
      <LineChart
        valueType="ph"
        chartData={[]}
        historyHours={24}
        loading={false}
        error={{ response: { data: { detail: "History storage is unavailable." } } }}
      />,
    );

    expect(screen.getByText("Chart Unavailable")).toBeInTheDocument();
    expect(screen.getByText("History storage is unavailable.")).toBeInTheDocument();
  });

  it("renders average lines with server-aggregated range bands", () => {
    render(
      <LineChart
        valueType="ph"
        chartData={[
          {
            node_name: "A-Node",
            timestamp: "2026-07-22T12:00:00Z",
            ph: { average: 7.1, minimum: 7.0, maximum: 7.2 },
            temperature: { average: 77, minimum: 76, maximum: 78 },
          },
        ]}
        historyHours={24}
        temperatureUnit="F"
        loading={false}
        error={null}
      />,
    );

    expect(screen.getByTestId("line-chart")).toBeInTheDocument();
    const { data } = captureLineProps.mock.lastCall[0];
    expect(data.datasets).toHaveLength(3);
    expect(data.datasets.map((dataset) => dataset.label)).toEqual([
      "A-Node minimum",
      "A-Node range",
      "A-Node",
    ]);
    expect(data.datasets[1].fill).toBe("-1");
    expect(data.datasets[2].data[0]).toMatchObject({
      y: 7.1,
      minimum: 7,
      maximum: 7.2,
    });
  });

  it("rounds tooltip averages and ranges to useful measurement precision", () => {
    render(
      <LineChart
        valueType="temp"
        chartData={[
          {
            node_name: "A-Node",
            timestamp: "2026-07-23T16:39:00Z",
            ph: null,
            temperature: {
              average: 316.193,
              minimum: 316.184,
              maximum: 316.20199999999994,
            },
          },
        ]}
        historyHours={12}
        temperatureUnit="F"
        loading={false}
        error={null}
      />,
    );

    const { data, options } = captureLineProps.mock.lastCall[0];
    const averageSeries = data.datasets.find((dataset) => !dataset.rangeBoundary);
    const point = averageSeries.data[0];

    expect(
      options.plugins.tooltip.callbacks.label({
        dataset: averageSeries,
        parsed: { y: point.y },
        raw: point,
      }),
    ).toBe("A-Node: 316.193 °F (range 316.184–316.202 °F)");
  });

  it("preserves each fleet node's color when another node has no data", () => {
    const point = (nodeName, average) => ({
      node_name: nodeName,
      timestamp: "2026-07-23T16:39:00Z",
      ph: { average, minimum: average - 0.1, maximum: average + 0.1 },
      temperature: null,
    });
    const nodeOrder = ["A-Node", "B-Node", "C-Node"];
    const { rerender } = render(
      <LineChart
        valueType="ph"
        chartData={[point("A-Node", 7), point("B-Node", 7.1)]}
        nodeOrder={nodeOrder}
        historyHours={12}
        loading={false}
        error={null}
      />,
    );

    const initialSeries = captureLineProps.mock.lastCall[0].data.datasets.filter(
      (dataset) => !dataset.rangeBoundary,
    );
    const bNodeColor = initialSeries.find(
      (dataset) => dataset.label === "B-Node",
    ).borderColor;

    rerender(
      <LineChart
        valueType="ph"
        chartData={[point("B-Node", 7.1)]}
        nodeOrder={nodeOrder}
        historyHours={12}
        loading={false}
        error={null}
      />,
    );

    const remainingSeries = captureLineProps.mock.lastCall[0].data.datasets.find(
      (dataset) => !dataset.rangeBoundary,
    );

    expect(initialSeries[0].borderColor).not.toBe(bNodeColor);
    expect(remainingSeries.label).toBe("B-Node");
    expect(remainingSeries.borderColor).toBe(bNodeColor);
  });

  it("keeps buckets index-aligned so a stopped node ends in a gap", () => {
    const bucket = (timestamp, phAverage) => ({
      node_name: "B-Node",
      timestamp,
      ph:
        phAverage === null
          ? null
          : { average: phAverage, minimum: phAverage - 0.1, maximum: phAverage + 0.1 },
      temperature: null,
    });

    render(
      <LineChart
        valueType="ph"
        chartData={[
          bucket("2026-07-22T10:00:00Z", 7.1),
          bucket("2026-07-22T11:00:00Z", null),
          {
            node_name: "A-Node",
            timestamp: "2026-07-22T10:00:00Z",
            ph: { average: 7.0, minimum: 6.9, maximum: 7.1 },
            temperature: null,
          },
          {
            node_name: "A-Node",
            timestamp: "2026-07-22T11:00:00Z",
            ph: { average: 7.05, minimum: 6.95, maximum: 7.15 },
            temperature: null,
          },
        ]}
        historyHours={24}
        loading={false}
        error={null}
      />,
    );

    const { data, options } = captureLineProps.mock.lastCall[0];
    const averageSeries = data.datasets.filter((dataset) => !dataset.rangeBoundary);

    // Every node keeps one point per bucket; the offline bucket is a null gap.
    expect(averageSeries.map((dataset) => dataset.data.length)).toEqual([2, 2]);
    const bNode = averageSeries.find((dataset) => dataset.label === "B-Node");
    expect(bNode.data[1].y).toBeNaN();
    // With parsing:false the time scale needs epoch milliseconds — a Date
    // object fails its finite check and collapses the axis to a single day.
    expect(bNode.data[0].x).toBe(new Date("2026-07-22T10:00:00Z").getTime());

    // Hover reads one row per node at the bucket ("index"), and the tooltip
    // hides range boundaries and gap rows instead of showing empty entries.
    expect(options.interaction).toMatchObject({ mode: "index", intersect: false });
    const { filter } = options.plugins.tooltip;
    expect(filter({ dataset: { rangeBoundary: true }, parsed: { y: 7 } })).toBe(false);
    expect(filter({ dataset: {}, parsed: { y: NaN } })).toBe(false);
    expect(filter({ dataset: {}, parsed: { y: 7 } })).toBe(true);
  });
});
