import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import demo from "../../dummy-data/demo.yml?raw";
import bookmarks from "../../dummy-data/linkding/api/bookmarks/index.html?raw";
import { PHONE, base, headerValues, open, serve } from "./helpers.js";

const items = parse(demo).services.flatMap((group) => group.items);
const cardCount = items.length - 1 + JSON.parse(bookmarks).results.length;

const SANITIZED =
  "XSS protection removed potentially unsafe HTML from the message at /dummy-data/message/motd";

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
