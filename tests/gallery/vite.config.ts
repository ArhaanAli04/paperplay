import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** Lets a page run the saved code of a known concept, which has no export of its own:  import { method } from "….js?method" */
export const methods: Plugin = {
  name: "methods",
  enforce: "pre",
  transform: (code, id) => (id.endsWith(".js?method") ? `${code}\nexport { method };` : undefined),
};

export default defineConfig({ plugins: [react(), methods], build: { rolldownOptions: { input: [page("index.html"), page("visual.html"), page("still.html"), page("night.html")] } } });
