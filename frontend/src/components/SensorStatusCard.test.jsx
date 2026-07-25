import { createTheme, ThemeProvider } from "@mui/material/styles";
import ThermostatOutlinedIcon from "@mui/icons-material/ThermostatOutlined";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { themeSettings, tokens } from "../theme";
import SensorStatusCard from "./SensorStatusCard";

const theme = createTheme(themeSettings("dark"));
const colors = tokens("dark");

const renderCard = (status, serialNumber, onClick) =>
  render(
    <ThemeProvider theme={theme}>
      <SensorStatusCard
        name="RTD1"
        serialNumber={serialNumber}
        status={status}
        icon={ThermostatOutlinedIcon}
        onClick={onClick}
      />
    </ThemeProvider>,
  );

describe("SensorStatusCard", () => {
  it("renders assigned offline hardware as a solid neutral card", () => {
    renderCard("offline", "SN-RTD");

    const card = screen.getByText("RTD1").closest(".MuiCard-root");
    expect(card).not.toBeNull();
    expect(getComputedStyle(card).backgroundColor).toBe("rgb(41, 41, 41)");
    expect(getComputedStyle(card).borderStyle).toBe("solid");
    expect(screen.getByText("Status: Offline")).toBeInTheDocument();
    expect(screen.getByText("Serial Number: SN-RTD")).toBeInTheDocument();
  });

  it("opens assignment details for an assigned offline sensor", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderCard("offline", "SN-RTD", onClick);

    await user.click(
      screen.getByRole("button", {
        name: "Open RTD1 sensor details",
      }),
    );

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps an unassigned role dashed and visibly de-emphasized", () => {
    renderCard("unassigned", null);

    const card = screen.getByText("RTD1").closest(".MuiCard-root");
    expect(card).not.toBeNull();
    expect(getComputedStyle(card).borderStyle).toBe("dashed");
    expect(getComputedStyle(card).opacity).toBe("0.5");
    expect(screen.getByText("Status: Unassigned")).toBeInTheDocument();
    expect(screen.getByText("Serial Number: Not assigned")).toBeInTheDocument();
    expect(colors.grey[800]).toBe("#292929");
  });
});
