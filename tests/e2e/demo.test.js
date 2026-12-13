import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { preview } from "vite";
import { parse } from "yaml";
import demo from "../../dummy-data/demo.yml?raw";
import bookmarks from "../../dummy-data/linkding/api/bookmarks/index.html?raw";
import minimal from "../../dummy-data/demo-minimal.yml?raw";

const items = parse(demo).services.flatMap((group) => group.items);
const cardCount = items.length - 1 + JSON.parse(bookmarks).results.length;

const SANITIZED =
  "XSS protection removed potentially unsafe HTML from the message at /dummy-data/message/motd";

const DIST = new URL("../../dist/", import.meta.url);

const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};

const servers = [];
let browser;
let base;

async function serve(options) {
  const server = await preview({
    mode: "demo",
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 4173 },
    ...options,
  });
  servers.push(server);
  return server.resolvedUrls.local[0];
}

beforeAll(async () => {
  if (!fs.existsSync(new URL("index.html", DIST))) {
    throw new Error("No build to test: run pnpm build first");
  }
  base = await serve();
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map((server) => server.close()));
});

async function open(url, options) {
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

const dashboard = (page) =>
  page.evaluate(() => ({
    warning: !!document.querySelector(".offline-message"),
    cards: document.querySelectorAll(".card").length,
  }));
const aliveCheck = (url) => url.searchParams.has("t");
const check = (page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

const headerValues = (requests, path, name) => [
  ...new Set(
    requests
      .filter((request) => new URL(request.url()).pathname === path)
      .map((request) => request.headers()[name] ?? "(none)"),
  ),
];

describe("demo page", () => {
  let page, log, requests;
  beforeAll(async () => ({ page, log, requests } = await open(base)));
  afterAll(() => page?.close());

  it("shows every card of demo.yml, loaded from its mock", async () => {
    const cards = await page.evaluate(() => {
      const title = (element) =>
        element.closest(".card")?.querySelector(".title")?.textContent.trim();
      return {
        count: document.querySelectorAll(".card").length,
        offline: [...document.querySelectorAll(".status")]
          .filter((status) => status.textContent.trim() === "offline")
          .map(title),
        connectionErrors: [
          ...document.querySelectorAll("[title^='Connection error']"),
        ].map(title),
        garbled: [...document.querySelectorAll(".card")]
          .filter((card) =>
            /\b(undefined|null|NaN)\b|\[object /.test(card.innerText),
          )
          .map(title),
        broken: document.querySelectorAll(".component-error").length,
      };
    });

    expect(cards).toEqual({
      count: cardCount,
      offline: [],
      connectionErrors: [],
      garbled: [],
      broken: 0,
    });
  });

  it("renders the page configuration", async () => {
    expect(
      await page.evaluate(() => ({
        title: document.title,
        logo: !!document.querySelector(".first-line .logo img"),
        footer: document.querySelector("footer")?.textContent.trim(),
        links: [...document.querySelectorAll(".navbar-start a")].map(
          (link) =>
            `${link.textContent.trim()}${link.target ? ` (${link.target})` : ""}`,
        ),
        columns: !!document.querySelector(".layout-vertical"),
      })),
    ).toEqual({
      title: "Homer demo",
      logo: true,
      footer: "Homer demo: every card runs on mock data.",
      links: ["Features", "Minimal", "Homer on GitHub (_blank)"],
      columns: true,
    });
  });

  it("maps and sanitizes the remote message", async () => {
    const message = await page.evaluate(() => ({
      className: document.querySelector(".message")?.className,
      title: document.querySelector(".message-header")?.textContent.trim(),
      body: document.querySelector(".message-body")?.innerHTML,
    }));

    expect(message.className).toContain("is-info");
    expect(message.title).toContain("Remote message");
    expect(message.body).toContain("nested");
    expect(message.body).toMatch(/<img [^>]*src="logo.png"/);
    expect(message.body).not.toMatch(/<script|onerror/i);
    expect(await page.evaluate(() => document.title)).toBe("Homer demo");
    expect(
      headerValues(requests, "/dummy-data/message/motd", "x-demo"),
    ).toEqual(["message"]);
  });

  it("logs nothing but the sanitizer warning", () => {
    expect(log).toEqual({
      errors: [],
      warnings: [expect.stringContaining(SANITIZED)],
      failed: [],
    });
  });
});

describe("demo page on a phone", () => {
  let page;
  beforeAll(async () => ({ page } = await open(base, PHONE)));
  afterAll(() => page?.close());

  it("fits the screen, one card per row", async () => {
    expect(
      await page.evaluate(
        (width) => ({
          overflows: document.documentElement.scrollWidth > width,
          narrow: [...document.querySelectorAll(".card")].filter(
            (card) => card.clientWidth < width * 0.8,
          ).length,
        }),
        PHONE.viewport.width,
      ),
    ).toEqual({ overflows: false, narrow: 0 });
  });

  it("opens the navbar links from the menu button", async () => {
    const links = () =>
      page.$$eval(".navbar-start a", (elements) =>
        elements
          .filter((link) => link.checkVisibility())
          .map((link) => link.textContent.trim()),
      );

    expect(await links()).toEqual([]);
    await page.tap(".navbar-brand a");
    await expect
      .poll(links)
      .toEqual(["Features", "Minimal", "Homer on GitHub"]);
  });

  it("keeps the last card clear of the footer", async () => {
    expect(
      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const cards = [...document.querySelectorAll(".card")];
        return (
          document.querySelector("footer").getBoundingClientRect().top -
          Math.max(...cards.map((card) => card.getBoundingClientRect().bottom))
        );
      }),
    ).toBeGreaterThanOrEqual(0);
  });
});

describe("features page", () => {
  let page, log, requests;
  beforeAll(
    async () => ({ page, log, requests } = await open(`${base}#features`)),
  );
  afterAll(() => page?.close());

  it("loads through externalConfig, with its headers", async () => {
    expect(
      await page.evaluate(() => document.querySelector("h1")?.textContent),
    ).toBe("Features");
    expect(
      headerValues(requests, "/dummy-data/external/features.yml", "x-demo"),
    ).toEqual(["external-config"]);
  });

  it("applies the page's defaults, links and message", async () => {
    expect(
      await page.evaluate(() => {
        const app = document.querySelector("#app");
        return {
          title: document.title,
          dark: app.classList.contains("dark"),
          iconWidth: app.classList.contains("fa-width-fixed"),
          list: !document.querySelector(".layout-vertical"),
          links: [...document.querySelectorAll(".navbar-start a")].map((link) =>
            link.textContent.trim(),
          ),
          message: document
            .querySelector(".message-header")
            ?.textContent.trim(),
          messageStyle: document
            .querySelector(".message")
            ?.classList.contains("is-success"),
        };
      }),
    ).toEqual({
      title: "Homer demo: features",
      dark: true,
      iconWidth: true,
      list: true,
      links: ["Home", "Minimal"],
      message: "Static message",
      messageStyle: true,
    });
  });

  it("shows the page icon in the header, with room for its glyph", async () => {
    expect(
      await page.evaluate(() => {
        const icon = document.querySelector(".first-line .logo i");
        const style = getComputedStyle(icon);
        const room =
          icon.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
        return {
          logo: !!document.querySelector(".first-line .logo img"),
          icon: icon.classList.contains("fa-list-check"),
          fits: room >= parseFloat(style.fontSize),
        };
      }),
    ).toEqual({ logo: false, icon: true, fits: true });
  });

  it("styles groups: class, logo, and a group without a header", async () => {
    expect(
      await page.evaluate(() => ({
        groupClass: !!document.querySelector(".highlight-purple"),
        groupLogo: !!document.querySelector("h2 img"),
        groups: [...document.querySelectorAll("h2")]
          .map((heading) => heading.textContent.trim())
          .filter(Boolean),
      })),
    ).toEqual({
      groupClass: true,
      groupLogo: true,
      groups: ["Cards and links", "Smart card options"],
    });
  });

  it("styles cards: logo, tag, quick links, background and class", async () => {
    expect(
      await page.evaluate(() => {
        const card = (name) =>
          [...document.querySelectorAll(".card")].find(
            (element) =>
              element.querySelector(".title")?.textContent.trim() === name,
          );
        const bookmark = card("Bookmark");
        const styled = card("Styled card");
        const wiki = [...bookmark.querySelectorAll("a")].find((link) =>
          link.href.endsWith("/wiki/"),
        );
        return {
          logo: !!bookmark.querySelector("img"),
          tag: bookmark.textContent.includes("app"),
          quickLinks: [...bookmark.querySelectorAll(".quicklinks a")].map(
            (link) => link.textContent.trim(),
          ),
          wikiColor: getComputedStyle(wiki).backgroundColor,
          background: getComputedStyle(styled).backgroundColor,
          stylesheet: getComputedStyle(styled.querySelector(".title")).color,
          noLink: !card("No link").querySelector("a[href]"),
          copyButton: !!card("Copy to clipboard").querySelector("button"),
        };
      }),
    ).toEqual({
      logo: true,
      tag: true,
      quickLinks: ["Wiki", "New"],
      wikiColor: "rgb(232, 240, 254)",
      background: "rgb(91, 63, 140)",
      stylesheet: "rgb(255, 255, 255)",
      noLink: true,
      copyButton: true,
    });
  });

  it("shows the current theme in the ThemeChooser, in the theme's text colour", async () => {
    expect(
      await page.evaluate(() => {
        const select = document.querySelector(".card select");
        const probe = document.createElement("span");
        probe.style.color = "var(--text)";
        document.querySelector("#app").append(probe);
        const text = getComputedStyle(probe).color;
        probe.remove();
        return {
          theme: select.value,
          readable: getComputedStyle(select).color === text,
        };
      }),
    ).toEqual({ theme: "theme-classic", readable: true });
  });

  it("applies smart card options: headers, credentials and hide", async () => {
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll(".card")]
          .filter((card) => card.textContent.includes("Ping"))
          .map((card) => card.querySelector(".status")?.textContent.trim()),
      ),
    ).toEqual(["online", "online"]);
    expect(headerValues(requests, "/dummy-data/ping", "x-demo").sort()).toEqual(
      ["ping", "proxy"],
    );
    expect(
      headerValues(
        requests,
        "/dummy-data/freshrss/api/greader.php/accounts/ClientLogin",
        "x-demo",
      ),
    ).toEqual(["proxy"]);
    expect(
      await page.evaluate(() =>
        [
          ...[...document.querySelectorAll(".card")]
            .find((card) => card.textContent.includes("FreshRSS"))
            .querySelectorAll(".badge"),
        ].map((badge) => badge.getAttribute("title") ?? badge.textContent),
      ),
    ).not.toContainEqual(expect.stringMatching(/subscription/i));
  });

  it("focuses search on the hotkey and finds cards by keyword", async () => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Shift");
    await page.waitForFunction(() => document.activeElement?.id === "search");
    await page.keyboard.type("reddit");
    const found = await page.waitForFunction(() => {
      const titles = [...document.querySelectorAll(".card .title")].map(
        (title) => title.textContent.trim(),
      );
      return !titles.includes("Styled card") && titles;
    });

    expect(await found.jsonValue()).toEqual(["Bookmark", "Search for reddit"]);
  });

  it("logs nothing", () => {
    expect(log).toEqual({ errors: [], warnings: [], failed: [] });
  });
});

