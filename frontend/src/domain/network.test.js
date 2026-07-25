import { describe, expect, it } from "vitest";
import { isValidNodeAddress, nodeAddressValidationError } from "./network";

describe("isValidNodeAddress", () => {
  it.each(["", "10.0.0.50:8000", "127.0.0.1:1"])("accepts %j", (address) => {
    expect(isValidNodeAddress(address)).toBe(true);
  });

  it.each([
    "10.0.0.999:8000",
    "10.0.0.50",
    "10.0.0.50:99999",
    "sensor-node.local:8000",
  ])("rejects %j", (address) => {
    expect(isValidNodeAddress(address)).toBe(false);
  });

  it.each([
    ["10.0.0.999:8000", "Each IPv4 octet must be between 0 and 255."],
    ["10.0.0.50", "Use IPv4:port, e.g. 10.0.0.50:8000."],
    ["10.0.0.50:", "Port is required after the colon."],
    ["10.0.0.50:http", "Port must be a whole number."],
    ["10.0.0.50:99999", "Port must be between 1 and 65535."],
    ["sensor-node.local:8000", "Host must be a valid IPv4 address, e.g. 10.0.0.50."],
  ])("explains why %j is invalid", (address, message) => {
    expect(nodeAddressValidationError(address)).toBe(message);
  });
});
