import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, Typography, useTheme } from "@mui/material";
import { tokens } from "../../theme";
import { getAppSettings, getNodes, updateAppSettings } from "../../api";
import { useApiData } from "../../hooks/useApiData";
import { useNotification } from "../../hooks/useNotification";
import NodeSettingsCard from "./NodeSettingsCard";
import SelectSettingCard from "./SelectSettingCard";

// Hub-wide temperature display unit (the API converts every reading it serves).
const TEMPERATURE_UNIT_CHOICES = [
  { value: "F", label: "Fahrenheit (°F)" },
  { value: "C", label: "Celsius (°C)" },
];

/**
 * Per-node hub configuration plus the temperature unit it is entered in.
 * The unit lives here, next to the ideal-temperature fields it governs:
 * applying it refetches the fleet, so every target below re-renders in the
 * new unit immediately.
 */
const FleetSettings = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const notify = useNotification();

  const [temperatureUnit, setTemperatureUnit] = useState("");
  const [appliedTemperatureUnit, setAppliedTemperatureUnit] = useState("");

  // "Configure node address" deep links arrive as ?node=<name>: a one-shot
  // directive to focus that node's address field. Captured once, then
  // removed from the URL so a later tab switch doesn't re-trigger it.
  const [searchParams, setSearchParams] = useSearchParams();
  const [focusNodeName] = useState(() => searchParams.get("node"));

  useEffect(() => {
    if (!searchParams.has("node")) return;
    const cleaned = new URLSearchParams(searchParams);
    cleaned.delete("node");
    setSearchParams(cleaned, { replace: true });
  }, [searchParams, setSearchParams]);

  const fetchAppSettings = useCallback(() => getAppSettings(), []);
  const { data: appSettings, error: appSettingsError } = useApiData(fetchAppSettings);
  const fetchFleet = useCallback(() => getNodes(), []);
  const {
    data: fleet,
    error: fleetError,
    refetch: refetchFleet,
  } = useApiData(fetchFleet);

  useEffect(() => {
    if (!appSettings) return;
    setTemperatureUnit(appSettings.temperature_unit);
    setAppliedTemperatureUnit(appSettings.temperature_unit);
  }, [appSettings]);

  useEffect(() => {
    if (appSettingsError) notify("Failed to load the temperature unit.", "error");
    if (fleetError) notify("Failed to load the fleet.", "error");
  }, [appSettingsError, fleetError, notify]);

  const applyTemperatureUnit = async () => {
    try {
      const updated = await updateAppSettings({ temperature_unit: temperatureUnit });
      setTemperatureUnit(updated.temperature_unit);
      setAppliedTemperatureUnit(updated.temperature_unit);
      // The node cards below hold temperatures in the old unit — refetch so
      // every ideal and tolerance re-renders converted.
      await refetchFleet();
      notify(
        `Temperatures now display in °${updated.temperature_unit} across the dashboard.`,
        "success",
      );
    } catch {
      notify("Failed to update the temperature unit.", "error");
    }
  };

  const sortedFleet = useMemo(
    () => [...(fleet ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [fleet],
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <SelectSettingCard
        title="Temperature Unit"
        description="The unit every temperature is displayed in — dashboard, charts, raw
          data, and the ideal targets below. The hub converts stored readings on the
          way out, so history follows the new unit immediately."
        selectLabel="Unit"
        choices={TEMPERATURE_UNIT_CHOICES}
        value={temperatureUnit}
        appliedValue={appliedTemperatureUnit}
        onChange={setTemperatureUnit}
        onApply={applyTemperatureUnit}
      />

      <Typography variant="body1" sx={{ color: colors.grey[300], maxWidth: "760px" }}>
        <strong>Connection</strong> is the IPv4:port the hub polls each node at (e.g.{" "}
        <code>10.0.0.50:8000</code>) — the node never learns this. After saving an
        address, <strong>Autoconfigure</strong> maps every unmapped device on the
        node&apos;s bus to a free role slot (PH → PH, RTD → first free RTD1-3).{" "}
        <strong>Target conditions</strong> set the temperature and pH each tank should
        hold and how far a reading may drift (±) before it counts as out of tolerance.
        Leave a target blank to track the reading without a verdict.
      </Typography>

      {sortedFleet.map((node) => (
        <NodeSettingsCard
          key={node.name}
          node={node}
          focusAddress={node.name === focusNodeName}
        />
      ))}
    </Box>
  );
};

export default FleetSettings;
