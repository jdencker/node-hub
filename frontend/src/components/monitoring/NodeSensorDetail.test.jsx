import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NodeSensorDetail from "./NodeSensorDetail";

const nodeConfig = {
  name: "B-Node",
  ideal_temp: 77,
  ideal_temp_tolerance: 3,
  ideal_ph: 7.1,
  ideal_ph_tolerance: 0.2,
  temperature_unit: "F",
};

const nodeData = {
  nodeIp: "10.0.0.127:8000",
  nodeHostname: "b-node-server",
  phSensors: [],
  tempSensors: [],
  detectedDevices: [],
};

describe("NodeSensorDetail", () => {
  it("adds detected and current-assignment headings only when needed", () => {
    const { rerender } = render(
      <NodeSensorDetail
        nodeData={nodeData}
        nodeConfig={nodeConfig}
        onAutoconfigure={vi.fn()}
        onAssignmentChanged={vi.fn()}
        onSensorClick={vi.fn()}
      />,
    );

    expect(screen.queryByText("Detected Devices")).not.toBeInTheDocument();
    expect(screen.queryByText("Current Assigned Devices")).not.toBeInTheDocument();

    rerender(
      <NodeSensorDetail
        nodeData={{
          ...nodeData,
          detectedDevices: [
            {
              serialNumber: "SN-MOVED",
              deviceType: "RTD",
              status: "online",
              assignment: { nodeName: "A-Node", role: "RTD1" },
              availableRoles: ["RTD1"],
            },
          ],
        }}
        nodeConfig={nodeConfig}
        onAutoconfigure={vi.fn()}
        onAssignmentChanged={vi.fn()}
        onSensorClick={vi.fn()}
      />,
    );

    expect(screen.getByText("Detected Devices")).toBeInTheDocument();
    expect(screen.getByText("Current Assigned Devices")).toBeInTheDocument();
    expect(screen.getByText("Serial Number: SN-MOVED")).toBeInTheDocument();
    expect(screen.getByText("Assigned to A-Node / RTD1")).toBeInTheDocument();
  });
});
