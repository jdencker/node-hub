import { createTheme, ThemeProvider } from "@mui/material/styles";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getNodeSnapshot } from "../api";
import { themeSettings, tokens } from "../theme";
import NodeStatBox from "./NodeStatBox";

vi.mock("../api", () => ({
  getNodeSnapshot: vi.fn(),
}));

const theme = createTheme(themeSettings("dark"));
const colors = tokens("dark");

// jsdom reports computed colors as rgb(...); the palette stores hex.
const asRgb = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
};

const renderNode = ({ address = "10.0.0.50:8000", targets } = {}) =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route
            path="/"
            element={
              <NodeStatBox
                thisNodeName="A-Node"
                nodeOrder={["A-Node", "B-Node", "C-Node"]}
                address={address}
                targets={targets}
                updateTrigger={false}
              />
            }
          />
          <Route path="/settings" element={<div>Network settings</div>} />
          <Route path="/monitoring/sensors" element={<div>Sensor configuration</div>} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  );

describe("NodeStatBox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers configuration without making a request when no address exists", async () => {
    const user = userEvent.setup();
    renderNode({ address: null });

    expect(screen.getByText("No address configured")).toBeInTheDocument();
    expect(getNodeSnapshot).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Configure Node Address" }));
    expect(screen.getByText("Network settings")).toBeInTheDocument();
  });

  it("uses the node's chart-series color for its identity icon", () => {
    getNodeSnapshot.mockReturnValue(new Promise(() => {}));

    renderNode();

    expect(screen.getByTestId("node-series-icon")).toHaveStyle({
      color: "rgba(83, 90, 200, 1)",
    });
  });

  it("shows a normal loading state while the node request is pending", () => {
    getNodeSnapshot.mockReturnValue(new Promise(() => {}));

    renderNode();

    expect(screen.getByText("Loading readings...")).toBeInTheDocument();
  });

  it("shows the shared unreachable state after a request failure", async () => {
    getNodeSnapshot.mockRejectedValue(new Error("connection refused"));

    renderNode();

    expect(await screen.findByText("Unreachable")).toBeInTheDocument();
    expect(screen.getByText("No response from 10.0.0.50:8000")).toBeInTheDocument();
  });

  it("colors deviations by the hub's tolerance verdict, not direction", async () => {
    getNodeSnapshot.mockResolvedValue({
      timestamp: "2026-07-22T12:00:00Z",
      ph: 6.9,
      ph_diff: -0.2,
      ph_within_tolerance: true,
      temp: 77,
      temp_diff: 2,
      temp_within_tolerance: false,
      temperature_unit: "F",
    });

    renderNode({
      targets: {
        ph: { ideal: 7.1, tolerance: 0.3 },
        temperature: { ideal: 75, tolerance: 1 },
      },
    });

    expect(await screen.findByText("pH: 6.9")).toBeInTheDocument();
    expect(screen.getByText("Temp: 77 °F")).toBeInTheDocument();
    // A negative deviation inside the band is green; a positive one outside
    // it is red — direction alone never picks the color.
    const outside = screen.getByText("+2 °F");
    const inside = screen.getByText("-0.2");
    expect(inside).toHaveStyle({ fontStyle: "italic" });
    expect(getComputedStyle(inside).color).toBe(asRgb(colors.greenAccent[400]));
    expect(getComputedStyle(outside).color).toBe(asRgb(colors.redAccent[400]));
    expect(screen.queryByText(/vs ideal/)).not.toBeInTheDocument();
    expect(screen.getByText(/as of/)).toBeInTheDocument();
  });

  it("stays neutral when a deviation has no tolerance to judge against", async () => {
    getNodeSnapshot.mockResolvedValue({
      timestamp: "2026-07-22T12:00:00Z",
      ph: 6.9,
      ph_diff: -0.2,
      ph_within_tolerance: null,
      temp: 77,
      temp_diff: null,
      temp_within_tolerance: null,
      temperature_unit: "F",
    });

    renderNode({ targets: { ph: { ideal: 7.1 } } });

    const neutral = await screen.findByText("-0.2");
    expect(getComputedStyle(neutral).color).toBe(asRgb(colors.grey[300]));
  });

  it("hides the deviation ticker when a value has no ideal target", async () => {
    getNodeSnapshot.mockResolvedValue({
      timestamp: "2026-07-22T12:00:00Z",
      ph: null,
      ph_diff: null,
      ph_within_tolerance: null,
      temp: 77,
      temp_diff: null,
      temp_within_tolerance: null,
      temperature_unit: "F",
    });

    renderNode();

    expect(await screen.findByText("pH: —")).toBeInTheDocument();
    expect(screen.getByText("Temp: 77 °F")).toBeInTheDocument();
    expect(screen.queryByText(/^[+-]/)).not.toBeInTheDocument();
  });

  it("links persistent assignment attention to the node configuration", async () => {
    const user = userEvent.setup();
    getNodeSnapshot.mockResolvedValue({
      timestamp: "2026-07-22T12:00:00Z",
      ph: null,
      ph_diff: null,
      ph_within_tolerance: null,
      temp: null,
      temp_diff: null,
      temp_within_tolerance: null,
      temperature_unit: "F",
      assignment_attention_count: 1,
    });

    renderNode();

    const attentionButton = await screen.findByRole("button", {
      name: "1 detected device",
    });

    await user.hover(attentionButton);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Click to review this connected device’s role assignment.",
    );

    await user.click(attentionButton);

    expect(screen.getByText("Sensor configuration")).toBeInTheDocument();
  });
});
