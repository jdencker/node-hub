import { useEffect, useRef, useState } from "react";
import { Box, Button, TextField, Typography, useTheme } from "@mui/material";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import AutoFixHighOutlinedIcon from "@mui/icons-material/AutoFixHighOutlined";
import { tokens } from "../../theme";
import {
  autoconfigureNodeSensors,
  getApiErrorDetail,
  updateNodeConfig,
} from "../../api";
import { formatMeasurementUnit } from "../../domain/measurements";
import { nodeAddressValidationError } from "../../domain/network";
import { buildAutoconfigureSummary } from "../../domain/sensors";
import {
  idealPhValidationError,
  idealTemperatureValidationError,
  targetPatchValue,
  targetValueAsText,
  toleranceValidationError,
} from "../../domain/targets";
import { useNotification } from "../../hooks/useNotification";
import { CONTROL_HEIGHT } from "./controlDimensions";

/**
 * One node's hub-side configuration: a Connection row (the address the hub
 * polls plus autoconfigure) and Target conditions (ideal ± tolerance per
 * measurement). Temperature and pH save independently — they are separate
 * optional settings, and an invalid value in one never blocks the other.
 */
const NodeSettingsCard = ({ node, focusAddress = false }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const notify = useNotification();

  const unit = node.temperature_unit;
  const unitLabel = formatMeasurementUnit(unit);
  const addressInputRef = useRef(null);

  // A "Configure node address" deep link lands with this card's address
  // field focused and centered — the user arrives exactly where they type.
  useEffect(() => {
    if (!focusAddress || !addressInputRef.current) return;
    addressInputRef.current.focus({ preventScroll: true });
    addressInputRef.current.scrollIntoView?.({
      behavior: "smooth",
      block: "center",
    });
  }, [focusAddress]);

  const [address, setAddress] = useState("");
  const [appliedAddress, setAppliedAddress] = useState("");
  const [temp, setTemp] = useState({ ideal: "", tolerance: "" });
  const [appliedTemp, setAppliedTemp] = useState({ ideal: "", tolerance: "" });
  const [ph, setPh] = useState({ ideal: "", tolerance: "" });
  const [appliedPh, setAppliedPh] = useState({ ideal: "", tolerance: "" });

  // Re-seed the editable fields whenever the hub's copy of this node changes
  // (initial load, or a fleet refetch after the display unit switched).
  useEffect(() => {
    const applied = {
      address: node.network_address ?? "",
      temp: {
        ideal: targetValueAsText(node.ideal_temp),
        tolerance: targetValueAsText(node.ideal_temp_tolerance),
      },
      ph: {
        ideal: targetValueAsText(node.ideal_ph),
        tolerance: targetValueAsText(node.ideal_ph_tolerance),
      },
    };
    setAddress(applied.address);
    setAppliedAddress(applied.address);
    setTemp(applied.temp);
    setAppliedTemp(applied.temp);
    setPh(applied.ph);
    setAppliedPh(applied.ph);
  }, [node]);

  const saveAddress = async () => {
    try {
      // Empty means "no address" — the hub stores null, not "".
      const updated = await updateNodeConfig(node.name, {
        network_address: address.trim() || null,
      });
      const saved = updated.network_address ?? "";
      setAddress(saved);
      setAppliedAddress(saved);
      notify(`${node.name} address saved.`, "success");
    } catch (error) {
      notify(
        getApiErrorDetail(error, `Failed to save ${node.name}'s address.`),
        "error",
      );
    }
  };

  // The natural onboarding flow: save the address, then autoconfigure — the
  // hub maps every unmapped device on the node's bus to a free role slot.
  const autoconfigure = async () => {
    try {
      const response = await autoconfigureNodeSensors(node.name);
      const { message, severity } = buildAutoconfigureSummary(node.name, response);
      notify(message, severity);
    } catch (error) {
      notify(
        getApiErrorDetail(
          error,
          `Autoconfigure failed — ${node.name} did not respond.`,
        ),
        "error",
      );
    }
  };

  const saveTarget = async (label, patch, applyResponse) => {
    try {
      const updated = await updateNodeConfig(node.name, patch);
      applyResponse(updated);
      notify(`${node.name} ${label} target saved.`, "success");
    } catch (error) {
      notify(
        getApiErrorDetail(error, `Failed to save ${node.name}'s ${label} target.`),
        "error",
      );
    }
  };

  const saveTemperature = () => {
    const ideal = targetPatchValue(temp.ideal);
    return saveTarget(
      "temperature",
      // A tolerance is meaningless without its ideal — clearing the ideal
      // clears the tolerance with it, matching the hub's own rule.
      {
        ideal_temp: ideal,
        ideal_temp_tolerance: ideal === null ? null : targetPatchValue(temp.tolerance),
      },
      (updated) => {
        const saved = {
          ideal: targetValueAsText(updated.ideal_temp),
          tolerance: targetValueAsText(updated.ideal_temp_tolerance),
        };
        setTemp(saved);
        setAppliedTemp(saved);
      },
    );
  };

  const savePh = () => {
    const ideal = targetPatchValue(ph.ideal);
    return saveTarget(
      "pH",
      {
        ideal_ph: ideal,
        ideal_ph_tolerance: ideal === null ? null : targetPatchValue(ph.tolerance),
      },
      (updated) => {
        const saved = {
          ideal: targetValueAsText(updated.ideal_ph),
          tolerance: targetValueAsText(updated.ideal_ph_tolerance),
        };
        setPh(saved);
        setAppliedPh(saved);
      },
    );
  };

  const addressDirty = address.trim() !== appliedAddress;
  const addressError = nodeAddressValidationError(address);
  const tempDirty =
    temp.ideal.trim() !== appliedTemp.ideal ||
    temp.tolerance.trim() !== appliedTemp.tolerance;
  const phDirty =
    ph.ideal.trim() !== appliedPh.ideal || ph.tolerance.trim() !== appliedPh.tolerance;

  const hasTempIdeal = temp.ideal.trim() !== "";
  const hasPhIdeal = ph.ideal.trim() !== "";
  const tempIdealError = idealTemperatureValidationError(temp.ideal, unit);
  // A blank ideal clears its tolerance on save, so a stale invalid tolerance
  // must not trap the user by disabling that clear operation.
  const tempToleranceError = hasTempIdeal
    ? toleranceValidationError(temp.tolerance)
    : null;
  const phIdealError = idealPhValidationError(ph.ideal);
  const phToleranceError = hasPhIdeal
    ? toleranceValidationError(ph.tolerance, 14)
    : null;

  const sectionLabel = (label) => (
    <Typography
      variant="h6"
      sx={{ color: colors.grey[400], textTransform: "uppercase", letterSpacing: 1 }}
    >
      {label}
    </Typography>
  );

  const saveButton = (disabled, onClick) => (
    <Button
      variant="contained"
      startIcon={<SaveOutlinedIcon />}
      disabled={disabled}
      onClick={onClick}
      sx={{
        width: { xs: "100%", md: "130px" },
        height: CONTROL_HEIGHT,
        backgroundColor: colors.blueAccent[700],
        color: colors.grey[100],
        "&:hover": { backgroundColor: colors.selectionAccent },
        flexShrink: 0,
      }}
    >
      Save
    </Button>
  );

  const row = (children) => (
    <Box
      sx={{
        display: "flex",
        alignItems: { xs: "stretch", md: "flex-start" },
        flexDirection: { xs: "column", md: "row" },
        gap: 2,
      }}
    >
      {children}
    </Box>
  );

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        border: `2px solid ${colors.selectionAccent}`,
        borderRadius: "8px",
        padding: "16px 20px",
        maxWidth: "760px",
        width: "100%",
      }}
    >
      <Typography variant="h4" sx={{ fontWeight: "bold", color: colors.grey[100] }}>
        {node.name}
      </Typography>

      {sectionLabel("Connection")}
      {row(
        <>
          <TextField
            label="Network address"
            variant="outlined"
            placeholder="Example: 10.0.0.50:8000"
            inputRef={addressInputRef}
            value={address}
            error={addressError !== null}
            helperText={addressError ?? ""}
            onChange={(event) => setAddress(event.target.value)}
            sx={{ flexGrow: 1, width: { xs: "100%", md: "auto" } }}
          />
          {saveButton(!addressDirty || addressError !== null, saveAddress)}
          {/* Enabled once the shown address is saved — save first, then map. */}
          <Button
            variant="contained"
            startIcon={<AutoFixHighOutlinedIcon />}
            disabled={appliedAddress === "" || addressDirty}
            onClick={autoconfigure}
            sx={{
              width: { xs: "100%", md: "180px" },
              height: CONTROL_HEIGHT,
              backgroundColor: colors.greenAccent[600],
              color: colors.grey[100],
              "&:hover": { backgroundColor: colors.greenAccent[700] },
              "&.Mui-disabled": {
                backgroundColor: colors.grey[700],
                color: colors.grey[500],
              },
              flexShrink: 0,
            }}
          >
            Autoconfigure
          </Button>
        </>,
      )}

      {sectionLabel("Target conditions")}
      {row(
        <>
          <TextField
            label={`Ideal temperature (${unitLabel})`}
            type="text"
            value={temp.ideal}
            error={tempIdealError !== null}
            helperText={tempIdealError ?? ""}
            onChange={(event) =>
              setTemp((prev) => ({ ...prev, ideal: event.target.value }))
            }
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
            sx={{ flexGrow: 1, width: { xs: "100%", md: "auto" } }}
          />
          <TextField
            label={`Tolerance (±${unitLabel})`}
            type="text"
            value={temp.tolerance}
            // A tolerance is a distance from the ideal — without an ideal
            // there is nothing to measure from.
            disabled={!hasTempIdeal}
            error={tempToleranceError !== null}
            helperText={tempToleranceError ?? ""}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
            onChange={(event) =>
              setTemp((prev) => ({ ...prev, tolerance: event.target.value }))
            }
            sx={{ flexGrow: 1, width: { xs: "100%", md: "auto" } }}
          />
          {saveButton(
            !tempDirty || tempIdealError !== null || tempToleranceError !== null,
            saveTemperature,
          )}
        </>,
      )}
      {row(
        <>
          <TextField
            label="Ideal pH"
            type="text"
            value={ph.ideal}
            error={phIdealError !== null}
            helperText={phIdealError ?? ""}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
            onChange={(event) =>
              setPh((prev) => ({ ...prev, ideal: event.target.value }))
            }
            sx={{ flexGrow: 1, width: { xs: "100%", md: "auto" } }}
          />
          <TextField
            label="Tolerance (±)"
            type="text"
            value={ph.tolerance}
            disabled={!hasPhIdeal}
            error={phToleranceError !== null}
            helperText={phToleranceError ?? ""}
            slotProps={{ htmlInput: { inputMode: "decimal" } }}
            onChange={(event) =>
              setPh((prev) => ({ ...prev, tolerance: event.target.value }))
            }
            sx={{ flexGrow: 1, width: { xs: "100%", md: "auto" } }}
          />
          {saveButton(
            !phDirty || phIdealError !== null || phToleranceError !== null,
            savePh,
          )}
        </>,
      )}
    </Box>
  );
};

export default NodeSettingsCard;
