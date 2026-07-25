import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import SettingsPage from "./SettingsPage";

// The page is a routing shell — each tab component owns its own data and
// has its own colocated tests.
vi.mock("../components/settings/FleetSettings", () => ({
  default: () => <div>Fleet settings tab</div>,
}));
vi.mock("../components/settings/RecordingSettings", () => ({
  default: () => <div>Recording settings tab</div>,
}));
vi.mock("../components/settings/ControlSettings", () => ({
  default: () => <div>Control settings tab</div>,
}));
vi.mock("../components/settings/DisplaySettings", () => ({
  default: () => <div>Display settings tab</div>,
}));

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <SettingsPage />
    </MemoryRouter>,
  );

describe("SettingsPage tab routing", () => {
  it("lands on the Fleet tab by default", () => {
    renderAt("/settings");

    expect(screen.getByText("Fleet settings tab")).toBeInTheDocument();
    expect(screen.queryByText("Display settings tab")).not.toBeInTheDocument();
  });

  it("deep-links a tab through ?tab= and ignores unknown keys", () => {
    renderAt("/settings?tab=display");
    expect(screen.getByText("Display settings tab")).toBeInTheDocument();

    renderAt("/settings?tab=bogus");
    expect(screen.getAllByText("Fleet settings tab").length).toBeGreaterThan(0);
  });
});
