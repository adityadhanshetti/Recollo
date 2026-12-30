import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { countDownloads } from "./api/downloads";
import { defineConfig, type Plugin } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The demo is Recollo's own interface. Only the module that talks to Rust is replaced by one that lives in the page. */
const demoBackend: Plugin = {
  name: "recollo-demo-backend",
  enforce: "pre",
  resolveId: (source) => (/(^|\/)services\/backend$/.test(source) || source === "./backend" ? here("./src/demo/backend.ts") : null),
};

/** Link previews need a full address. Vercel gives the site's own at build time; elsewhere, set SITE_URL. */
const site = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
const shareAddress: Plugin = {
  name: "recollo-share-address",
  transformIndexHtml: (html) => (site ? html.replace('content="./media/share.jpg"', `content="${new URL("/media/share.jpg", site)}"`) : html),
};

export default defineConfig({
  plugins: [demoBackend, shareAddress, react(), tailwindcss()],
  // The number to show until the current one arrives, or where there is no /api, as in development.
  define: { __DOWNLOADS__: JSON.stringify(await countDownloads().catch(() => null)) },
  // Relative addresses work on a domain of its own and under a path such as GitHub Pages.
  base: "./",
  server: { port: 4180, strictPort: true, fs: { allow: [here("..")] } },
  preview: { port: 4181, strictPort: true },
  resolve: {
    alias: { "@": here("./src") },
    dedupe: ["react", "react-dom", "zustand", "lucide-react", "lowlight", "@tanstack/react-virtual"],
  },
  // Every page, so that the dev server never reloads one in the middle of a recording.
  optimizeDeps: { entries: ["index.html", "popup.html", "window.html", "film.html"] },
  // These know light-dark(). For older ones it would be rewritten in a way that ignores the theme the demo sets.
  build: { target: "es2022", cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"], rollupOptions: { input: ["index.html", "popup.html", "window.html"] } },
});
