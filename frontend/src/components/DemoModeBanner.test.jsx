import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DemoModeBanner from "./DemoModeBanner";

describe("DemoModeBanner", () => {
  it("makes the simulated data boundary explicit", () => {
    render(<DemoModeBanner />);

    expect(screen.getByText("Interactive demo")).toBeInTheDocument();
    expect(
      screen.getByText(/Simulated fleet data—no hardware commands are sent/),
    ).toBeInTheDocument();
  });
});
