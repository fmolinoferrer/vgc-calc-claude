// node scripts/bump.mjs patch|minor|major: bumps the version in package.json, the plugin and the marketplace together.
import fs from "node:fs";

const kind = process.argv[2] ?? "patch";
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const write = (f, j) => fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");
const pkg = read("package.json");
const [ma, mi, pa] = pkg.version.split(".").map(Number);
const next = kind === "major" ? `${ma + 1}.0.0` : kind === "minor" ? `${ma}.${mi + 1}.0` : `${ma}.${mi}.${pa + 1}`;
pkg.version = next; write("package.json", pkg);
const lock = fs.existsSync("package-lock.json") ? read("package-lock.json") : null;
if (lock) { lock.version = next; if (lock.packages?.[""]) lock.packages[""].version = next; write("package-lock.json", lock); }
const plugin = read(".claude-plugin/plugin.json"); plugin.version = next; write(".claude-plugin/plugin.json", plugin);
const market = read(".claude-plugin/marketplace.json");
market.metadata.version = next; market.plugins[0].version = next; write(".claude-plugin/marketplace.json", market);
console.log(next);
