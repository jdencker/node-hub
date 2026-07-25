import { describe, expect, it } from "vitest";
import {
  formatEnabled,
  formatMeasurement,
  formatMeasurementUnit,
} from "./measurements";

describe("formatMeasurementUnit", () => {
  it("prefixes temperature units with the degree sign", () => {
    expect(formatMeasurementUnit("C")).toBe("°C");
    expect(formatMeasurementUnit("F")).toBe("°F");
  });

  it("renders the wire PH unit as pH", () => {
    expect(formatMeasurementUnit("PH")).toBe("pH");
  });

  it("passes unknown units through and hides missing ones", () => {
    expect(formatMeasurementUnit("V")).toBe("V");
    expect(formatMeasurementUnit(null)).toBe("");
    expect(formatMeasurementUnit(undefined)).toBe("");
  });
});

describe("formatMeasurement", () => {
  it("renders a value with its unit", () => {
    expect(formatMeasurement(77.4, "F")).toBe("77.4 °F");
    expect(formatMeasurement(7.1, "PH")).toBe("7.1 pH");
  });

  it("renders a muted em-dash for a missing reading", () => {
    expect(formatMeasurement(null, "F")).toBe("—");
    expect(formatMeasurement(undefined, "PH")).toBe("—");
  });

  it("renders a bare value when the unit is unknown", () => {
    expect(formatMeasurement(12, null)).toBe("12");
  });
});

describe("formatEnabled", () => {
  it("maps booleans to On/Off", () => {
    expect(formatEnabled(true)).toBe("On");
    expect(formatEnabled(false)).toBe("Off");
  });

  it("labels absent flags as not applicable", () => {
    expect(formatEnabled(null)).toBe("Not applicable");
    expect(formatEnabled(undefined)).toBe("Not applicable");
  });
});
