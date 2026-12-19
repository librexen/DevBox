import type { UserConfig } from "vite";
import type { InlineConfig } from "vitest";
import react from "@vitejs/plugin-react";
import { ipPreview } from "./tools/ip-preview";

export default {
  plugins: [react(), ipPreview],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true
  },
  test: {
    environment: "jsdom",
    setupFiles: "./vitest.setup.ts",
    globals: true
  }
} satisfies UserConfig & { test: InlineConfig };
