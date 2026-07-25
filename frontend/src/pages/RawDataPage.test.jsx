import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRawReadingHistory } from "../api";
import RawDataPage from "./RawDataPage";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));

vi.mock("../api", () => ({
  getRawReadingHistory: vi.fn(),
}));

vi.mock("../hooks/useNotification", () => ({
  useNotification: () => notify,
}));

vi.mock("@mui/x-data-grid", () => ({
  GridToolbar: () => <div>Grid toolbar</div>,
  DataGrid: ({ rows, columns, loading }) => {
    const readingColumn = columns.find((column) => column.field === "value");

    return (
      <div aria-label="Raw reading grid" data-loading={loading}>
        {rows.map((row) => (
          <div key={row.id}>
            {row.node_name} · {row.role} · {readingColumn.renderCell({ row })}
          </div>
        ))}
      </div>
    );
  },
}));

describe("RawDataPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the default horizon and formats each row's declared unit", async () => {
    getRawReadingHistory.mockResolvedValue([
      {
        node_name: "A-Node",
        role: "RTD1",
        serial_number: "RTD-DEMO-001",
        type: "TEMPERATURE",
        value: 77,
        unit: "F",
        timestamp: "2026-07-22T12:00:00Z",
        status: "ONLINE",
      },
    ]);

    render(<RawDataPage />);

    expect(await screen.findByText(/A-Node · RTD1 · 77 °F/)).toBeInTheDocument();
    expect(getRawReadingHistory).toHaveBeenCalledWith(24);
  });

  it("refetches when the viewer selects another horizon", async () => {
    const user = userEvent.setup();
    getRawReadingHistory.mockResolvedValue([]);

    render(<RawDataPage />);

    await waitFor(() => expect(getRawReadingHistory).toHaveBeenCalledWith(24));
    await user.click(screen.getByRole("combobox", { name: "Hours" }));
    await user.click(screen.getByRole("option", { name: "Last 48 hours" }));

    await waitFor(() => expect(getRawReadingHistory).toHaveBeenCalledWith(48));
  });

  it("turns a failed history request into a user-facing notification", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    getRawReadingHistory.mockRejectedValue(new Error("network failure"));

    render(<RawDataPage />);

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("Failed to load raw readings.", "error");
    });

    consoleError.mockRestore();
  });
});
