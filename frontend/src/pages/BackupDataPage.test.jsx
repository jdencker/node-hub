import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBackupDataFileMetadata } from "../api";
import BackupDataPage from "./BackupDataPage";

vi.mock("../api", () => ({
  getBackupDataFileMetadata: vi.fn(),
  downloadBackupDataFile: vi.fn(),
  downloadBackupArchive: vi.fn(),
  exportBackupNow: vi.fn(),
  deleteBackupDataFile: vi.fn(),
  getApiErrorDetail: (_error, fallback) => fallback,
}));

describe("BackupDataPage file-list states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not show an empty state while the file list is loading", async () => {
    let finishLoading;
    getBackupDataFileMetadata.mockReturnValue(
      new Promise((resolve) => {
        finishLoading = resolve;
      }),
    );

    render(<BackupDataPage />);

    expect(screen.getByText("Loading backup files…")).toBeInTheDocument();
    expect(screen.queryByText(/No backup files yet/)).not.toBeInTheDocument();

    await act(async () => finishLoading([]));

    expect(await screen.findByText(/No backup files yet/)).toBeInTheDocument();
  });
});
