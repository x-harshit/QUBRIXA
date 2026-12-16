import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const apiPort = process.env.API_PORT || "8787";

function relativePublicCssUrls(): Plugin {
  return {
    name: "relative-public-css-urls",
    apply: "build",
    generateBundle(_options, bundle) {
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === "asset" && fileName.endsWith(".css") && typeof chunk.source === "string") {
          chunk.source = chunk.source.replace(
            /url\((['"]?)\/assets\//g,
            "url($1./"
          );
        }
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), relativePublicCssUrls()],
  server: {
    port: 5173,
    hmr: process.env.DISABLE_HMR !== "true",
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
  },
});
