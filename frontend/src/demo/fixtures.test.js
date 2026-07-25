import { describe, expect, it } from "vitest";
import { buildSnapshot, createDemoState } from "./fixtures";

describe("demo fixtures", () => {
  it("judges tolerance before rounding snapshot differences", () => {
    const node = createDemoState().nodes[0];
    node.livePh = node.idealPh + node.idealPhTolerance + 0.004;
    node.liveTempCelsius =
      node.idealTempCelsius + node.idealTempToleranceCelsius + 0.001;

    const snapshot = buildSnapshot(node, "F");

    expect(snapshot.ph_diff).toBe(0.3);
    expect(snapshot.temp_diff).toBe(0.5);
    expect(snapshot.ph_within_tolerance).toBe(false);
    expect(snapshot.temp_within_tolerance).toBe(false);
  });
});
