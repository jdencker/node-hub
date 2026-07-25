import { ThemeProvider } from "@mui/material";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ColorModeContext, themeSettings } from "../theme";
import { createTheme } from "@mui/material/styles";
import Sidebar from "./Sidebar";

const renderSidebar = () => {
  const toggleColorMode = vi.fn();
  const theme = createTheme(themeSettings("dark"));

  render(
    <MemoryRouter initialEntries={["/data/raw-data"]}>
      <ColorModeContext.Provider value={{ toggleColorMode }}>
        <ThemeProvider theme={theme}>
          <Sidebar />
        </ThemeProvider>
      </ColorModeContext.Provider>
    </MemoryRouter>,
  );

  return { toggleColorMode };
};

describe("Sidebar", () => {
  it("uses descriptive navigation without the template MENU heading", () => {
    renderSidebar();

    expect(screen.getByText("Node Hub")).toBeInTheDocument();
    expect(screen.getByText("Raw Data").closest("a")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByText("MENU")).not.toBeInTheDocument();
  });

  it("provides visible hover labels when collapsed", async () => {
    const user = userEvent.setup();
    renderSidebar();

    await user.click(screen.getByRole("button", { name: "Collapse navigation" }));

    const dashboardLink = screen.getByRole("link", { name: "Dashboard" });
    await user.hover(dashboardLink);

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Dashboard");
  });

  it("exposes the theme action in the sidebar footer", async () => {
    const user = userEvent.setup();
    const { toggleColorMode } = renderSidebar();

    await user.click(screen.getByRole("button", { name: "Switch to Light Mode" }));

    expect(toggleColorMode).toHaveBeenCalledOnce();
  });
});
