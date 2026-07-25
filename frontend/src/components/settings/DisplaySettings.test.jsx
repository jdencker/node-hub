import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAppSettings, updateAppSettings } from "../../api";
import DisplaySettings from "./DisplaySettings";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../../api", () => ({
  getAppSettings: vi.fn(),
  updateAppSettings: vi.fn(),
}));

vi.mock("../../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

describe("DisplaySettings chart history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAppSettings.mockResolvedValue({
      flash_seconds: 5,
      temperature_unit: "F",
      chart_history_hours: 72,
    });
  });

  it("persists a whole-hour dashboard horizon", async () => {
    const user = userEvent.setup();
    updateAppSettings.mockResolvedValue({
      flash_seconds: 5,
      temperature_unit: "F",
      chart_history_hours: 168,
    });

    render(<DisplaySettings />);

    const hoursInput = await screen.findByRole("spinbutton", { name: "Hours" });
    await waitFor(() => expect(hoursInput).toHaveValue(72));
    await user.clear(hoursInput);
    await user.type(hoursInput, "168");

    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(updateAppSettings).toHaveBeenCalledWith({ chart_history_hours: 168 });
    });
  });
});
