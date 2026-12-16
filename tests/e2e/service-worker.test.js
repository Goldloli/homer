import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DIST, dashboard, open, serve } from "./helpers.js";

describe("service worker", () => {
  let dir, page;
  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "homer-"));
    fs.cpSync(DIST, dir, { recursive: true });
    ({ page } = await open(
      `${await serve({ build: { outDir: dir } })}#minimal`,
    ));
    await page.evaluate(() => navigator.serviceWorker.ready);
  });
  afterAll(async () => {
    await page?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  afterEach(() => page.context().setOffline(false));

  it("opens offline, and loads the page once back online", async () => {
    await page.context().setOffline(true);
    await page.reload();
    await expect.poll(() => page.title()).toBe("Dashboard | Homer");
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: true, cards: 0 });
    await page.context().setOffline(false);
    await expect.poll(() => page.title()).toBe("Homer demo: minimal");
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: false, cards: 2 });
  });

  it("serves a new release on the next load", async () => {
    const sw = fs.readFileSync(`${dir}/sw.js`, "utf8");
    const next = sw.replace(/(url:"index\.html",revision:")\w+/, "$1next");
    expect(next).not.toBe(sw);
    fs.writeFileSync(`${dir}/sw.js`, next);
    const html = fs.readFileSync(`${dir}/index.html`, "utf8");
    fs.writeFileSync(
      `${dir}/index.html`,
      html.replace("<head>", '<head><meta name="release" content="next">'),
    );

    await page.evaluate(async () => {
      const taken = new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve),
      );
      await (await navigator.serviceWorker.ready).update();
      await taken;
    });
    await page.reload({ waitUntil: "networkidle" });

    expect(
      await page.evaluate(() => ({
        release: document.querySelector("meta[name=release]")?.content,
        cards: document.querySelectorAll(".card").length,
      })),
    ).toEqual({ release: "next", cards: 2 });
  });
});
