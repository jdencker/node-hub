import { createContext, useContext } from "react";

// Filled in by NotificationProvider; the default is a no-op so components
// under test can render without a provider.
export const NotificationContext = createContext(() => {});

/**
 * `notify(message, severity)` — show the application snackbar.
 * Severity is one of MUI's Alert severities ("success" | "info" |
 * "warning" | "error").
 */
export const useNotification = () => useContext(NotificationContext);
