import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],

  server: {
    strictPort: true,

    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api/, ""),
      },
    },
  },

  test: {
    environment: "jsdom",
    setupFiles: ["tests/setup.ts"],
    globals: true,
    testTimeout: 30000,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
