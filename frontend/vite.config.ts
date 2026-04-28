import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    // Stellar SDK uses global
    global: "globalThis",
  },
  resolve: {
    alias: {
      // Node built-ins needed by stellar-sdk
      buffer: "buffer",
    },
  },
  optimizeDeps: {
    include: ["buffer"],
  },
});
