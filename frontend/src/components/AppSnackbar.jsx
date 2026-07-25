import { Snackbar, Alert } from "@mui/material";

// THE application snackbar — rendered once near the root by
// NotificationProvider; pages raise it through useNotification().
const AppSnackbar = ({ notification, onClose }) => (
  <Snackbar
    open={notification != null}
    autoHideDuration={5000}
    onClose={onClose}
    anchorOrigin={{ vertical: "top", horizontal: "center" }}
  >
    <Alert
      onClose={onClose}
      severity={notification?.severity ?? "info"}
      sx={{ width: "100%", fontSize: "1rem" }}
    >
      {notification?.message}
    </Alert>
  </Snackbar>
);

export default AppSnackbar;
