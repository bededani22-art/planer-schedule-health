import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the built site run from any folder or a GitHub Pages sub-path.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
