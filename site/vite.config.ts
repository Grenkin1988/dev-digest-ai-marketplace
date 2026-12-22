import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A relative base works under https://<owner>.github.io/<any-repo-name>/; routing is hash-based.
export default defineConfig({ base: "./", plugins: [react()] });
