import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const demoMode = mode === "demo";
  const transport = demoMode
    ? new URL("./src/api/demoClient.js", import.meta.url).pathname
    : new URL("./src/api/liveClient.js", import.meta.url).pathname;

  return {
    // Relative assets + hash routing let the static demo work at any host path.
    base: demoMode ? "./" : "/",
    resolve: {
      alias: {
        "@node-hub/api-transport": transport,
      },
    },
    plugins: [react()],
    server: {
      port: 3003,
      open: true,
      // Mirror the nginx container's /api reverse proxy so `npm run dev` behaves
      // exactly like the built image: same-origin /api, prefix stripped. Target
      // is the backend's loopback debug port (see compose.yaml); point the dev UI
      // at another hub with e.g. `NODE_HUB_DEV_API=http://10.0.0.20:8000 npm run dev`
      // (the hub runs no CORS layer — cross-origin direct calls are not a path).
      proxy: {
        "/api": {
          target: process.env.NODE_HUB_DEV_API ?? "http://localhost:8000",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
    build: { outDir: demoMode ? "demo-build" : "build" },
    test: {
      environment: "jsdom",
      environmentOptions: {
        jsdom: { url: "http://localhost:3003" },
      },
      setupFiles: "./src/test/setup.js",
    },
  };
});
