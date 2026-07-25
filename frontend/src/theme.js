import { createContext, useEffect, useMemo, useState } from "react";
import { createTheme } from "@mui/material/styles";

const SELECTION_ACCENT = "#868dfb";

const NODE_SERIES_COLORS = [
  "rgba(83, 90, 200, 1)",
  "rgba(233, 149, 146, 1)",
  "rgba(82, 165, 232, 1)",
  "rgba(224, 194, 100, 1)",
];

export const nodeSeriesColor = (nodeName, nodeOrder = []) => {
  const fleetIndex = nodeOrder.indexOf(nodeName);
  if (fleetIndex >= 0) {
    return NODE_SERIES_COLORS[fleetIndex % NODE_SERIES_COLORS.length];
  }

  // Historical data can outlive a renamed or removed fleet entry. Give those
  // rows a deterministic fallback instead of making their color depend on API
  // response order. With this intentionally small palette, the hash fallback
  // can collide with an active node's color; that tradeoff is acceptable for
  // the Hub's fixed three-node fleet.
  const nameHash = [...nodeName].reduce(
    (hash, character) => (hash * 31 + character.codePointAt(0)) >>> 0,
    0,
  );
  return NODE_SERIES_COLORS[nameHash % NODE_SERIES_COLORS.length];
};

// color design tokens export
export const tokens = (mode) => ({
  ...(mode === "dark"
    ? {
        grey: {
          100: "#e0e0e0",
          200: "#c2c2c2",
          300: "#a3a3a3",
          400: "#858585",
          500: "#666666",
          600: "#525252",
          700: "#3d3d3d",
          800: "#292929",
          900: "#141414",
        },
        primary: {
          100: "#d0d1d5",
          200: "#a1a4ab",
          300: "#727681",
          400: "#1F2A40",
          500: "#141b2d",
          600: "#101624",
          700: "#0c101b",
          800: "#080b12",
          900: "#040509",
        },
        greenAccent: {
          100: "#dbf5ee",
          200: "#b7ebde",
          300: "#94e2cd",
          400: "#70d8bd",
          500: "#4cceac",
          600: "#3da58a",
          700: "#2e7c67",
          800: "#1e5245",
          900: "#0f2922",
        },
        redAccent: {
          100: "#f8dcdb",
          200: "#f1b9b7",
          300: "#e99592",
          400: "#e2726e",
          500: "#db4f4a",
          600: "#af3f3b",
          700: "#832f2c",
          800: "#58201e",
          900: "#2c100f",
        },
        blueAccent: {
          100: "#e1e2fe",
          200: "#c3c6fd",
          300: "#a4a9fc",
          400: SELECTION_ACCENT,
          500: "#6870fa",
          600: "#535ac8",
          700: "#3e4396",
          800: "#2a2d64",
          900: "#151632",
        },
        yellowAccent: {
          100: "#fff9db",
          200: "#fff3b7",
          300: "#feee94",
          400: "#fee870",
          500: "#fee24c",
          600: "#cbb63d",
          700: "#98892e",
          800: "#665d1e",
          900: "#332f0f",
        },
        selectionAccent: SELECTION_ACCENT,
      }
    : {
        grey: {
          50: "#141414",
          100: "#292929",
          200: "#3d3d3d",
          300: "#525252",
          400: "#666666",
          500: "#858585",
          600: "#a3a3a3",
          700: "#c2c2c2",
          800: "#e0e0e0",
          900: "#f0f0f0",
        },
        primary: {
          100: "#040509",
          200: "#080b12",
          300: "#0c101b",
          400: "#f2f0f0", // manually changed
          500: "#141b2d",
          600: "#1F2A40",
          700: "#727681",
          800: "#a1a4ab",
          900: "#d0d1d5",
        },
        greenAccent: {
          100: "#0f2922",
          200: "#1e5245",
          300: "#2e7c67",
          400: "#3da58a",
          500: "#4cceac",
          600: "#70d8bd",
          700: "#94e2cd",
          800: "#b7ebde",
          900: "#dbf5ee",
        },
        redAccent: {
          100: "#2c100f",
          200: "#58201e",
          300: "#832f2c",
          400: "#af3f3b",
          500: "#db4f4a",
          600: "#e2726e",
          700: "#e99592",
          800: "#f1b9b7",
          900: "#f8dcdb",
        },
        blueAccent: {
          100: "#151632",
          200: "#2a2d64",
          300: "#3e4396",
          400: "#535ac8",
          500: "#6870fa",
          600: SELECTION_ACCENT,
          700: "#a4a9fc",
          800: "#c3c6fd",
          900: "#e1e2fe",
        },
        yellowAccent: {
          100: "#332f0f",
          200: "#665d1e",
          300: "#98892e",
          400: "#cbb63d",
          500: "#fee24c",
          600: "#fee870",
          700: "#feee94",
          800: "#fff3b7",
          900: "#fff9db",
        },
        selectionAccent: SELECTION_ACCENT,
      }),
});

// mui theme settings
export const themeSettings = (mode) => {
  const colors = tokens(mode);
  return {
    palette: {
      mode: mode,
      ...(mode === "dark"
        ? {
            // palette values for dark mode
            primary: {
              main: colors.primary[500],
            },
            secondary: {
              main: colors.greenAccent[500],
            },
            neutral: {
              dark: colors.grey[700],
              main: colors.grey[500],
              light: colors.grey[100],
            },
            background: {
              default: colors.primary[500],
            },
          }
        : {
            // palette values for light mode
            primary: {
              main: colors.primary[100],
            },
            secondary: {
              main: colors.greenAccent[500],
            },
            neutral: {
              dark: colors.grey[700],
              main: colors.grey[500],
              light: colors.grey[100],
            },
            background: {
              default: "#fcfcfc",
            },
          }),
    },
    // The primary palette doubles as the surface color, so MUI's default
    // primary-colored focus ring disappears into the card the moment a field
    // is clicked. Keep focused fields visibly outlined with the same accent
    // the tabs and card borders use; :not(.Mui-error) lets an invalid
    // field's red outline win.
    components: {
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            "&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline": {
              borderColor: colors.selectionAccent,
            },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            "&.Mui-focused:not(.Mui-error)": {
              color: colors.selectionAccent,
            },
          },
        },
      },
    },
    typography: {
      fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
      fontSize: 12,
      h1: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 40,
      },
      h2: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 32,
      },
      h3: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 24,
      },
      h4: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 20,
      },
      h5: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 16,
      },
      h6: {
        fontFamily: ["Source Sans Pro", "sans-serif"].join(","),
        fontSize: 14,
      },
    },
  };
};

// context for color mode
export const ColorModeContext = createContext({
  toggleColorMode: () => {},
});

const COLOR_MODE_STORAGE_KEY = "node-hub-color-mode";

export const useMode = () => {
  const [mode, setMode] = useState(() => {
    const savedMode = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    return savedMode === "light" ? "light" : "dark";
  });

  useEffect(() => {
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
  }, [mode]);

  const colorMode = useMemo(
    () => ({
      toggleColorMode: () => setMode((prev) => (prev === "light" ? "dark" : "light")),
    }),
    [],
  );

  const theme = useMemo(() => createTheme(themeSettings(mode)), [mode]);
  return [theme, colorMode];
};
