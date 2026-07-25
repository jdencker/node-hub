import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getNodes, getNodeSensorOverview } from "../api";
import SensorMonitoringPage from "./SensorMonitoringPage";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../api", () => ({
  getNodes: vi.fn(),
  getNodeSensorOverview: vi.fn(),
  getSensorReading: vi.fn(),
  getSensorDiagnostics: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
  getApiErrorStatus: () => null,
  resetSensor: vi.fn(),
  flashSensorLED: vi.fn(),
  autoconfigureNodeSensors: vi.fn(),
}));

vi.mock("../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

vi.mock("../domain/sensors", () => ({
  transformSensorData: (value) => value,
  buildAutoconfigureSummary: () => ({ message: "Configured", severity: "success" }),
}));

vi.mock("../components/FirstRunOnboarding", () => ({
  default: () => <div>First-run onboarding</div>,
}));

vi.mock("../components/monitoring/MonitoringStatusKey", () => ({
  default: () => <div>Monitoring status key</div>,
}));

vi.mock("../components/monitoring/NodeSelector", () => ({
  default: ({ nodes, unconfiguredNodes, unreachableNodes, onSelectNode }) => (
    <div
      data-testid="node-selector"
      data-unconfigured={[...unconfiguredNodes].join(",")}
      data-unreachable={[...unreachableNodes].join(",")}
    >
      {nodes.map((node) => (
        <button key={node} onClick={() => onSelectNode(node)}>
          Select {node}
        </button>
      ))}
    </div>
  ),
}));

vi.mock("../components/monitoring/FleetOverview", () => ({
  default: ({ unreachableNodes }) => (
    <div
      data-testid="fleet-overview"
      data-unreachable={[...unreachableNodes].join(",")}
    />
  ),
}));

vi.mock("../components/monitoring/NodeSensorDetail", () => ({
  default: ({ nodeData }) => (
    <div data-testid="node-detail">{nodeData?.nodeIp ?? "No node data"}</div>
  ),
}));

vi.mock("../components/monitoring/SensorDetailModalContainer", () => ({
  default: () => null,
}));

const configuredNode = (name, address) => ({
  name,
  network_address: address,
  configured: true,
});

const unconfiguredNode = (name) => ({
  name,
  network_address: null,
  configured: false,
});

const overview = (nodeIp) => ({
  nodeIp,
  nodeHostname: `${nodeIp}-host`,
  phSensors: [],
  tempSensors: [],
});

const LocationProbe = () => {
  const location = useLocation();
  return (
    <output aria-label="Current location">{location.pathname + location.search}</output>
  );
};

const renderPage = (entry = "/monitoring/sensors") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <LocationProbe />
      <Routes>
        <Route path="/monitoring/sensors" element={<SensorMonitoringPage />} />
        <Route path="/settings" element={<div>Network settings</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe("SensorMonitoringPage routing and fleet states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows first-run guidance without polling unconfigured nodes", async () => {
    getNodes.mockResolvedValue([
      unconfiguredNode("A-Node"),
      unconfiguredNode("B-Node"),
      unconfiguredNode("C-Node"),
    ]);

    renderPage();

    expect(await screen.findByText("First-run onboarding")).toBeInTheDocument();
    expect(getNodeSensorOverview).not.toHaveBeenCalled();
    expect(screen.getByTestId("node-selector")).toHaveAttribute(
      "data-unconfigured",
      "A-Node,B-Node,C-Node",
    );
  });

  it("restores a valid URL selection and loads only that node", async () => {
    getNodes.mockResolvedValue([
      configuredNode("A-Node", "10.0.0.50:8000"),
      configuredNode("B-Node", "10.0.0.127:8000"),
    ]);
    getNodeSensorOverview.mockResolvedValue(overview("10.0.0.50:8000"));

    renderPage("/monitoring/sensors?node=A-Node");

    expect(
      await screen.findByRole("heading", { name: "A-Node Sensor Configuration" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(getNodeSensorOverview).toHaveBeenCalledTimes(1));
    expect(getNodeSensorOverview).toHaveBeenCalledWith("A-Node");
    expect(await screen.findByTestId("node-detail")).toHaveTextContent(
      "10.0.0.50:8000",
    );
  });

  it("drops an unknown URL selection back to the fleet overview", async () => {
    getNodes.mockResolvedValue([configuredNode("A-Node", "10.0.0.50:8000")]);
    getNodeSensorOverview.mockResolvedValue(overview("10.0.0.50:8000"));

    renderPage("/monitoring/sensors?node=Unknown-Node");

    await waitFor(() => {
      expect(screen.getByLabelText("Current location")).toHaveTextContent(
        "/monitoring/sensors",
      );
    });
    expect(await screen.findByTestId("fleet-overview")).toBeInTheDocument();
  });

  it("isolates one unreachable node and does not poll an unconfigured node", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    getNodes.mockResolvedValue([
      configuredNode("A-Node", "10.0.0.50:8000"),
      configuredNode("B-Node", "10.0.0.127:8000"),
      unconfiguredNode("C-Node"),
    ]);
    getNodeSensorOverview.mockImplementation((node) =>
      node === "A-Node"
        ? Promise.resolve(overview("10.0.0.50:8000"))
        : Promise.reject(new Error("node offline")),
    );

    renderPage();

    const fleetOverview = await screen.findByTestId("fleet-overview");
    await waitFor(() => {
      expect(fleetOverview).toHaveAttribute("data-unreachable", "B-Node");
    });
    expect(getNodeSensorOverview).toHaveBeenCalledTimes(2);
    expect(getNodeSensorOverview).not.toHaveBeenCalledWith("C-Node");

    consoleError.mockRestore();
  });

  it("routes a selected unconfigured node to Node settings", async () => {
    getNodes.mockResolvedValue([unconfiguredNode("C-Node")]);

    renderPage("/monitoring/sensors?node=C-Node");

    expect(await screen.findByText("Network settings")).toBeInTheDocument();
    // The redirect names the node so the Fleet tab can focus its address field.
    expect(screen.getByLabelText("Current location")).toHaveTextContent(
      "/settings?tab=fleet&node=C-Node",
    );
    expect(getNodeSensorOverview).not.toHaveBeenCalled();
  });

  it("writes a selected node to the URL from the fleet overview", async () => {
    const user = userEvent.setup();
    getNodes.mockResolvedValue([configuredNode("A-Node", "10.0.0.50:8000")]);
    getNodeSensorOverview.mockResolvedValue(overview("10.0.0.50:8000"));

    renderPage();

    await user.click(await screen.findByRole("button", { name: "Select A-Node" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Current location")).toHaveTextContent(
        "/monitoring/sensors?node=A-Node",
      );
    });
  });
});
