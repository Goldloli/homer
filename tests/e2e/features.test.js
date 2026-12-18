import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { base, headerValues, open } from "./helpers.js";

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

  it("switches logos and colours with the theme", async () => {
    const DARK = {
      dark: true,
      logo: "assets/tools/sample2.png",
      background: "rgb(91, 63, 140)",
      quickLink: "rgb(232, 240, 254)",
    };
    const LIGHT = {
      dark: false,
      logo: "assets/tools/sample.png",
      background: "rgb(138, 107, 194)",
      quickLink: "rgb(210, 227, 252)",
    };
    const looks = () =>
      page.evaluate(() => {
        const card = (name) =>
          [...document.querySelectorAll(".card")].find(
            (element) =>
              element.querySelector(".title")?.textContent.trim() === name,
          );
        const bookmark = card("Bookmark");
        const wiki = bookmark.querySelector(".quicklinks a");
        return {
          dark: document.querySelector("#app").classList.contains("dark"),
          logo: bookmark.querySelector("img").getAttribute("src"),
          background: card("Styled card").style.backgroundColor,
          quickLink: wiki.style.backgroundColor,
        };
      });
    const toggle = () => page.click('[aria-label="Toggle dark mode"]');

    expect(await looks()).toEqual(DARK);
    await toggle();
    expect(await looks()).toEqual(LIGHT);
    await toggle();
    await toggle();
    expect(await looks()).toEqual(DARK);
    await page.waitForFunction(() => document.getAnimations().length === 0);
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

  it("doesn't refresh smart cards on a quick return to the tab", async () => {
    const pings = await page.evaluate(() => {
      let hidden = true;
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });
      document.dispatchEvent(new Event("visibilitychange"));

      const nativeFetch = window.fetch.bind(window);
      let calls = 0;
      window.fetch = (...args) => {
        const url = new URL(args[0], window.location.href);
        if (url.pathname === "/dummy-data/ping") calls++;
        return nativeFetch(...args);
      };
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      window.fetch = nativeFetch;
      return calls;
    });

    expect(pings).toBe(0);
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
