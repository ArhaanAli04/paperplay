import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({ plugins: [react()], build: { rolldownOptions: { input: [page("index.html"), page("visual.html"), page("looks.html")] } } });