describe("minimal page", () => {
  let page, log;
  beforeAll(async () => ({ page, log } = await open(`${base}#minimal`)));
  afterAll(() => page?.close());

  it("hides the header, navbar, footer and inherited message", async () => {
    expect(
      await page.evaluate(() => ({
        title: document.title,
        header: !!document.querySelector(".first-line"),
        navbar: [...document.querySelectorAll("nav.navbar")].some(
          (navbar) => navbar.getClientRects().length > 0,
        ),
        footer: !!document.querySelector("footer")?.offsetParent,
        message: !!document.querySelector(".message"),
        cards: document.querySelectorAll(".card").length,
      })),
    ).toEqual({
      title: "Homer demo: minimal",
      header: false,
      navbar: false,
      footer: false,
      message: false,
      cards: 2,
    });
  });

  it("uses the neon theme with custom colors", async () => {
    expect(
      await page.evaluate(() => {
        const app = document.querySelector("#app");
        return {
          neon: app.classList.contains("theme-neon"),
          link: getComputedStyle(app).getPropertyValue("--link").trim(),
        };
      }),
    ).toEqual({ neon: true, link: expect.stringMatching(/#b5422e|#f08a5d/i) });
  });

  it("logs nothing", () => {
    expect(log).toEqual({ errors: [], warnings: [], failed: [] });
  });
});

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

  it("checks every minute while the tab is visible, and not while it's hidden", async () => {
    expect(checks).toBe(1);
    await page.clock.runFor(61000);
    await expect.poll(() => checks).toBe(2);
    await hide(true);
    await page.clock.runFor(180000);
    expect(checks).toBe(2);
    await hide(false);
    await expect.poll(() => checks).toBe(3);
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

  it("sends no checks when turned off", async () => {
    await page.route("**/assets/minimal.yml", (route) =>
      route.fulfill({ body: `${minimal}connectivityCheck: false\n` }),
    );
    const sent = checks;
    await page.reload({ waitUntil: "networkidle" });
    await page.clock.runFor(180000);
    await hide(true);
    await hide(false);
    expect(await dashboard(page)).toEqual({ warning: false, cards: 2 });
    expect(checks).toBe(sent);
  });
});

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

describe("demo page in a subfolder", () => {
  let page, log, requests, url;
  beforeAll(async () => {
    url = await serve({ base: "/homer/" });
    ({ page, log, requests } = await open(url));
  });
  afterAll(() => page?.close());

  it("loads Homer's files from the subfolder, and every card", async () => {
    const { origin } = new URL(url);
    expect(
      requests
        .map((request) => new URL(request.url()))
        .filter((address) => address.origin === origin)
        .map((address) => address.pathname)
        .filter((pathname) => !/^\/(homer|dummy-data)\//.test(pathname)),
    ).toEqual([]);
    expect(
      await page.evaluate(async () => ({
        cards: document.querySelectorAll(".card").length,
        scope: (await navigator.serviceWorker.ready).scope,
      })),
    ).toEqual({ cards: cardCount, scope: url });
    expect(log).toEqual({
      errors: [],
      warnings: [expect.stringContaining(SANITIZED)],
      failed: [],
    });
  });
});
