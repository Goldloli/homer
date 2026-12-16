import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { base, open } from "./helpers.js";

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
