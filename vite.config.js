import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { phpApiPlugin } from "./scripts/php-api-plugin.mjs";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const githubPages = mode === "github-pages";
  const input = { website: fileURLToPath(new URL("index.html", import.meta.url)) };
  if (!githubPages) input.studio = fileURLToPath(new URL("studio/index.html", import.meta.url));

  return {
    base: githubPages ? "/academy-of-surgical-podiatry/" : "/",
    plugins: [react(), phpApiPlugin()],
    server: { fs: { deny: ["**/.env*", "**/.git/**", "**/.asp-studio-data/**", "**/.asp-newsletter-data/**", "**/asp-newsletter-private/**", "**/asp-*-config.php", "**/tmp/**"] } },
    build: { rollupOptions: { input } },
  };
});
