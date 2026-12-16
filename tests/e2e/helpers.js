import fs from "node:fs";
import { chromium } from "playwright-core";
import { preview } from "vite";

export const DIST = new URL("../../dist/", import.meta.url);

export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};

const servers = [];
let browser;
export let base;

export async function serve(options) {
  const server = await preview({
    mode: "demo",
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 4173 },
    ...options,
  });
  servers.push(server);
  return server.resolvedUrls.local[0];
}

export async function start() {
  if (!fs.existsSync(new URL("index.html", DIST))) {
    throw new Error("No build to test: run pnpm build first");
  }
  base = await serve();
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
}

export async function stop() {
  await browser?.close();
  await Promise.all(servers.map((server) => server.close()));
}

export async function open(url, options) {
  const page = await browser.newPage(options);
  const { origin } = new URL(url);
  const log = { errors: [], warnings: [], failed: [] };
  const requests = [];
  page.on("request", (request) => requests.push(request));
  page.on("response", (response) => {
    if (response.status() >= 400 && response.url().startsWith(origin)) {
      log.failed.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("console", (message) => {
    if (!message.location().url.startsWith(origin)) return;
    if (message.type() === "error") log.errors.push(message.text());
    if (message.type() === "warning") log.warnings.push(message.text());
  });
  page.on("pageerror", (error) => log.errors.push(error.message));
  await page.goto(url, { waitUntil: "networkidle" });
  page.setDefaultTimeout(5000);
  return { page, log, requests };
}

export const dashboard = (page) =>
  page.evaluate(() => ({
    warning: !!document.querySelector(".offline-message"),
    cards: document.querySelectorAll(".card").length,
  }));

export const headerValues = (requests, path, name) => [
  ...new Set(
    requests
      .filter((request) => new URL(request.url()).pathname === path)
      .map((request) => request.headers()[name] ?? "(none)"),
  ),
];
