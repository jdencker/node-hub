import { describe, expect, it } from "vitest";
import {
  MAX_HISTORY_HOURS,
  formatBucketMinutes,
  formatHistoryHours,
  isValidHistoryHours,
} from "./time";

describe("history-hour settings", () => {
  it("describes whole-day horizons while retaining the configured hour value", () => {
    expect(formatHistoryHours(72)).toBe("72 hours (3 days)");
    expect(formatHistoryHours(24)).toBe("24 hours (1 day)");
  });

  it("describes horizons that are not whole days in hours", () => {
    expect(formatHistoryHours(1)).toBe("1 hour");
    expect(formatHistoryHours(25)).toBe("25 hours");
  });

  it("requires a whole-hour value inside the backend history window", () => {
    expect(isValidHistoryHours(1)).toBe(true);
    expect(isValidHistoryHours(MAX_HISTORY_HOURS)).toBe(true);
    expect(isValidHistoryHours(0)).toBe(false);
    expect(isValidHistoryHours(1.5)).toBe(false);
    expect(isValidHistoryHours(MAX_HISTORY_HOURS + 1)).toBe(false);
  });
});

describe("trend bucket labels", () => {
  it("uses the natural unit for the aggregation interval", () => {
    expect(formatBucketMinutes(15)).toBe("15-minute averages");
    expect(formatBucketMinutes(120)).toBe("2-hour averages");
  });
});
