import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { text } from "node:stream/consumers";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

import pkg from "./package.json" with { type: "json" };
import resolveMock from "./dummy-data/resolve.js";

const { version } = pkg;

const DEMO_DIR = fileURLToPath(new URL("./dummy-data/", import.meta.url));

function demoConfigFile(mode, pathname) {
  const page =
    mode === "demo" && pathname?.match(/\/assets\/([\w-]+)\.yml$/)?.[1];
  if (!page) return null;
  const file = `${DEMO_DIR}${page === "config" ? "demo" : `demo-${page}`}.yml`;
  return fs.existsSync(file) ? file : null;
}

function writeVersionPlugin() {
  return {
    name: "write-version",
    apply: "build",
    closeBundle() {
      fs.writeFileSync("dist/VERSION", version);
    },
  };
}

function dummyDataPlugin(mode) {
  const serve = ({ middlewares }) => {
    middlewares.use(async (req, res, next) => {
      const pathname = req.url?.split("?")[0];
      const demoConfig = demoConfigFile(mode, pathname);
      const mock =
        pathname === "/dummy-data" || pathname?.startsWith("/dummy-data/");
      if (!demoConfig && !mock) {
        next();
        return;
      }
      try {
        if (demoConfig) {
          res.end(fs.readFileSync(demoConfig));
          return;
        }
        const body = await text(req);
        const file = resolveMock(req.url, { method: req.method, body });
        res.statusCode = file ? 200 : 404;
        if (file?.endsWith(".css")) res.setHeader("Content-Type", "text/css");
        res.end(file ? fs.readFileSync(file) : "");
      } catch (error) {
        next(error);
      }
    });
  };

  return {
    name: "dummy-data",
    configureServer: serve,
    configurePreviewServer: serve,
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: "",
  build: {
    assetsDir: "resources",
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [
    writeVersionPlugin(),
    dummyDataPlugin(mode),
    vue(),
    VitePWA({
      registerType: "autoUpdate",
      useCredentials: true,
      manifestFilename: "assets/manifest.json",
      manifest: {
        name: "Homer dashboard",
        short_name: "Homer",
        description: "Home Server Dashboard",
        theme_color: "#3367D6",
        start_url: "../",
        scope: "../",
        icons: [
          {
            src: "./icons/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "./icons/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
      workbox: {
        navigateFallback: null,
      },
    }),
  ],
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./node_modules", import.meta.url)),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["tests/**/*.test.js"],
          exclude: ["tests/e2e/**"],
          setupFiles: ["tests/setup.js"],
          restoreMocks: true,
          unstubGlobals: true,
        },
      },
      {
        test: {
          name: "e2e",
          environment: "node",
          include: ["tests/e2e/**/*.test.js"],
          setupFiles: ["tests/e2e/setup.js"],
          hookTimeout: 30000,
        },
      },
    ],
  },
}));
