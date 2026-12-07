import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { buildManifest, type Browser } from "./manifest.config";

const browser: Browser = process.env.BROWSER === "firefox" ? "firefox" : "chrome";

const manifestPlugin = (): Plugin => ({
  name: "emit-manifest",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "manifest.json",
      source: JSON.stringify(buildManifest(browser), null, 2),
    });
  },
});

// Content scripts can't be ES modules: bundle everything into a single IIFE.
export default defineConfig({
  plugins: [react(), manifestPlugin()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: `dist/${browser}`,
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: "src/content.tsx",
      formats: ["iife"],
      name: "AlgoExtension",
      fileName: () => "content.js",
    },
  },
});
