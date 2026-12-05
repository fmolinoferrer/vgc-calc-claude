#!/usr/bin/env node
/**
 * Pulls Smogon's damage calculator (github.com/smogon/damage-calc, folder calc/) at the newest commit on master,
 * builds it, and copies the build into vendor/smogon-calc/. Smogon's GitHub gets new formats (like Pokémon Champions
 * Regulation M-D) well before the npm package does, so this repo builds from GitHub instead of using npm.
 *
 *   node scripts/update-calc.mjs            update vendor/ if Smogon has a newer commit (prints CHANGED or UNCHANGED)
 *   node scripts/update-calc.mjs --check    only report: exit 0 and print CHANGED <sha> or UNCHANGED <sha>
 *   node scripts/update-calc.mjs --ref <sha|branch>   build a specific commit
 *
 * Needs git and npm. Writes vendor/smogon-calc/{dist/**, LICENSE, SOURCE.json}.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor", "smogon-calc");
const REPO = "https://github.com/smogon/damage-calc";
const args = process.argv.slice(2);
const check = args.includes("--check");
const refIdx = args.indexOf("--ref");
const ref = refIdx >= 0 ? args[refIdx + 1] : "master";
const isWin = process.platform === "win32";

const run = (cmd, a, opts = {}) => execFileSync(cmd, a, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", shell: isWin && cmd === "npm", ...opts }).trim();

const current = fs.existsSync(path.join(VENDOR, "SOURCE.json")) ? JSON.parse(fs.readFileSync(path.join(VENDOR, "SOURCE.json"), "utf8")) : null;
const remote = /^[0-9a-f]{40}$/.test(ref) ? ref : run("git", ["ls-remote", REPO, `refs/heads/${ref}`]).split(/\s+/)[0];
if (!remote) { console.error(`Could not find ${ref} on ${REPO}`); process.exit(1); }

if (current?.commit === remote) { console.log(`UNCHANGED ${remote}`); process.exit(0); }
if (check) { console.log(`CHANGED ${remote}`); process.exit(0); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "damage-calc-"));
try {
  run("git", ["init", "-q", tmp]);
  run("git", ["-C", tmp, "fetch", "-q", "--depth", "1", REPO, remote]);
  run("git", ["-C", tmp, "checkout", "-q", "FETCH_HEAD"]);
  const committedAt = run("git", ["-C", tmp, "log", "-1", "--format=%cI"]);
  const subject = run("git", ["-C", tmp, "log", "-1", "--format=%s"]);
  const calcDir = path.join(tmp, "calc");
  run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", "--loglevel=error"], { cwd: calcDir });
  run("npm", ["exec", "--", "tsc", "-p", "."], { cwd: calcDir });

  fs.rmSync(VENDOR, { recursive: true, force: true });
  const copy = (src, dst) => {
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      const s = path.join(src, e.name), d = path.join(dst, e.name);
      if (e.isDirectory()) { if (e.name !== "test") copy(s, d); }
      else if (/\.(js|d\.ts)$/.test(e.name) && !/\.test\./.test(e.name) && !/\.min\.js$/.test(e.name)) {
        fs.mkdirSync(dst, { recursive: true });
        fs.copyFileSync(s, d);
      }
    }
  };
  copy(path.join(calcDir, "dist"), path.join(VENDOR, "dist"));
  fs.copyFileSync(path.join(tmp, "LICENSE"), path.join(VENDOR, "LICENSE"));
  // the build is CommonJS; this repo is an ES module package
  fs.writeFileSync(path.join(VENDOR, "package.json"), JSON.stringify({ type: "commonjs", private: true }) + "\n");
  const version = JSON.parse(fs.readFileSync(path.join(calcDir, "package.json"), "utf8")).version;
  fs.writeFileSync(path.join(VENDOR, "SOURCE.json"), JSON.stringify({
    repository: REPO, folder: "calc", commit: remote, commitSubject: subject, committedAt, packageVersion: version,
    license: "MIT", builtAt: new Date().toISOString(),
  }, null, 2) + "\n");
  console.log(`CHANGED ${remote} (${committedAt.slice(0, 10)}: ${subject})`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
