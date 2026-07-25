import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { nodeSeriesColor, themeSettings, tokens, useMode } from "./theme";

describe("themeSettings", () => {
  it.each(["dark", "light"])(
    "keeps a focused field's outline visible in %s mode",
    (mode) => {
      // The primary palette doubles as the surface color, so without this
      // override a focused field's ring vanishes into the card.
      const focusRing =
        themeSettings(mode).components.MuiOutlinedInput.styleOverrides.root[
          "&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline"
        ];

      expect(focusRing.borderColor).toBe(tokens(mode).selectionAccent);
    },
  );
});

describe("nodeSeriesColor", () => {
  it("uses a non-semantic sky blue for C-Node identity", () => {
    const color = nodeSeriesColor("C-Node", ["A-Node", "B-Node", "C-Node"]);

    expect(color).toBe("rgba(82, 165, 232, 1)");
    expect(color).not.toContain(tokens("dark").greenAccent[500]);
  });
});

describe("useMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to dark mode and persists an explicit selection", async () => {
    const { result } = renderHook(() => useMode());

    expect(result.current[0].palette.mode).toBe("dark");

    act(() => result.current[1].toggleColorMode());

    expect(result.current[0].palette.mode).toBe("light");
    await waitFor(() => {
      expect(window.localStorage.getItem("node-hub-color-mode")).toBe("light");
    });
  });

  it("restores a previously selected mode", () => {
    window.localStorage.setItem("node-hub-color-mode", "light");

    const { result } = renderHook(() => useMode());

    expect(result.current[0].palette.mode).toBe("light");
  });
});
