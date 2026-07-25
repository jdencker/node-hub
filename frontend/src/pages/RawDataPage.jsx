import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  useTheme,
} from "@mui/material";
import { tokens } from "../theme";
import { DataGrid, GridToolbar } from "@mui/x-data-grid";
import Header from "../components/Header";
import { getRawReadingHistory } from "../api";
import { formatMeasurement } from "../domain/measurements";
import { useApiData } from "../hooks/useApiData";
import { useNotification } from "../hooks/useNotification";

const RawDataPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const notify = useNotification();
  const [hours, setHours] = useState(24); // Default to 24 hours

  // Changing the interval changes the fetcher, which refetches automatically.
  const fetchHistory = useCallback(() => getRawReadingHistory(hours), [hours]);
  const { data: history, loading, error } = useApiData(fetchHistory);
  const rowData = useMemo(
    () => (history ?? []).map((row, index) => ({ id: index, ...row })),
    [history],
  );

  useEffect(() => {
    if (error) {
      console.error("Error fetching data:", error);
      notify("Failed to load raw readings.", "error");
    }
  }, [error, notify]);

  // Predefined intervals
  const intervals = [4, 8, 12, 24, 36, 48, 72, 96];

  // Columns for DataGrid — rows are sensor-grain readings: the role slot,
  // the device's hardware serial, and the measurement.
  const columns = [
    { field: "node_name", headerName: "Node Name", flex: 1 },
    { field: "role", headerName: "Sensor", flex: 1 },
    { field: "serial_number", headerName: "Serial", flex: 1 },
    { field: "type", headerName: "Type", flex: 1 },
    {
      field: "value",
      headerName: "Reading",
      flex: 1,
      // Each row names its own display unit (the hub's configured °C/°F, or pH).
      renderCell: (params) => formatMeasurement(params.row.value, params.row.unit),
    },
    { field: "timestamp", headerName: "Timestamp", flex: 1.5 },
    { field: "status", headerName: "Status", flex: 1 },
  ];

  // Handle dropdown selection change — the fetcher reacts to `hours`.
  const handleChange = (event) => {
    setHours(event.target.value);
  };

  return (
    <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
      <Header
        title="Raw Data"
        subtitle="Sensor-grain readings collected over the selected interval"
      />
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: "16px",
          mb: "20px",
        }}
      >
        <FormControl variant="outlined" sx={{ minWidth: 200 }}>
          <InputLabel id="hours-select-label">Hours</InputLabel>
          <Select
            labelId="hours-select-label"
            value={hours}
            onChange={handleChange}
            label="Hours"
          >
            {intervals.map((interval) => (
              <MenuItem key={interval} value={interval}>
                Last {interval} hours
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      <Box
        sx={{
          m: "40px 0 0 0",
          height: "75vh",

          "& .MuiDataGrid-root": {
            border: "none",
          },

          "& .MuiDataGrid-cell": {
            borderBottom: "none",
          },

          "& .name-column--cell": {
            color: colors.greenAccent[300],
          },

          "& .MuiDataGrid-columnHeaders": {
            backgroundColor: colors.blueAccent[700],
            borderBottom: "none",
          },

          "& .MuiDataGrid-virtualScroller": {
            backgroundColor: colors.primary[400],
          },

          "& .MuiDataGrid-footerContainer": {
            borderTop: "none",
            backgroundColor: colors.blueAccent[700],
          },

          "& .MuiCheckbox-root": {
            color: `${colors.greenAccent[200]} !important`,
          },

          "& .MuiDataGrid-toolbarContainer .MuiButton-text": {
            color: `${colors.grey[100]} !important`,
          },
        }}
      >
        <DataGrid
          rows={rowData}
          columns={columns}
          loading={loading}
          slots={{ toolbar: GridToolbar }}
        />
      </Box>
    </Box>
  );
};

export default RawDataPage;
