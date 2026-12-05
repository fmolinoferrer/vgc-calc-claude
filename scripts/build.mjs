// Bundles the server, Smogon's calculator (vendor/) and the MCP SDK into one file, dist/index.js, so the plugin and
// the npm package run with plain `node` and no install step.
import { build } from "esbuild";
import fs from "node:fs";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const source = JSON.parse(fs.readFileSync(new URL("../vendor/smogon-calc/SOURCE.json", import.meta.url), "utf8"));
await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: "dist/index.js",
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    __CALC_SOURCE__: JSON.stringify({ commit: source.commit, committedAt: source.committedAt, subject: source.commitSubject }),
  },
  legalComments: "eof",
  logLevel: "warning",
});
console.log(`dist/index.js built (v${pkg.version}, Smogon calc ${source.commit.slice(0, 7)} of ${source.committedAt.slice(0, 10)})`);
