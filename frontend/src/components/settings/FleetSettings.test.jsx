import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getNodes, updateAppSettings } from "../../api";
import FleetSettings from "./FleetSettings";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../../api", () => ({
  autoconfigureNodeSensors: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
  getAppSettings: vi.fn(),
  getNodes: vi.fn(),
  updateAppSettings: vi.fn(),
  updateNodeConfig: vi.fn(),
}));

vi.mock("../../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

const node = (unit, idealTemp, name = "A-Node") => ({
  name,
  network_address: "10.0.0.50:8000",
  ideal_temp: idealTemp,
  ideal_temp_tolerance: null,
  ideal_ph: 7.1,
  ideal_ph_tolerance: null,
  temperature_unit: unit,
  configured: true,
});

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <FleetSettings />
    </MemoryRouter>,
  );

describe("FleetSettings temperature unit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refetches the fleet after a unit change so targets re-render converted", async () => {
    const user = userEvent.setup();
    const { getAppSettings } = await import("../../api");
    getAppSettings.mockResolvedValue({
      flash_seconds: 5,
      temperature_unit: "F",
      chart_history_hours: 72,
    });
    // First load serves Fahrenheit targets; the refetch after applying the
    // unit serves the same target converted to Celsius.
    getNodes
      .mockResolvedValueOnce([node("F", 77)])
      .mockResolvedValueOnce([node("C", 25)]);
    updateAppSettings.mockResolvedValue({
      flash_seconds: 5,
      temperature_unit: "C",
      chart_history_hours: 72,
    });

    renderAt("/settings?tab=fleet");

    expect(
      await screen.findByRole("textbox", { name: "Ideal temperature (°F)" }),
    ).toHaveValue("77");

    await user.click(screen.getByRole("combobox", { name: "Unit" }));
    await user.click(screen.getByRole("option", { name: "Celsius (°C)" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(
      await screen.findByRole("textbox", { name: "Ideal temperature (°C)" }),
    ).toHaveValue("25");
    await waitFor(() => expect(getNodes).toHaveBeenCalledTimes(2));
    expect(updateAppSettings).toHaveBeenCalledWith({ temperature_unit: "C" });
  });

  it("focuses the deep-linked node's address field and centers it", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { getAppSettings } = await import("../../api");
    getAppSettings.mockResolvedValue({
      flash_seconds: 5,
      temperature_unit: "F",
      chart_history_hours: 72,
    });
    getNodes.mockResolvedValue([node("F", 77), node("F", 76, "B-Node")]);

    renderAt("/settings?tab=fleet&node=B-Node");

    await waitFor(() => {
      expect(screen.getAllByRole("textbox", { name: "Network address" })).toHaveLength(
        2,
      );
    });
    const addressInputs = screen.getAllByRole("textbox", {
      name: "Network address",
    });
    // Cards sort by name — the second card is B-Node's.
    await waitFor(() => expect(addressInputs[1]).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "center",
    });
    expect(addressInputs[0]).not.toHaveFocus();
  });
});
