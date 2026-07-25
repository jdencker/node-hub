import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NodeSelector from "./NodeSelector";

const renderSelector = ({
  unconfiguredNodes = new Set(),
  unreachableNodes = new Set(),
  sensorData = {},
} = {}) => {
  const onSelectNode = vi.fn();
  const onConfigureNode = vi.fn();

  render(
    <NodeSelector
      nodes={["A-Node"]}
      unconfiguredNodes={unconfiguredNodes}
      unreachableNodes={unreachableNodes}
      sensorData={sensorData}
      onSelectNode={onSelectNode}
      onConfigureNode={onConfigureNode}
    />,
  );

  return { onSelectNode, onConfigureNode };
};

describe("NodeSelector", () => {
  it("sends an unconfigured node to the configuration workflow", async () => {
    const user = userEvent.setup();
    const { onSelectNode, onConfigureNode } = renderSelector({
      unconfiguredNodes: new Set(["A-Node"]),
    });

    await user.click(
      screen.getByRole("button", {
        name: /A-Node Configure address/i,
      }),
    );

    expect(onConfigureNode).toHaveBeenCalledWith("A-Node");
    expect(onSelectNode).not.toHaveBeenCalled();
  });

  it("disables a configured node that is unreachable", () => {
    renderSelector({
      unreachableNodes: new Set(["A-Node"]),
    });

    expect(
      screen.getByRole("button", {
        name: /A-Node Unreachable/i,
      }),
    ).toBeDisabled();
  });

  it("opens detail for a configured and reachable node", async () => {
    const user = userEvent.setup();
    const { onSelectNode, onConfigureNode } = renderSelector();

    await user.click(
      screen.getByRole("button", {
        name: /A-Node View configuration/i,
      }),
    );

    expect(onSelectNode).toHaveBeenCalledWith("A-Node");
    expect(onConfigureNode).not.toHaveBeenCalled();
  });

  it("surfaces assignment attention without replacing reachability", async () => {
    const user = userEvent.setup();
    const { onSelectNode } = renderSelector({
      sensorData: {
        "A-Node": { assignmentAttentionCount: 1 },
      },
    });

    const nodeButton = screen.getByRole("button", {
      name: /A-Node 1 detected device needs assignment/i,
    });
    expect(nodeButton).toBeEnabled();

    await user.click(nodeButton);
    expect(onSelectNode).toHaveBeenCalledWith("A-Node");
  });
});
