import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  // WebView2 is evergreen Chromium, so no older syntax is needed.
  build: {
    target: "chrome120",
    // The popup is its own page, so it never loads the dashboard.
    rollupOptions: { input: ["index.html", "quick.html"] },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
    // Lets a test read the stylesheet.
    css: true,
  },
});
