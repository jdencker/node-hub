import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  flashSensorLED,
  getSensorDiagnostics,
  getSensorReading,
  resetSensor,
  unassignNodeSensor,
} from "../../api";
import SensorDetailModalContainer from "./SensorDetailModalContainer";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../../api", () => ({
  flashSensorLED: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
  getApiErrorStatus: (error) => error.status,
  getSensorDiagnostics: vi.fn(),
  getSensorReading: vi.fn(),
  resetSensor: vi.fn(),
  unassignNodeSensor: vi.fn(),
}));

vi.mock("../../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

vi.mock("./SensorStatusFullModal", () => ({
  default: ({
    diagnostics,
    loading,
    onFlash,
    onReset,
    onUnassign,
    sensor,
    sensorName,
  }) => (
    <div>
      <output aria-label="Loading">{String(loading)}</output>
      <output aria-label="Reading">{sensor?.value ?? "none"}</output>
      <output aria-label="Diagnostics">
        {diagnostics.data?.unit ?? (diagnostics.error ? "error" : "loading")}
      </output>
      <button onClick={() => onReset(sensorName.name)}>Recover</button>
      <button onClick={() => onFlash(sensorName.name)}>Flash</button>
      <button onClick={onUnassign}>Unassign</button>
    </div>
  ),
}));

const sensor = {
  name: "RTD1",
  serialNumber: "SN-RTD",
  status: "online",
  type: "temp",
};

describe("SensorDetailModalContainer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSensorReading.mockResolvedValue({
      value: 72.5,
      unit: "F",
      status: "ONLINE",
    });
    getSensorDiagnostics.mockResolvedValue({ unit: "F" });
  });

  it("loads the live reading and diagnostics for the selected sensor", async () => {
    render(
      <SensorDetailModalContainer
        nodeName="A-Node"
        sensor={sensor}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText("Reading")).toHaveTextContent("72.5");
    expect(await screen.findByLabelText("Diagnostics")).toHaveTextContent("F");
    expect(screen.getByLabelText("Loading")).toHaveTextContent("false");
    expect(getSensorReading).toHaveBeenCalledWith("A-Node", "RTD1");
    expect(getSensorDiagnostics).toHaveBeenCalledWith("A-Node", "RTD1");
  });

  it("refreshes the reading and diagnostics after successful recovery", async () => {
    const user = userEvent.setup();
    resetSensor.mockResolvedValue({
      status: "ONLINE",
      value: 73.1,
      unit: "F",
    });

    render(
      <SensorDetailModalContainer
        nodeName="A-Node"
        sensor={sensor}
        onClose={vi.fn()}
      />,
    );
    await screen.findByText("72.5");

    await user.click(screen.getByRole("button", { name: "Recover" }));

    await waitFor(() => expect(getSensorReading).toHaveBeenCalledTimes(2));
    expect(getSensorDiagnostics).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledWith(
      "Sensor RTD1 recovered — reading 73.1 °F.",
      "success",
    );
  });

  it("presents an active flash as a warning instead of an unknown error", async () => {
    const user = userEvent.setup();
    flashSensorLED.mockRejectedValue({ status: 409 });

    render(
      <SensorDetailModalContainer
        nodeName="A-Node"
        sensor={sensor}
        onClose={vi.fn()}
      />,
    );
    await screen.findByText("72.5");

    await user.click(screen.getByRole("button", { name: "Flash" }));

    expect(notify).toHaveBeenCalledWith(
      "RTD1 is already flashing — wait for it to finish.",
      "warning",
    );
  });

  it("does not query unavailable hardware and can release its assignment", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onAssignmentChanged = vi.fn();
    unassignNodeSensor.mockResolvedValue({});

    render(
      <SensorDetailModalContainer
        nodeName="A-Node"
        sensor={{ ...sensor, status: "offline" }}
        onClose={onClose}
        onAssignmentChanged={onAssignmentChanged}
      />,
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Loading")).toHaveTextContent("false"),
    );
    expect(getSensorReading).not.toHaveBeenCalled();
    expect(getSensorDiagnostics).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Unassign" }));

    expect(unassignNodeSensor).toHaveBeenCalledWith("A-Node", "RTD1");
    expect(onAssignmentChanged).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      "Unassigned SN-RTD from A-Node / RTD1.",
      "success",
    );
  });
});
