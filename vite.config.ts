import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri expects a fixed dev port and must not clear its own console output.
// Vite must not watch src-tauri: Cargo writes build files under src-tauri/target
// while they're still locked, and on Windows watching them crashes with EBUSY.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: { rollupOptions: { input: ["index.html", "widget.html"] }, target: "chrome120", sourcemap: false, chunkSizeWarningLimit: 1500 },
});
