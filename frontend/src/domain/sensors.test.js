import { describe, expect, it } from "vitest";
import { buildAutoconfigureSummary, transformSensorData } from "./sensors";

const OVERVIEW_RESPONSE = {
  node_name: "A-Node",
  node_ip: "10.0.0.50:8000",
  node_hostname: "a-node-host",
  ph_sn: "SN-PH",
  ph_status: "ONLINE",
  rtd1_sn: "SN-RTD-1",
  rtd1_status: "ERROR",
  rtd2_sn: null,
  rtd2_status: "OFFLINE",
  rtd3_sn: "SN-RTD-3",
  rtd3_status: "OFFLINE",
  detected_devices: [
    {
      serial_number: "SN-MOVED",
      device_type: "RTD",
      status: "ONLINE",
      assigned_node_name: "B-Node",
      assigned_role: "RTD1",
      available_roles: ["RTD2"],
    },
  ],
  assignment_attention_count: 1,
};

describe("transformSensorData", () => {
  it("splits the role slots into pH and temperature groups", () => {
    const result = transformSensorData(OVERVIEW_RESPONSE);

    expect(result.phSensors.map((sensor) => sensor.name)).toEqual(["PH"]);
    expect(result.tempSensors.map((sensor) => sensor.name)).toEqual([
      "RTD1",
      "RTD2",
      "RTD3",
    ]);
  });

  it("distinguishes an unassigned role from an assigned offline sensor", () => {
    const result = transformSensorData(OVERVIEW_RESPONSE);
    const bySlot = Object.fromEntries(
      [...result.phSensors, ...result.tempSensors].map((sensor) => [
        sensor.name,
        sensor,
      ]),
    );

    expect(bySlot.PH.status).toBe("online");
    expect(bySlot.RTD1.status).toBe("error");
    expect(bySlot.RTD2.serialNumber).toBeNull();
    expect(bySlot.RTD2.status).toBe("unassigned");
    expect(bySlot.RTD3.serialNumber).toBe("SN-RTD-3");
    expect(bySlot.RTD3.status).toBe("offline");
  });

  it("carries the node identity for the configuration details section", () => {
    const result = transformSensorData(OVERVIEW_RESPONSE);

    expect(result.nodeIp).toBe("10.0.0.50:8000");
    expect(result.nodeHostname).toBe("a-node-host");
  });

  it("maps detected devices with ownership and compatible open roles", () => {
    const result = transformSensorData(OVERVIEW_RESPONSE);

    expect(result.assignmentAttentionCount).toBe(1);
    expect(result.detectedDevices).toEqual([
      {
        serialNumber: "SN-MOVED",
        deviceType: "RTD",
        status: "online",
        assignment: { nodeName: "B-Node", role: "RTD1" },
        availableRoles: ["RTD2"],
      },
    ]);
  });
});

describe("buildAutoconfigureSummary", () => {
  it("lists every new assignment as a success", () => {
    const { message, severity } = buildAutoconfigureSummary("A-Node", {
      assigned: { RTD1: "SN-RTD-A", PH: "SN-PH" },
      skipped: [],
    });

    expect(message).toBe("A-Node: assigned RTD1 ← SN-RTD-A, PH ← SN-PH.");
    expect(severity).toBe("success");
  });

  it("surfaces each structured skip message instead of guessing one cause", () => {
    const { message, severity } = buildAutoconfigureSummary("A-Node", {
      assigned: { RTD1: "SN-RTD-A" },
      skipped: [
        {
          reason: "UNSUPPORTED_DEVICE_TYPE",
          message:
            "Sensor 'SN-X' reports unsupported device type 'UNK' and was not assigned.",
        },
        {
          reason: "ROLE_OCCUPIED",
          message:
            "RTD sensor 'SN-Y' was not assigned because all RTD roles are assigned.",
        },
      ],
    });

    expect(message).toContain("A-Node: assigned RTD1 ← SN-RTD-A.");
    expect(message).toContain("unsupported device type 'UNK'");
    expect(message).toContain("all RTD roles are assigned");
    expect(severity).toBe("warning");
  });

  it("reports a fully-mapped node when there is nothing to do", () => {
    const { message, severity } = buildAutoconfigureSummary("A-Node", {
      assigned: {},
      skipped: [],
      connected_device_count: 2,
    });

    expect(message).toBe(
      "A-Node: nothing to assign — every connected device already has a role.",
    );
    expect(severity).toBe("success");
  });

  it("explains that an empty bus does not remove offline assignments", () => {
    const { message, severity } = buildAutoconfigureSummary("A-Node", {
      assigned: {},
      skipped: [],
      connected_device_count: 0,
    });

    expect(message).toBe(
      "A-Node: no connected devices were found. Existing assignments were preserved.",
    );
    expect(severity).toBe("success");
  });

  it("still explains skips when nothing could be assigned", () => {
    const { message, severity } = buildAutoconfigureSummary("A-Node", {
      assigned: {},
      skipped: [
        { reason: "ROLE_OCCUPIED", message: "PH sensor 'SN-P' was not assigned." },
      ],
    });

    expect(message).toBe(
      "A-Node: nothing assigned. PH sensor 'SN-P' was not assigned.",
    );
    expect(severity).toBe("warning");
  });
});
