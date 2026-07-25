import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SensorStatusFullModal from "./SensorStatusFullModal";

const SLOT = { name: "RTD1", serialNumber: "SN-RTD", status: "online", type: "temp" };

const DIAGNOSTICS = {
  data: {
    serial_number: "SN-RTD",
    device_type: "RTD",
    status: "ONLINE",
    current_value: 25.0,
    unit: "C",
    continuous_polling_enabled: true,
    led_enabled: false,
    response_codes_enabled: true,
    rtd_data_logger_enabled: false,
    rtd_memory_has_stored_readings: true,
  },
};

describe("SensorStatusFullModal diagnostics", () => {
  it("renders the Hub API SensorSettings fields", () => {
    render(
      <SensorStatusFullModal
        open
        onClose={() => {}}
        sensor={{ value: 25.0, unit: "C", status: "ONLINE" }}
        sensorName={SLOT}
        diagnostics={DIAGNOSTICS}
        onReset={() => {}}
        onFlash={() => {}}
        loading={false}
      />,
    );

    const row = (label) => screen.getByText(`${label}:`).closest("p");

    expect(row("Units")).toHaveTextContent("Units: °C");
    expect(row("Continuous Polling")).toHaveTextContent("Continuous Polling: On");
    expect(row("LED")).toHaveTextContent("LED: Off");
    expect(row("Response Codes")).toHaveTextContent("Response Codes: On");
    expect(row("Internal Data Logger")).toHaveTextContent("Internal Data Logger: Off");
    expect(row("Internal Memory")).toHaveTextContent(
      "Internal Memory: Stored readings present",
    );
  });

  it("omits the RTD-only rows for pH devices", () => {
    render(
      <SensorStatusFullModal
        open
        onClose={() => {}}
        sensor={{ value: 7.1, unit: "PH", status: "ONLINE" }}
        sensorName={{ name: "PH", serialNumber: "SN-PH", status: "online", type: "ph" }}
        diagnostics={{
          data: {
            ...DIAGNOSTICS.data,
            device_type: "PH",
            unit: "PH",
            rtd_data_logger_enabled: null,
            rtd_memory_has_stored_readings: null,
          },
        }}
        onReset={() => {}}
        onFlash={() => {}}
        loading={false}
      />,
    );

    expect(screen.getByText("Units:").closest("p")).toHaveTextContent("Units: pH");
    expect(screen.queryByText("Internal Data Logger:")).not.toBeInTheDocument();
    expect(screen.queryByText("Internal Memory:")).not.toBeInTheDocument();
  });
});
