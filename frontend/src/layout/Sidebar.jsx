import { useContext, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  BackupTableOutlined,
  ChevronLeftOutlined,
  DarkModeOutlined,
  HomeOutlined,
  HubOutlined,
  LightModeOutlined,
  TableChartOutlined,
  TroubleshootOutlined,
  TuneOutlined,
} from "@mui/icons-material";
import { ColorModeContext, tokens } from "../theme";

const EXPANDED_WIDTH = 248;
const COLLAPSED_WIDTH = 72;

const NAVIGATION_SECTIONS = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", to: "/", icon: HomeOutlined }],
  },
  {
    label: "Data",
    items: [
      { label: "Raw Data", to: "/data/raw-data", icon: TableChartOutlined },
      {
        label: "Backup CSV Files",
        to: "/data/backup-data",
        icon: BackupTableOutlined,
      },
    ],
  },
  {
    label: "Monitor",
    items: [
      {
        label: "Sensor Configuration",
        to: "/monitoring/sensors",
        icon: TroubleshootOutlined,
      },
    ],
  },
  {
    label: "System",
    items: [{ label: "Settings", to: "/settings", icon: TuneOutlined }],
  },
];

const NavigationItem = ({ item, collapsed }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const location = useLocation();
  const active = location.pathname === item.to;
  const Icon = item.icon;

  return (
    <Tooltip
      title={collapsed ? item.label : ""}
      placement="right"
      arrow
      disableHoverListener={!collapsed}
    >
      <ListItemButton
        component={Link}
        to={item.to}
        selected={active}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        sx={{
          minHeight: 44,
          mx: 1,
          mb: 0.5,
          px: collapsed ? 1.5 : 2,
          justifyContent: collapsed ? "center" : "flex-start",
          borderLeft: `3px solid ${active ? colors.greenAccent[400] : "transparent"}`,
          borderRadius: "0 6px 6px 0",
          color: active ? colors.grey[100] : colors.grey[300],
          "&.Mui-selected": {
            backgroundColor: `${colors.blueAccent[800]}80`,
          },
          "&.Mui-selected:hover": {
            backgroundColor: `${colors.blueAccent[800]}b3`,
          },
          "&:hover": {
            backgroundColor: `${colors.grey[700]}80`,
            color: colors.grey[100],
          },
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: collapsed ? 0 : 38,
            justifyContent: "center",
            color: active ? colors.greenAccent[400] : "inherit",
          }}
        >
          <Icon fontSize="small" />
        </ListItemIcon>
        {!collapsed && <ListItemText primary={item.label} />}
      </ListItemButton>
    </Tooltip>
  );
};

const Sidebar = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const colorMode = useContext(ColorModeContext);
  const compactViewport = useMediaQuery(theme.breakpoints.down("md"));
  const [collapsed, setCollapsed] = useState(compactViewport);

  useEffect(() => {
    if (compactViewport) setCollapsed(true);
  }, [compactViewport]);

  const switchThemeLabel =
    theme.palette.mode === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";

  return (
    <Box
      component="nav"
      aria-label="Primary navigation"
      sx={{
        width: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
        minWidth: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
        height: "100vh",
        position: "sticky",
        top: 0,
        display: "flex",
        flexDirection: "column",
        overflowX: "hidden",
        backgroundColor: colors.primary[400],
        borderRight: `1px solid ${colors.grey[700]}`,
        transition: theme.transitions.create(["width", "min-width"], {
          duration: theme.transitions.duration.shorter,
        }),
      }}
    >
      <Box
        sx={{
          height: 72,
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          px: collapsed ? 1 : 2,
        }}
      >
        {collapsed ? (
          <Tooltip title="Expand Navigation" placement="right" arrow>
            <IconButton
              onClick={() => setCollapsed(false)}
              aria-label="Expand navigation"
              sx={{ color: colors.greenAccent[400] }}
            >
              <HubOutlined sx={{ fontSize: 34 }} />
            </IconButton>
          </Tooltip>
        ) : (
          <>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                minWidth: 0,
              }}
            >
              <HubOutlined sx={{ fontSize: 34, color: colors.greenAccent[400] }} />
              <Typography
                variant="h4"
                noWrap
                sx={{ color: colors.grey[100], fontWeight: "bold" }}
              >
                Node Hub
              </Typography>
            </Box>
            <IconButton
              onClick={() => setCollapsed(true)}
              aria-label="Collapse navigation"
              sx={{ color: colors.grey[300] }}
            >
              <ChevronLeftOutlined />
            </IconButton>
          </>
        )}
      </Box>
      <Divider sx={{ borderColor: colors.grey[700] }} />
      <Box
        sx={{
          flexGrow: 1,
          overflow: "auto",
          py: 1,
        }}
      >
        {NAVIGATION_SECTIONS.map((section) => (
          <List
            key={section.label}
            disablePadding
            subheader={
              collapsed ? null : (
                <ListSubheader
                  disableSticky
                  component="div"
                  sx={{
                    backgroundColor: "transparent",
                    color: colors.grey[400],
                    fontSize: "0.7rem",
                    fontWeight: "bold",
                    lineHeight: "32px",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {section.label}
                </ListSubheader>
              )
            }
          >
            {section.items.map((item) => (
              <NavigationItem key={item.to} item={item} collapsed={collapsed} />
            ))}
          </List>
        ))}
      </Box>
      <Divider sx={{ borderColor: colors.grey[700] }} />
      <Tooltip
        title={collapsed ? switchThemeLabel : ""}
        placement="right"
        arrow
        disableHoverListener={!collapsed}
      >
        <ListItemButton
          onClick={colorMode.toggleColorMode}
          aria-label={switchThemeLabel}
          sx={{
            height: 56,
            minHeight: 56,
            flex: "0 0 56px",
            px: collapsed ? 1.5 : 2,
            justifyContent: collapsed ? "center" : "flex-start",
            color: colors.grey[300],
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: collapsed ? 0 : 38,
              justifyContent: "center",
              color: "inherit",
            }}
          >
            {theme.palette.mode === "dark" ? (
              <LightModeOutlined fontSize="small" />
            ) : (
              <DarkModeOutlined fontSize="small" />
            )}
          </ListItemIcon>
          {!collapsed && (
            <ListItemText
              primary={theme.palette.mode === "dark" ? "Light Mode" : "Dark Mode"}
            />
          )}
        </ListItemButton>
      </Tooltip>
    </Box>
  );
};

export default Sidebar;
