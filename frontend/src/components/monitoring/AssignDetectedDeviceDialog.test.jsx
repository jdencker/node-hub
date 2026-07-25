import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { assignNodeSensor } from "../../api";
import AssignDetectedDeviceDialog from "./AssignDetectedDeviceDialog";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../../api", () => ({
  assignNodeSensor: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
}));

vi.mock("../../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

const movedDevice = {
  serialNumber: "SN-MOVED",
  deviceType: "RTD",
  status: "online",
  assignment: { nodeName: "A-Node", role: "RTD1" },
  availableRoles: ["RTD2", "RTD3"],
};

describe("AssignDetectedDeviceDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("makes a cross-node move explicit and refreshes after success", async () => {
    const user = userEvent.setup();
    const onAssigned = vi.fn();
    const onClose = vi.fn();
    assignNodeSensor.mockResolvedValue({
      serial_number: "SN-MOVED",
      node_name: "B-Node",
      role: "RTD2",
      moved_from_node: "A-Node",
      moved_from_role: "RTD1",
    });

    render(
      <AssignDetectedDeviceDialog
        nodeName="B-Node"
        device={movedDevice}
        onClose={onClose}
        onAssigned={onAssigned}
      />,
    );

    expect(
      screen.getByText(/assignment to A-Node \/ RTD1 will be released atomically/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Move Assignment" }));

    expect(assignNodeSensor).toHaveBeenCalledWith("B-Node", "SN-MOVED", "RTD2", true);
    await waitFor(() => expect(onAssigned).toHaveBeenCalledOnce());
    expect(onClose).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      "Moved SN-MOVED from A-Node / RTD1 to B-Node / RTD2.",
      "success",
    );
  });
});
