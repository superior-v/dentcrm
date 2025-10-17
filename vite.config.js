// vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // anything starting with /api will be forwarded to your Express API
      "/api": {
        target: "http://localhost:5174",
        changeOrigin: true,
        // if your API does NOT include the /api prefix, uncomment the next line:
        // rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
