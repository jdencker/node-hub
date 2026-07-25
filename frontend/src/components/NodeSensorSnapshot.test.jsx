import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NodeSensorSnapshot from "./NodeSensorSnapshot";

describe("NodeSensorSnapshot", () => {
  it("distinguishes an unassigned role from an assigned offline sensor", () => {
    render(
      <NodeSensorSnapshot
        title="Atlas RTD Devices"
        sensors={[
          {
            id: 1,
            name: "RTD1",
            serialNumber: null,
            status: "unassigned",
          },
          {
            id: 2,
            name: "RTD2",
            serialNumber: "SN-RTD-2",
            status: "offline",
          },
        ]}
      />,
    );

    expect(screen.getByText("Unassigned")).toBeInTheDocument();
    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("SN-RTD-2")).toBeInTheDocument();
  });
});
