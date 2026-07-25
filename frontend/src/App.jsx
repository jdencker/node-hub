import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { Box, CircularProgress, CssBaseline, ThemeProvider } from "@mui/material";
import { ColorModeContext, useMode } from "./theme";
import NotificationProvider from "./providers/NotificationProvider";
import Sidebar from "./layout/Sidebar";
import DemoModeBanner from "./components/DemoModeBanner";
import { isDemoMode } from "./config/runtime";
import ApiDocsRedirect from "./pages/ApiDocsRedirect";
import NotFoundPage from "./pages/NotFoundPage";

// Route-level code splitting: each page (and its heavier dependencies, e.g.
// chart.js or the data grid) loads on first visit instead of in the initial
// bundle.
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const RawDataPage = lazy(() => import("./pages/RawDataPage"));
const BackupDataPage = lazy(() => import("./pages/BackupDataPage"));
const SensorMonitoringPage = lazy(() => import("./pages/SensorMonitoringPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

const PageLoadingFallback = () => (
  <Box
    sx={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      height: "100%",
    }}
  >
    <CircularProgress color="secondary" aria-label="Loading page" />
  </Box>
);

function App() {
  const [theme, colorMode] = useMode();

  return (
    <ColorModeContext.Provider value={colorMode}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <NotificationProvider>
          <div className="app">
            <Sidebar />
            <Box
              sx={{
                minWidth: 0,
                width: "100%",
                height: "100%",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {isDemoMode && <DemoModeBanner />}
              <Box component="main" className="content">
                <Suspense fallback={<PageLoadingFallback />}>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/data/raw-data" element={<RawDataPage />} />
                    <Route path="/data/backup-data" element={<BackupDataPage />} />
                    <Route
                      path="/monitoring/sensors"
                      element={<SensorMonitoringPage />}
                    />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route
                      path="/docs"
                      element={<ApiDocsRedirect destination="/api/docs" />}
                    />
                    <Route
                      path="/redoc"
                      element={<ApiDocsRedirect destination="/api/redoc" />}
                    />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </Box>
            </Box>
          </div>
        </NotificationProvider>
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export default App;
