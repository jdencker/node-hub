import { describe, expect, it } from "vitest";
import {
  idealPhValidationError,
  idealTemperatureHelperText,
  idealTemperatureValidationError,
  isValidIdealPh,
  isValidIdealTemperature,
  isValidTolerance,
  targetPatchValue,
  targetValueAsText,
  temperatureDeltaToCelsius,
  temperatureDeltaToDisplayUnit,
  temperatureToCelsius,
  temperatureToDisplayUnit,
  toleranceValidationError,
} from "./targets";

describe("target validation", () => {
  it("validates ideal temperatures in the active display unit", () => {
    expect(isValidIdealTemperature("77", "F")).toBe(true);
    expect(isValidIdealTemperature("3170", "F")).toBe(false);
    expect(isValidIdealTemperature("25", "C")).toBe(true);
    expect(idealTemperatureHelperText("F")).toBe("Must be between -328°F and 1562°F.");
  });

  it("validates pH ideals and nonnegative tolerances", () => {
    expect(isValidIdealPh("7.1")).toBe(true);
    expect(isValidIdealPh("15")).toBe(false);
    expect(isValidTolerance("0.3", 14)).toBe(true);
    expect(isValidTolerance("-1")).toBe(false);
    expect(isValidTolerance("15", 14)).toBe(false);
  });

  it.each(["+", "-", ".", "+.", "-."])(
    "rejects an incomplete signed number %j",
    (value) => {
      expect(isValidIdealTemperature(value, "F")).toBe(false);
      expect(isValidIdealPh(value)).toBe(false);
      expect(isValidTolerance(value)).toBe(false);
      expect(idealTemperatureValidationError(value, "F")).toBe(
        "Enter a decimal number.",
      );
      expect(idealPhValidationError(value)).toBe("Enter a decimal number.");
      expect(toleranceValidationError(value)).toBe("Enter a decimal number.");
      expect(() => targetPatchValue(value)).toThrow(
        "Target value must be a decimal number.",
      );
    },
  );

  it("normalizes form values for API patches", () => {
    expect(targetValueAsText(null)).toBe("");
    expect(targetValueAsText(7.1)).toBe("7.1");
    expect(targetPatchValue("")).toBeNull();
    expect(targetPatchValue(" 7.1 ")).toBe(7.1);
    expect(targetPatchValue("+7.1")).toBe(7.1);
    expect(targetPatchValue("-7.1")).toBe(-7.1);
  });
});

describe("temperature target conversion", () => {
  it("converts temperature points with the scale offset", () => {
    expect(temperatureToDisplayUnit(25, "F")).toBe(77);
    expect(temperatureToCelsius(77, "F")).toBe(25);
  });

  it("converts tolerance deltas without the scale offset", () => {
    expect(temperatureDeltaToCelsius(3, "F")).toBeCloseTo(5 / 3, 2);
    expect(temperatureDeltaToDisplayUnit(5 / 3, "F")).toBe(3);
  });
});
