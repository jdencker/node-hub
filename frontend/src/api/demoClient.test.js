import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoApi, resetDemoState } from "./demoClient";

describe("demo API transport", () => {
  beforeEach(() => {
    resetDemoState();
  });

  it("exposes online, unreachable, and unconfigured fleet states", async () => {
    const fleet = (await demoApi.get("/config/nodes")).data;

    expect(fleet.map((node) => [node.name, node.configured])).toEqual([
      ["A-Node", true],
      ["B-Node", true],
      ["C-Node", false],
    ]);

    await expect(
      demoApi.get("/monitoring/live/nodes/B-Node/snapshot"),
    ).rejects.toMatchObject({
      response: {
        status: 503,
        data: { code: "NODE_UNAVAILABLE" },
      },
    });

    const trends = (await demoApi.get("/monitoring/history/trends?hours=72")).data;
    expect(trends).toMatchObject({
      hours: 72,
      bucket_minutes: 15,
      temperature_unit: "F",
    });
    expect(trends.points.length).toBeGreaterThan(20);
    expect(trends.points[0].temperature).toEqual(
      expect.objectContaining({
        average: expect.any(Number),
        minimum: expect.any(Number),
        maximum: expect.any(Number),
      }),
    );
  });

  it("applies the global temperature unit to live and historical responses", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.75);
    const fahrenheit = (await demoApi.get("/monitoring/live/nodes/A-Node/snapshot"))
      .data;

    await demoApi.patch("/config/settings", { temperature_unit: "C" });

    const celsius = (await demoApi.get("/monitoring/live/nodes/A-Node/snapshot")).data;
    random.mockRestore();
    const rawHistory = (await demoApi.get("/monitoring/history/raw-readings?hours=24"))
      .data;

    expect(fahrenheit.temperature_unit).toBe("F");
    expect(celsius.temperature_unit).toBe("C");
    expect(celsius.temp).toBeCloseTo(((fahrenheit.temp - 32) * 5) / 9, 1);
    expect(
      rawHistory
        .filter((reading) => reading.type === "TEMPERATURE")
        .every((reading) => reading.unit === "C"),
    ).toBe(true);
  });

  it("stores ideal targets canonically and serves them in the display unit", async () => {
    // Entered in the active unit (°F) — tolerances are distances, so they
    // convert by scale factor only (±0.9°F is ±0.5°C, not −17°C).
    await demoApi.patch("/config/nodes/C-Node", {
      ideal_temp: 78.8,
      ideal_temp_tolerance: 0.9,
      ideal_ph: 7.2,
      ideal_ph_tolerance: 0.3,
    });

    // ...and follows a unit switch, proving canonical (Celsius) storage.
    await demoApi.patch("/config/settings", { temperature_unit: "C" });
    const fleet = (await demoApi.get("/config/nodes")).data;
    const cNode = fleet.find((node) => node.name === "C-Node");

    expect(cNode.ideal_ph).toBe(7.2);
    expect(cNode.ideal_ph_tolerance).toBe(0.3);
    expect(cNode.ideal_temp).toBeCloseTo(26, 1);
    expect(cNode.ideal_temp_tolerance).toBeCloseTo(0.5, 1);

    await expect(
      demoApi.patch("/config/nodes/C-Node", { ideal_ph: 15 }),
    ).rejects.toMatchObject({
      response: { status: 422, data: { code: "VALIDATION_ERROR" } },
    });
  });

  it("enforces the tolerance-requires-ideal rule and judges snapshots", async () => {
    // C-Node ships with no ideals — a bare tolerance has nothing to measure from.
    await expect(
      demoApi.patch("/config/nodes/C-Node", { ideal_ph_tolerance: 0.3 }),
    ).rejects.toMatchObject({
      response: { status: 422, data: { code: "TOLERANCE_REQUIRES_IDEAL" } },
    });

    // Clearing an ideal drops its stored tolerance with it.
    await demoApi.patch("/config/nodes/A-Node", { ideal_ph: null });
    const fleet = (await demoApi.get("/config/nodes")).data;
    const aNode = fleet.find((node) => node.name === "A-Node");
    expect(aNode.ideal_ph).toBeNull();
    expect(aNode.ideal_ph_tolerance).toBeNull();

    // A-Node's fixtures put pH inside its band and temperature outside it.
    resetDemoState();
    const snapshot = (await demoApi.get("/monitoring/live/nodes/A-Node/snapshot")).data;
    expect(snapshot.ph_within_tolerance).toBe(true);
    expect(snapshot.temp_within_tolerance).toBe(false);
  });

  it("generates fresh bounded live readings on each snapshot request", async () => {
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.9)
      .mockReturnValueOnce(0.9);

    const first = (await demoApi.get("/monitoring/live/nodes/A-Node/snapshot")).data;
    const second = (await demoApi.get("/monitoring/live/nodes/A-Node/snapshot")).data;
    random.mockRestore();

    expect(second.ph).not.toBe(first.ph);
    expect(second.temp).not.toBe(first.temp);
    expect([first, second].every((snapshot) => snapshot.ph_within_tolerance)).toBe(
      true,
    );
    expect([first, second].every((snapshot) => !snapshot.temp_within_tolerance)).toBe(
      true,
    );
  });

  it("supports the configure-then-autoconfigure onboarding workflow", async () => {
    await demoApi.patch("/config/nodes/C-Node", {
      network_address: "10.0.0.200:8000",
    });

    const result = (await demoApi.post("/control/nodes/C-Node/autoconfigure")).data;
    const overview = (await demoApi.get("/monitoring/live/nodes/C-Node/sensors")).data;

    expect(result.assigned).toEqual({
      PH: "PH-DEMO-C01",
      RTD1: "RTD-DEMO-C01",
    });
    expect(overview).toMatchObject({
      ph_sn: "PH-DEMO-C01",
      ph_status: "ONLINE",
      rtd1_sn: "RTD-DEMO-C01",
      rtd1_status: "ONLINE",
      detected_devices: [],
      assignment_attention_count: 0,
    });
  });

  it("supports manual assignment and unassignment", async () => {
    const aOverview = (await demoApi.get("/monitoring/live/nodes/A-Node/sensors")).data;
    expect(aOverview.assignment_attention_count).toBe(1);
    expect(aOverview.detected_devices[0]).toMatchObject({
      serial_number: "RTD-DEMO-AVAILABLE",
      available_roles: ["RTD2", "RTD3"],
    });

    const assigned = (
      await demoApi.post("/control/nodes/A-Node/sensor-assignments", {
        serial_number: "RTD-DEMO-AVAILABLE",
        role: "RTD2",
        move_existing: false,
      })
    ).data;
    expect(assigned).toMatchObject({
      node_name: "A-Node",
      role: "RTD2",
      serial_number: "RTD-DEMO-AVAILABLE",
    });

    await demoApi.patch("/config/nodes/A-Node/sensors/RTD2", {
      serial_number: null,
    });
    const releasedOverview = (
      await demoApi.get("/monitoring/live/nodes/A-Node/sensors")
    ).data;
    expect(releasedOverview.assignment_attention_count).toBe(1);
  });

  it("models successful hardware actions and a repeat-flash conflict", async () => {
    const recovery = (await demoApi.post("/control/nodes/A-Node/sensors/RTD1/reset"))
      .data;
    expect(recovery).toMatchObject({
      role: "RTD1",
      serial_number: "RTD-DEMO-A01",
      status: "ONLINE",
      unit: "F",
    });

    await demoApi.post("/control/nodes/A-Node/sensors/RTD1/flash");
    await expect(
      demoApi.post("/control/nodes/A-Node/sensors/RTD1/flash"),
    ).rejects.toMatchObject({
      response: { status: 409, data: { code: "NODE_DEVICE_CONFLICT" } },
    });
  });

  it("creates downloadable CSV and real ZIP payloads", async () => {
    const filesBeforeExport = (await demoApi.get("/backups")).data;
    const exported = (await demoApi.post("/backups/export")).data;
    const filesAfterExport = (await demoApi.get("/backups")).data;
    const repeatedExport = (await demoApi.post("/backups/export")).data;
    const filesAfterRepeatedExport = (await demoApi.get("/backups")).data;
    const csv = (await demoApi.get(`/backups/${exported.file_name}`)).data;
    const archiveResponse = await demoApi.post("/backups/archive", {
      file_names: [exported.file_name],
    });

    expect(exported.file_name).toMatch(/^\d{4}-\d{2}-\d{2}_readings\.csv$/);
    expect(repeatedExport.file_name).toBe(exported.file_name);
    expect(filesAfterExport).toHaveLength(filesBeforeExport.length + 1);
    expect(filesAfterRepeatedExport).toHaveLength(filesAfterExport.length);
    expect(csv).toBeInstanceOf(Blob);
    expect(csv.size).toBeGreaterThan(100);
    expect(archiveResponse.data).toBeInstanceOf(Blob);
    expect(archiveResponse.data.size).toBeGreaterThan(100);
    expect(archiveResponse.headers["content-disposition"]).toContain(
      "node-hub-backups_demo.zip",
    );
  });
});
