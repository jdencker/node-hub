import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import FirstRunOnboarding from "./FirstRunOnboarding";

describe("FirstRunOnboarding", () => {
  it("starts the node configuration workflow", async () => {
    const user = userEvent.setup();
    const onConfigure = vi.fn();

    render(<FirstRunOnboarding onConfigure={onConfigure} />);

    expect(screen.getByText("Welcome to Node Hub")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Configure Nodes" }));

    expect(onConfigure).toHaveBeenCalledOnce();
  });
});
