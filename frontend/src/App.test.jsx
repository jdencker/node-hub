import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./pages/DashboardPage", () => ({
  default: () => <h1>Dashboard route</h1>,
}));
vi.mock("./pages/RawDataPage", () => ({
  default: () => <h1>Raw data route</h1>,
}));
vi.mock("./pages/BackupDataPage", () => ({
  default: () => <h1>Backup data route</h1>,
}));
vi.mock("./pages/SensorMonitoringPage", () => ({
  default: () => <h1>Sensor monitoring route</h1>,
}));
vi.mock("./pages/SettingsPage", () => ({
  default: () => <h1>Settings route</h1>,
}));

describe("application routes", () => {
  it.each([
    ["/", "Dashboard route", "Dashboard"],
    ["/data/raw-data", "Raw data route", "Raw Data"],
    ["/data/backup-data", "Backup data route", "Backup CSV Files"],
    ["/monitoring/sensors", "Sensor monitoring route", "Sensor Configuration"],
    ["/settings", "Settings route", "Settings"],
  ])("renders %s and marks its navigation item active", async (path, heading, link) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: link })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("renders a useful 404 page for an unknown client route", async () => {
    render(
      <MemoryRouter initialEntries={["/not-a-node-hub-route"]}>
        <App />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Page Not Found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to Dashboard" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
