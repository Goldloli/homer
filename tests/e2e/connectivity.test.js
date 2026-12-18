import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import minimal from "../../dummy-data/demo-minimal.yml?raw";
import { base, dashboard, open } from "./helpers.js";

const aliveCheck = (url) => url.searchParams.has("t");
const check = (page) =>
  page.evaluate(() => window.dispatchEvent(new Event("online")));

describe("connectivity check", () => {
  let page, requests;
  beforeAll(async () => ({ page, requests } = await open(`${base}#minimal`)));
  afterAll(() => page?.close());
  afterEach(async () => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.context().setOffline(false);
  });

  const state = () => dashboard(page);

  it("warns while the browser is offline, keeping the dashboard", async () => {
    await page.context().setOffline(true);
    await expect.poll(state).toEqual({ warning: true, cards: 2 });
    await page.context().setOffline(false);
    await expect.poll(state).toEqual({ warning: false, cards: 2 });
  });

  it("warns while Homer is unreachable, then rebuilds the cards once it answers", async () => {
    await page.route(aliveCheck, (route) => route.abort());
    await check(page);
    await expect.poll(state).toEqual({ warning: true, cards: 2 });
    await page.evaluate(
      () => (document.querySelector(".card").dataset.old = ""),
    );
    await page.unrouteAll();
    const sent = requests.length;
    await page.click(".retry-button");
    await expect.poll(state).toEqual({ warning: false, cards: 2 });
    expect(await page.locator(".card[data-old]").count()).toBe(0);
    expect(
      requests.slice(sent).filter((request) => request.url().endsWith(".yml")),
    ).toEqual([]);
  });

  it("reloads when an auth proxy redirects the check, keeping the page", async () => {
    await page.route(
      aliveCheck,
      (route) =>
        route.fulfill({ status: 302, headers: { location: "/login" } }),
      { times: 1 },
    );
    await Promise.all([page.waitForEvent("load"), check(page)]);
    await expect.poll(state).toEqual({ warning: false, cards: 2 });
    expect(page.url()).toBe(`${base}#minimal`);
  });

  it("explains a page that couldn't load, and loads it once Homer answers", async () => {
    await page.route(
      (url) => aliveCheck(url) || url.pathname.endsWith(".yml"),
      (route) => route.abort(),
    );
    await page.evaluate(() => (window.location.hash = "features"));
    await expect.poll(state).toEqual({ warning: true, cards: 0 });
    expect(await page.textContent(".message.is-danger")).toContain(
      "Couldn't reach assets/config.yml",
    );
    await page.unrouteAll();
    await page.click(".retry-button");
    await expect.poll(() => page.title()).toBe("Homer demo: features");
    expect(await state()).toMatchObject({ warning: false });
  });
});

describe("connectivity check timers", () => {
  let page;
  let checks = 0;
  beforeAll(async () => {
    ({ page } = await open(`${base}#minimal`));
    await page.clock.install();
    page.on("request", (request) => {
      if (aliveCheck(new URL(request.url()))) checks++;
    });
    await page.reload({ waitUntil: "networkidle" });
  });
  afterAll(() => page?.close());

  const hide = (hidden) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => (hidden ? "hidden" : "visible"),
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);

  it("checks every minute while the tab is visible, and on return once a minute has passed", async () => {
    expect(checks).toBe(1);
    await page.clock.runFor(61000);
    await expect.poll(() => checks).toBe(2);
    await hide(true);
    await page.clock.runFor(180000);
    expect(checks).toBe(2);
    await hide(false);
    await expect.poll(() => checks).toBe(3);
  });

  it("keeps its schedule when the tab is only hidden briefly", async () => {
    const sent = checks;
    await hide(true);
    await page.clock.runFor(20000);
    await hide(false);
    await page.clock.runFor(30000);
    expect(checks).toBe(sent);
    await page.clock.runFor(11000);
    await expect.poll(() => checks).toBe(sent + 1);
  });

  it("gives up on a check after 10 seconds, then checks every 10 seconds until Homer answers", async () => {
    await page.route(aliveCheck, () => {});
    await check(page);
    await page.clock.runFor(10000);
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: true, cards: 2 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.clock.runFor(11000);
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: false, cards: 2 });
  });

  const configure = async (setting) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route("**/assets/minimal.yml", (route) =>
      route.fulfill({ body: `${minimal}connectivityCheck: ${setting}\n` }),
    );
    await page.reload({ waitUntil: "networkidle" });
  };

  it("checks at the interval it's given", async () => {
    await configure("{ updateIntervalMs: 30000 }");
    const sent = checks;
    await page.clock.runFor(31000);
    await expect.poll(() => checks).toBe(sent + 1);
    await page.clock.runFor(30000);
    await expect.poll(() => checks).toBe(sent + 2);
  });

  it("sends no timed checks with an interval of 0, but still recovers by itself", async () => {
    await configure("{ updateIntervalMs: 0 }");
    const sent = checks;
    await page.clock.runFor(180000);
    await hide(true);
    await page.clock.runFor(180000);
    await hide(false);
    expect(checks).toBe(sent);

    await page.route(aliveCheck, (route) => route.abort());
    await check(page);
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: true, cards: 2 });
    await page.unroute(aliveCheck);
    await page.clock.runFor(11000);
    await expect
      .poll(() => dashboard(page))
      .toEqual({ warning: false, cards: 2 });

    const recovered = checks;
    await page.clock.runFor(180000);
    expect(checks).toBe(recovered);
  });

  it.each(["false", "{ enabled: false }"])(
    "sends no checks when turned off with %s",
    async (setting) => {
      const sent = checks;
      await configure(setting);
      await page.clock.runFor(180000);
      await hide(true);
      await hide(false);
      expect(await dashboard(page)).toEqual({ warning: false, cards: 2 });
      expect(checks).toBe(sent);
    },
  );
});
