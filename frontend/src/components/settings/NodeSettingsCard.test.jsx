import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateNodeConfig } from "../../api";
import NodeSettingsCard from "./NodeSettingsCard";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../../api", () => ({
  autoconfigureNodeSensors: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
  updateNodeConfig: vi.fn(),
}));

vi.mock("../../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

const makeNode = (overrides = {}) => ({
  name: "A-Node",
  network_address: "10.0.0.50:8000",
  ideal_temp: 77,
  ideal_temp_tolerance: 3,
  ideal_ph: 7.1,
  ideal_ph_tolerance: 0.3,
  temperature_unit: "F",
  configured: true,
  ...overrides,
});

const enabledSave = () =>
  screen.getAllByRole("button", { name: "Save" }).find((button) => !button.disabled);

describe("NodeSettingsCard target conditions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves an edited temperature target and tolerance in one patch", async () => {
    const user = userEvent.setup();
    updateNodeConfig.mockResolvedValue(
      makeNode({ ideal_temp: 78.5, ideal_temp_tolerance: 2 }),
    );

    render(<NodeSettingsCard node={makeNode()} />);

    const idealInput = screen.getByRole("textbox", {
      name: "Ideal temperature (°F)",
    });
    expect(idealInput).toHaveValue("77");
    await user.clear(idealInput);
    await user.type(idealInput, "78.5");
    const toleranceInput = screen.getByRole("textbox", { name: "Tolerance (±°F)" });
    await user.clear(toleranceInput);
    await user.type(toleranceInput, "2");

    // Three Saves per card (address, temperature, pH) — only the edited
    // temperature row is enabled.
    await user.click(enabledSave());

    expect(updateNodeConfig).toHaveBeenCalledWith("A-Node", {
      ideal_temp: 78.5,
      ideal_temp_tolerance: 2,
    });
  });

  it("mirrors the hub's RTD bounds before any request", async () => {
    const user = userEvent.setup();

    render(<NodeSettingsCard node={makeNode()} />);

    const idealInput = screen.getByRole("textbox", {
      name: "Ideal temperature (°F)",
    });
    await user.clear(idealInput);
    await user.type(idealInput, "3170");

    expect(screen.getByText("Must be between -328°F and 1562°F.")).toBeInTheDocument();
    expect(enabledSave()).toBeUndefined();
    expect(updateNodeConfig).not.toHaveBeenCalled();
  });

  it("explains the specific network-address validation failure", async () => {
    const user = userEvent.setup();

    render(<NodeSettingsCard node={makeNode()} />);

    const addressInput = screen.getByRole("textbox", {
      name: "Network address",
    });
    await user.clear(addressInput);
    await user.type(addressInput, "10.0.0.999:8000");

    expect(
      screen.getByText("Each IPv4 octet must be between 0 and 255."),
    ).toBeInTheDocument();
    expect(enabledSave()).toBeUndefined();
  });

  it("keeps an incomplete sign visible and disables saving", async () => {
    const user = userEvent.setup();

    render(<NodeSettingsCard node={makeNode()} />);

    const idealInput = screen.getByRole("textbox", {
      name: "Ideal temperature (°F)",
    });
    await user.clear(idealInput);
    await user.type(idealInput, "+");

    expect(idealInput).toHaveValue("+");
    expect(screen.getByText("Enter a decimal number.")).toBeInTheDocument();
    expect(enabledSave()).toBeUndefined();
    expect(updateNodeConfig).not.toHaveBeenCalled();
  });

  it("keeps the tolerance field inert until its ideal exists", () => {
    render(
      <NodeSettingsCard
        node={makeNode({ ideal_temp: null, ideal_temp_tolerance: null })}
      />,
    );

    expect(screen.getByRole("textbox", { name: "Tolerance (±°F)" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Tolerance (±)" })).toBeEnabled();
  });

  it("clears the tolerance alongside a cleared ideal", async () => {
    const user = userEvent.setup();
    updateNodeConfig.mockResolvedValue(
      makeNode({ ideal_ph: null, ideal_ph_tolerance: null }),
    );

    render(<NodeSettingsCard node={makeNode()} />);

    await user.clear(screen.getByRole("textbox", { name: "Ideal pH" }));
    await user.click(enabledSave());

    expect(updateNodeConfig).toHaveBeenCalledWith("A-Node", {
      ideal_ph: null,
      ideal_ph_tolerance: null,
    });
  });

  it("can clear a temperature ideal after entering an invalid tolerance", async () => {
    const user = userEvent.setup();
    updateNodeConfig.mockResolvedValue(
      makeNode({ ideal_temp: null, ideal_temp_tolerance: null }),
    );

    render(<NodeSettingsCard node={makeNode()} />);

    const toleranceInput = screen.getByRole("textbox", {
      name: "Tolerance (±°F)",
    });
    await user.clear(toleranceInput);
    await user.type(toleranceInput, "-1");
    expect(screen.getByText("Must be zero or more.")).toBeInTheDocument();

    await user.clear(screen.getByRole("textbox", { name: "Ideal temperature (°F)" }));

    expect(toleranceInput).toBeDisabled();
    expect(screen.queryByText("Must be zero or more.")).not.toBeInTheDocument();
    await user.click(enabledSave());

    expect(updateNodeConfig).toHaveBeenCalledWith("A-Node", {
      ideal_temp: null,
      ideal_temp_tolerance: null,
    });
  });

  it("can clear a pH ideal after entering an invalid tolerance", async () => {
    const user = userEvent.setup();
    updateNodeConfig.mockResolvedValue(
      makeNode({ ideal_ph: null, ideal_ph_tolerance: null }),
    );

    render(<NodeSettingsCard node={makeNode()} />);

    const toleranceInput = screen.getByRole("textbox", {
      name: "Tolerance (±)",
    });
    await user.clear(toleranceInput);
    await user.type(toleranceInput, "15");
    expect(screen.getByText("Must be between 0 and 14.")).toBeInTheDocument();

    await user.clear(screen.getByRole("textbox", { name: "Ideal pH" }));

    expect(toleranceInput).toBeDisabled();
    expect(screen.queryByText("Must be between 0 and 14.")).not.toBeInTheDocument();
    await user.click(enabledSave());

    expect(updateNodeConfig).toHaveBeenCalledWith("A-Node", {
      ideal_ph: null,
      ideal_ph_tolerance: null,
    });
  });
});
