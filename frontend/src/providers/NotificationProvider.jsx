import { useCallback, useState } from "react";
import AppSnackbar from "../components/AppSnackbar";
import { NotificationContext } from "../hooks/useNotification";

const NotificationProvider = ({ children }) => {
  const [notification, setNotification] = useState(null);

  const notify = useCallback((message, severity = "info") => {
    setNotification({ message, severity });
  }, []);

  const handleClose = (_, reason) => {
    if (reason === "clickaway") return;
    setNotification(null);
  };

  return (
    <NotificationContext.Provider value={notify}>
      {children}
      <AppSnackbar notification={notification} onClose={handleClose} />
    </NotificationContext.Provider>
  );
};

export default NotificationProvider;
