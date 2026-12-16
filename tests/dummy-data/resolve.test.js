// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import resolveMock from "../../dummy-data/resolve.js";

const ROOT = fs.realpathSync.native(
  fileURLToPath(new URL("../../dummy-data/", import.meta.url)),
);
const mock = (relative) => path.join(ROOT, relative);

const rpc = (method) =>
  `<?xml version="1.0"?><methodCall><methodName>${method}</methodName></methodCall>`;

describe("resolveMock", () => {
  it.each([
    ["a file", "/dummy-data/adguardhome/control/status"],
    ["a file with a query", "/dummy-data/adguardhome/control/status?limit=5"],
    [
      "a full URL",
      "http://localhost:5173/dummy-data/adguardhome/control/status",
    ],
  ])("serves %s", (_, url) => {
    expect(resolveMock(url)).toBe(mock("adguardhome/control/status"));
  });

  it.each([
    "/dummy-data/linkding/api/bookmarks/",
    "/dummy-data/linkding/api/bookmarks",
  ])("serves the index.html of the folder %s", (url) => {
    expect(resolveMock(url)).toBe(mock("linkding/api/bookmarks/index.html"));
  });

  it("serves an XML-RPC call from the file named after its method", () => {
    expect(
      resolveMock("/dummy-data/rtorrent/RPC2", {
        method: "POST",
        body: rpc("download_list"),
      }),
    ).toBe(mock("rtorrent/RPC2/download_list"));
  });

  it.each([
    ["a path outside the mocks", "/assets/config.yml"],
    ["the mock folder itself", "/dummy-data/"],
    ["the mock folder without a slash", "/dummy-data"],
    ["a missing file", "/dummy-data/adguardhome/control/missing"],
    ["a file with a trailing slash", "/dummy-data/adguardhome/control/status/"],
    ["a folder without an index.html", "/dummy-data/adguardhome/control/"],
    ["the wrong case", "/dummy-data/AdGuardHome/control/status"],
    ["a broken escape", "/dummy-data/adguardhome/control/%E0%A4%A"],
    ["a parent folder", "/dummy-data/../package.json"],
    ["an encoded parent folder", "/dummy-data/..%2fpackage.json"],
    ["an encoded dot-dot", "/dummy-data/%2e%2e%2fpackage.json"],
    ["an encoded absolute path", "/dummy-data/%2Fetc%2Fpasswd"],
  ])("refuses %s", (_, url) => {
    expect(resolveMock(url)).toBe(null);
  });

  it.each([
    ["a GET", { body: rpc("download_list") }],
    ["an unknown method", { method: "POST", body: rpc("system.shutdown") }],
    [
      "a method that leaves the mocks",
      { method: "POST", body: rpc("../../../package.json") },
    ],
  ])("refuses an XML-RPC call with %s", (_, init) => {
    expect(resolveMock("/dummy-data/rtorrent/RPC2", init)).toBe(null);
  });
});
