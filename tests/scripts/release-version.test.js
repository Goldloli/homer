import { describe, expect, it } from "vitest";
import { decide } from "../../scripts/release-version.js";

const year = 26;

describe("decide", () => {
  it.each([
    ["a newer patch", "26.12.2", ["v26.12.1"]],
    ["a newer month", "26.12.0", ["v26.11.4"]],
    ["last year's line", "25.12.9", ["v25.12.8"]],
    ["no tags yet", "26.1.0", []],
    ["a newer version than a padded tag", "26.9.0", ["v26.08.3"]],
  ])("releases %s", (_, version, tags) => {
    expect(decide({ version, tags, year })).toEqual({ version, release: true });
  });

  it("releases a new year", () => {
    expect(decide({ version: "27.1.0", tags: ["v26.12.1"], year: 27 })).toEqual(
      { version: "27.1.0", release: true },
    );
  });

  it.each([
    ["the latest tag", "26.12.1", ["v26.8.1", "v26.12.1", "v26.11.4"]],
    ["a padded tag", "26.8.3", ["v26.08.3"]],
    [
      "tags that aren't versions",
      "26.12.1",
      ["v26.12.1", "v26.12.2-rc.1", "latest"],
    ],
  ])("doesn't release %s", (_, version, tags) => {
    expect(decide({ version, tags, year })).toEqual({
      version,
      release: false,
    });
  });

  it.each([
    ["an older version", "26.11.9", ["v26.12.1"], /older than v26\.12\.1/],
    ["a leading zero", "26.012.2", ["v26.12.1"], /not a version/],
    ["a prerelease", "26.12.2-rc.1", ["v26.12.1"], /not a version/],
    ["four parts", "26.12.2.1", ["v26.12.1"], /not a version/],
    ["a v prefix", "v26.12.2", ["v26.12.1"], /not a version/],
    ["month 13", "26.13.1", ["v26.12.1"], /month/],
    ["month 0", "26.0.1", [], /month/],
    ["a far-future year", "62.12.1", ["v26.12.1"], /year: 25 or 26/],
    ["an old year", "24.12.1", [], /year: 25 or 26/],
  ])("rejects %s", (_, version, tags, message) => {
    expect(() => decide({ version, tags, year })).toThrow(message);
  });
});
