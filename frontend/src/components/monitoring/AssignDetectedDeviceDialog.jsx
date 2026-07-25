import { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
  useTheme,
} from "@mui/material";
import { assignNodeSensor, getApiErrorDetail } from "../../api";
import { useNotification } from "../../hooks/useNotification";
import { tokens } from "../../theme";

const AssignDetectedDeviceDialog = ({ nodeName, device, onClose, onAssigned }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const notify = useNotification();
  const [role, setRole] = useState("");
  const [saving, setSaving] = useState(false);
  const isMove = Boolean(device?.assignment);

  useEffect(() => {
    setRole(device?.availableRoles[0] ?? "");
  }, [device]);

  if (!device) {
    return null;
  }

  const submit = async () => {
    setSaving(true);
    try {
      const response = await assignNodeSensor(
        nodeName,
        device.serialNumber,
        role,
        isMove,
      );
      notify(
        response.moved_from_node
          ? `Moved ${response.serial_number} from ${response.moved_from_node} / ${response.moved_from_role} to ${response.node_name} / ${response.role}.`
          : `Assigned ${response.serial_number} to ${response.node_name} / ${response.role}.`,
        "success",
      );
      await onAssigned();
      onClose();
    } catch (error) {
      notify(
        getApiErrorDetail(error, `Could not assign ${device.serialNumber}.`),
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle
        sx={{
          backgroundColor: colors.primary[400],
          color: colors.grey[100],
          fontWeight: "bold",
        }}
      >
        {isMove ? "Move sensor assignment" : "Assign detected sensor"}
      </DialogTitle>
      <DialogContent
        sx={{
          backgroundColor: colors.primary[500],
          color: colors.grey[100],
          pt: 2.5,
        }}
      >
        <Typography sx={{ mb: 2 }}>
          <strong>{device.serialNumber}</strong> is currently detected on {nodeName}.
        </Typography>
        {isMove && (
          <Typography sx={{ mb: 2, color: colors.yellowAccent[300] }}>
            Its assignment to {device.assignment.nodeName} / {device.assignment.role}{" "}
            will be released atomically. Historical readings will be preserved.
          </Typography>
        )}
        <FormControl fullWidth>
          <InputLabel id="detected-device-role-label">Destination role</InputLabel>
          <Select
            labelId="detected-device-role-label"
            label="Destination role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            {device.availableRoles.map((availableRole) => (
              <MenuItem key={availableRole} value={availableRole}>
                {availableRole}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </DialogContent>
      <DialogActions sx={{ backgroundColor: colors.primary[400], p: 2 }}>
        <Button onClick={onClose} disabled={saving} sx={{ color: colors.grey[200] }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={submit}
          disabled={saving || !role}
          sx={{
            backgroundColor: colors.yellowAccent[700],
            "&:hover": { backgroundColor: colors.yellowAccent[800] },
          }}
        >
          {saving ? "Saving…" : isMove ? "Move Assignment" : "Assign Sensor"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AssignDetectedDeviceDialog;
