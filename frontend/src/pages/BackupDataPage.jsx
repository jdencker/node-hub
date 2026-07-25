import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  useTheme,
  Button,
  Checkbox,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  CircularProgress,
} from "@mui/material";
import { tokens } from "../theme";
import { useApiData } from "../hooks/useApiData";
import { useNotification } from "../hooks/useNotification";
import Header from "../components/Header";
import {
  getBackupDataFileMetadata,
  downloadBackupDataFile,
  downloadBackupArchive,
  exportBackupNow,
  deleteBackupDataFile,
  getApiErrorDetail,
} from "../api";
import {
  Delete as TrashIcon,
  Download as DownloadIcon,
  Archive as ArchiveIcon,
  NoteAddOutlined as ExportIcon,
} from "@mui/icons-material";

// Trigger a browser download for a Blob the API handed back.
const saveBlob = (blob, fileName) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

const BackupDataPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  // Files array from API: [{file_name, last_modified}]
  const fetchFileList = useCallback(() => getBackupDataFileMetadata(), []);
  const {
    data: fileData,
    loading: filesLoading,
    error: filesError,
    refetch: refetchFiles,
  } = useApiData(fetchFileList);
  const files = useMemo(() => fileData ?? [], [fileData]);
  // Multi-select for bulk download, keyed by file_name.
  const [selected, setSelected] = useState(new Set());

  // Dialog state
  const [openDialog, setOpenDialog] = useState(false);
  const [fileToDelete, setFileToDelete] = useState(null);

  const notify = useNotification();

  // Prune selections for files that no longer exist.
  useEffect(() => {
    setSelected(
      (prev) => new Set(files.map((f) => f.file_name).filter((name) => prev.has(name))),
    );
  }, [files]);

  useEffect(() => {
    if (filesError) {
      console.error("Error fetching backup files:", filesError);
      notify("Failed to load the backup file list.", "error");
    }
  }, [filesError, notify]);

  const toggleSelected = (fileName) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fileName)) next.delete(fileName);
      else next.add(fileName);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelected((prev) =>
      prev.size === files.length ? new Set() : new Set(files.map((f) => f.file_name)),
    );
  };

  const handleDownload = async (fileName) => {
    try {
      const fileBlob = await downloadBackupDataFile(fileName);
      saveBlob(new Blob([fileBlob]), fileName);
    } catch (error) {
      console.error("Error downloading file:", error);
      notify(`Failed to download "${fileName}".`, "error");
    }
  };

  // Bulk download: the hub bundles the selection into one zip.
  const handleDownloadSelected = async () => {
    try {
      const { blob, fileName } = await downloadBackupArchive([...selected]);
      saveBlob(new Blob([blob]), fileName);
      notify(`Downloaded ${selected.size} file(s) as a zip.`, "success");
    } catch (error) {
      console.error("Error downloading archive:", error);
      notify("Failed to download the selected files.", "error");
    }
  };

  // Manual counterpart of the hub's nightly export
  const handleExportNow = async () => {
    try {
      const result = await exportBackupNow();
      notify(result.message, result.file_name ? "success" : "info");
      refetchFiles();
    } catch (error) {
      console.error("Error exporting readings:", error);
      notify("Export failed — see hub logs.", "error");
    }
  };

  const handleDeleteClick = (fileName) => {
    setFileToDelete(fileName);
    setOpenDialog(true);
  };

  const handleCancelDelete = () => {
    setFileToDelete(null);
    setOpenDialog(false);
  };

  const confirmDelete = async () => {
    try {
      if (fileToDelete) {
        await deleteBackupDataFile(fileToDelete);
        refetchFiles();
        notify(`File "${fileToDelete}" deleted successfully.`, "success");
      }
    } catch (error) {
      console.error("Error deleting backup file:", error);
      notify(`Failed to delete file "${fileToDelete}".`, "error");
    } finally {
      setFileToDelete(null);
      setOpenDialog(false);
    }
  };

  return (
    <Box sx={{ m: { xs: "12px", sm: "20px" } }}>
      <Header
        title="Backup CSV Data Files"
        subtitle="Daily CSV exports of raw sensor readings, written by the hub just after midnight"
      />
      {/* Toolbar: bulk actions on the current selection + manual export */}
      <Box
        sx={{
          mt: "10px",
          display: "flex",
          flexWrap: "wrap",
          gap: 2,
          alignItems: "center",
        }}
      >
        <Button
          variant="contained"
          startIcon={<ArchiveIcon />}
          disabled={selected.size === 0}
          onClick={handleDownloadSelected}
          sx={{
            backgroundColor: colors.greenAccent[600],
            "&:hover": { backgroundColor: colors.greenAccent[800] },
            "&.Mui-disabled": {
              backgroundColor: colors.grey[700],
              color: colors.grey[500],
            },
          }}
        >
          Download Selected ({selected.size})
        </Button>
        <Button
          variant="contained"
          startIcon={<ExportIcon />}
          onClick={handleExportNow}
          sx={{
            backgroundColor: colors.blueAccent[700],
            "&:hover": { backgroundColor: colors.selectionAccent },
          }}
        >
          Export Today&apos;s Readings
        </Button>
      </Box>
      <Box
        sx={{
          mt: "10px",
          overflowX: "auto",
        }}
      >
        <Table sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  color="secondary"
                  disabled={filesLoading || Boolean(filesError) || files.length === 0}
                  checked={files.length > 0 && selected.size === files.length}
                  indeterminate={selected.size > 0 && selected.size < files.length}
                  onChange={toggleSelectAll}
                  slotProps={{
                    input: { "aria-label": "Select all backup files" },
                  }}
                />
              </TableCell>
              <TableCell>File Name</TableCell>
              <TableCell>Last Modified</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {filesLoading && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1.5,
                      py: "12px",
                    }}
                  >
                    <CircularProgress size={18} aria-hidden="true" />
                    <Typography variant="body1">Loading backup files…</Typography>
                  </Box>
                </TableCell>
              </TableRow>
            )}

            {!filesLoading && filesError && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Box
                    sx={{
                      py: "12px",
                    }}
                  >
                    <Typography
                      variant="body1"
                      role="alert"
                      sx={{ color: colors.redAccent[400], mb: 1 }}
                    >
                      {getApiErrorDetail(
                        filesError,
                        "Failed to load the backup file list.",
                      )}
                    </Typography>
                    <Button variant="outlined" size="small" onClick={refetchFiles}>
                      Try Again
                    </Button>
                  </Box>
                </TableCell>
              </TableRow>
            )}

            {!filesLoading &&
              !filesError &&
              files.map((file) => (
                <TableRow key={file.file_name}>
                  <TableCell padding="checkbox">
                    <Checkbox
                      color="secondary"
                      checked={selected.has(file.file_name)}
                      onChange={() => toggleSelected(file.file_name)}
                      slotProps={{
                        input: { "aria-label": `Select ${file.file_name}` },
                      }}
                    />
                  </TableCell>
                  <TableCell>{file.file_name}</TableCell>
                  <TableCell>{new Date(file.last_modified).toLocaleString()}</TableCell>
                  <TableCell>
                    <Box
                      sx={{
                        display: "flex",
                        gap: 1,
                        flexWrap: "wrap",
                      }}
                    >
                      <Button
                        variant="contained"
                        startIcon={<DownloadIcon />}
                        sx={{
                          backgroundColor: colors.greenAccent[600],
                          "&:hover": { backgroundColor: colors.greenAccent[800] },
                        }}
                        onClick={() => handleDownload(file.file_name)}
                      >
                        Download
                      </Button>
                      <Button
                        variant="contained"
                        startIcon={<TrashIcon />}
                        sx={{
                          backgroundColor: colors.redAccent[500],
                          "&:hover": { backgroundColor: colors.redAccent[700] },
                        }}
                        onClick={() => handleDeleteClick(file.file_name)}
                      >
                        Delete
                      </Button>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}

            {!filesLoading && !filesError && files.length === 0 && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Typography
                    variant="body1"
                    sx={{ color: colors.grey[400], py: "12px" }}
                  >
                    No backup files yet — the hub writes one CSV per day just after
                    midnight, or use &quot;Export Today&apos;s Readings&quot; to create
                    one now.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>
      {/* Delete Confirmation Dialog */}
      <Dialog open={openDialog} onClose={handleCancelDelete}>
        <DialogTitle>Confirm Deletion</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {`Are you sure you want to delete the file "${fileToDelete}"? This action cannot be undone.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            variant="contained"
            onClick={handleCancelDelete}
            sx={{
              backgroundColor: colors.grey[500],
              "&:hover": { backgroundColor: colors.grey[700] },
            }}
          >
            Cancel
          </Button>

          <Button
            variant="contained"
            onClick={confirmDelete}
            autoFocus
            sx={{
              backgroundColor: colors.redAccent[500],
              "&:hover": { backgroundColor: colors.redAccent[700] },
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BackupDataPage;
