import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { worker } from "../sandbox/browser/build.ts";
import { agentsAddress } from "./agents-address.ts";
import { firstVisualFiles, offlineFiles } from "./first-visuals.ts";

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  plugins: [react(), agentsAddress(), firstVisualFiles(), offlineFiles()],
  worker,
  build: {
    // A file inside a file would need a looser rule for fonts and pictures in _headers
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: { index: here("index.html"), sw: here("src/offline/sw.ts") },
      // The service worker needs a fixed name at the top, or it can't look after every page
      output: { entryFileNames: ({ name }) => (name === "sw" ? "sw.js" : "assets/[name]-[hash].js") },
    },
  },
});
