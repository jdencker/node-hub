import { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
  useTheme,
} from "@mui/material";
import { LinkOffOutlined } from "@mui/icons-material";
import { tokens } from "../../theme";

const UnassignSensorButton = ({ sensor, onConfirm }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    setSaving(true);
    try {
      await onConfirm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        onClick={() => setConfirming(true)}
        variant="outlined"
        startIcon={<LinkOffOutlined />}
        sx={{
          color: colors.redAccent[300],
          borderColor: colors.redAccent[500],
          "&:hover": {
            borderColor: colors.redAccent[300],
            backgroundColor: `${colors.redAccent[900]}66`,
          },
        }}
      >
        Unassign Sensor
      </Button>
      <Dialog
        open={confirming}
        onClose={saving ? undefined : () => setConfirming(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle
          sx={{
            backgroundColor: colors.primary[400],
            color: colors.grey[100],
            fontWeight: "bold",
          }}
        >
          Unassign {sensor.name}?
        </DialogTitle>
        <DialogContent
          sx={{
            backgroundColor: colors.primary[500],
            pt: 2.5,
          }}
        >
          <Typography sx={{ color: colors.grey[100] }}>
            Release Sensor <strong>{sensor.serialNumber}</strong> from {sensor.name}?
            Historical readings will be preserved, and the sensor can then be assigned
            elsewhere.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ backgroundColor: colors.primary[400], p: 2 }}>
          <Button
            onClick={() => setConfirming(false)}
            disabled={saving}
            sx={{ color: colors.grey[200] }}
          >
            Cancel
          </Button>
          <Button
            onClick={confirm}
            disabled={saving}
            variant="contained"
            sx={{
              backgroundColor: colors.redAccent[600],
              "&:hover": { backgroundColor: colors.redAccent[700] },
            }}
          >
            {saving ? "Unassigning…" : "Unassign"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default UnassignSensorButton;
