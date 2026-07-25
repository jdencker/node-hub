import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MonitoringStatusKey from "./MonitoringStatusKey";

describe("MonitoringStatusKey", () => {
  it("explains node and sensor states separately", () => {
    render(<MonitoringStatusKey />);

    const statusKey = screen.getByRole("region", {
      name: "Monitoring status key",
    });

    expect(within(statusKey).getByText("Nodes")).toBeInTheDocument();
    expect(within(statusKey).getByText("Reachable")).toBeInTheDocument();
    expect(within(statusKey).getByText("Not configured")).toBeInTheDocument();
    expect(within(statusKey).getByText("Sensors")).toBeInTheDocument();
    expect(within(statusKey).getByText("Online")).toBeInTheDocument();
    expect(within(statusKey).getByText("Offline")).toBeInTheDocument();
    expect(within(statusKey).getByText("Unassigned")).toBeInTheDocument();
  });
});
