import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAppSettings, getNodeTrendHistory, getNodes } from "../api";
import DashboardPage from "./DashboardPage";

vi.mock("../api", () => ({
  getAppSettings: vi.fn(),
  getNodeTrendHistory: vi.fn(),
  getNodes: vi.fn(),
}));

vi.mock("../components/NodeStatBox", () => ({
  default: ({ thisNodeName, nodeOrder, updateTrigger }) => (
    <div
      data-testid="node-stat-box"
      data-node-name={thisNodeName}
      data-node-order={nodeOrder?.join(",")}
      data-update-trigger={updateTrigger}
    />
  ),
}));

vi.mock("../components/TrendChartPanel", () => ({
  default: ({ valueType, points, nodeOrder, historyHours, bucketMinutes }) => (
    <div
      data-testid={`${valueType}-trend`}
      data-history-hours={historyHours}
      data-point-count={points?.length ?? 0}
      data-bucket-minutes={bucketMinutes}
      data-node-order={nodeOrder?.join(",")}
    />
  ),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );

describe("DashboardPage chart history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getNodes.mockResolvedValue([]);
  });

  it("loads the persisted horizon and shares one trend request across both charts", async () => {
    getNodes.mockResolvedValue([
      { name: "B-Node", configured: true },
      { name: "A-Node", configured: true },
      { name: "C-Node", configured: true },
    ]);
    getAppSettings.mockResolvedValue({ chart_history_hours: 168 });
    getNodeTrendHistory.mockResolvedValue({
      hours: 168,
      bucket_minutes: 34,
      temperature_unit: "F",
      points: [
        {
          node_name: "A-Node",
          timestamp: "2026-07-22T12:00:00Z",
          ph: { average: 7.1, minimum: 7.0, maximum: 7.2 },
          temperature: { average: 77, minimum: 76, maximum: 78 },
        },
      ],
    });

    renderPage();

    await waitFor(() => {
      expect(getNodeTrendHistory).toHaveBeenCalledWith(168);
    });

    expect(getNodeTrendHistory).toHaveBeenCalledOnce();
    expect(screen.getByTestId("temp-trend")).toHaveAttribute(
      "data-history-hours",
      "168",
    );
    expect(screen.getByTestId("ph-trend")).toHaveAttribute("data-history-hours", "168");
    expect(screen.getByTestId("temp-trend")).toHaveAttribute("data-point-count", "1");
    expect(screen.getByTestId("temp-trend")).toHaveAttribute(
      "data-bucket-minutes",
      "34",
    );
    expect(screen.getByTestId("temp-trend")).toHaveAttribute(
      "data-node-order",
      "A-Node,B-Node,C-Node",
    );
    expect(screen.getByTestId("ph-trend")).toHaveAttribute(
      "data-node-order",
      "A-Node,B-Node,C-Node",
    );
  });

  it("labels and refreshes only the live, non-persisted readings", async () => {
    const user = userEvent.setup();
    getNodes.mockResolvedValue([
      { name: "A-Node", network_address: "10.0.0.50:8000", configured: true },
    ]);
    getAppSettings.mockResolvedValue({ chart_history_hours: 72 });
    getNodeTrendHistory.mockResolvedValue({
      hours: 72,
      bucket_minutes: 15,
      temperature_unit: "F",
      points: [],
    });

    renderPage();

    expect(await screen.findByText("Current Node Readings")).toBeInTheDocument();
    expect(
      screen.getByText(/Refreshing does not record a measurement/),
    ).toBeInTheDocument();
    expect(screen.getByText("Recorded History")).toBeInTheDocument();

    const statBox = await screen.findByTestId("node-stat-box");
    expect(statBox).toHaveAttribute("data-update-trigger", "false");

    await user.click(screen.getByRole("button", { name: "Refresh Readings" }));

    expect(statBox).toHaveAttribute("data-update-trigger", "true");
    expect(getNodeTrendHistory).toHaveBeenCalledOnce();
  });

  it("replaces the readings section with onboarding when no node is configured", async () => {
    getNodes.mockResolvedValue([
      { name: "A-Node", network_address: null, configured: false },
      { name: "B-Node", network_address: null, configured: false },
    ]);
    getAppSettings.mockResolvedValue({ chart_history_hours: 72 });
    getNodeTrendHistory.mockResolvedValue({
      hours: 72,
      bucket_minutes: 15,
      temperature_unit: "F",
      points: [],
    });

    renderPage();

    expect(await screen.findByText("Welcome to Node Hub")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Configure Nodes/ })).toBeInTheDocument();
    expect(screen.queryByTestId("node-stat-box")).not.toBeInTheDocument();
    expect(screen.queryByText("Current Node Readings")).not.toBeInTheDocument();
    // Recorded history stays visible — the charts explain their own empty state.
    expect(screen.getByText("Recorded History")).toBeInTheDocument();
  });
});
