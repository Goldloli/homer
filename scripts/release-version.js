import { execFileSync } from "node:child_process";
import fs from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const LS_REMOTE = ["ls-remote", "--tags", "--refs", "origin"];

const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

export function decide({ version, tags, year }) {
  const match = VERSION.exec(version);
  if (!match) {
    throw new Error(`"${version}" is not a version: use YY.M.N`);
  }

  const parts = match.slice(1).map(Number);
  const latest = tags
    .map((tag) => TAG.exec(tag))
    .filter(Boolean)
    .map((tag) => tag.slice(1).map(Number))
    .sort(compare)
    .at(-1);

  const order = latest ? compare(parts, latest) : 1;
  if (order === 0) {
    return { version, release: false };
  }
  if (order < 0) {
    throw new Error(`${version} is older than v${latest.join(".")}`);
  }

  const [major, minor] = parts;
  if (major !== year && major !== year - 1) {
    throw new Error(
      `${version} must start with the year: ${year - 1} or ${year}`,
    );
  }
  if (minor < 1 || minor > 12) {
    throw new Error(`${version} must have the month, 1 to 12, in the middle`);
  }
  return { version, release: true };
}

function main() {
  const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const tags = execFileSync("git", LS_REMOTE, { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("refs/tags/")[1]);

  let result;
  try {
    result = decide({ version, tags, year: new Date().getUTCFullYear() % 100 });
  } catch (error) {
    console.log(`::error title=Version::${error.message}`);
    process.exitCode = 1;
    return;
  }

  let summary = `v${version} is already released.`;
  if (result.release) {
    const action =
      process.env.GITHUB_EVENT_NAME === "pull_request"
        ? "Merging this pull request releases"
        : "Releasing";
    const notes = `.github/release-notes/v${version}.md`;
    summary = fs.existsSync(notes)
      ? `${action} v${version}, with \`${notes}\` above the generated notes.`
      : `${action} v${version}, with generated notes only: there's no \`${notes}\`.`;
  }
  console.log(summary);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `version=${version}\nrelease=${result.release}\n`,
    );
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
