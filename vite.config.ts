import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves the site under /<repository name>/.
export default defineConfig({ base: "/deokji-wall/", plugins: [react()] });
