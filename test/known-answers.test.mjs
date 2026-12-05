// Known answers, checked by hand against the game rules. The daily update only publishes a new Smogon calculator
// when all of these still hold; if Smogon changes a mechanic on purpose, update the numbers here with the source.
// Runs the bundled server (dist/index.js) as a real MCP client would.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

let client;
before(async () => {
  client = new Client({ name: "known-answers", version: "1" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ["dist/index.js"] }));
});
after(async () => { await client?.close(); });
const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content[0].text;
  return r.isError ? { error: text } : JSON.parse(text);
};

const HEATRAN = { species: "Heatran", nature: "Bold", item: "Shuca Berry", stat_points: { hp: 31, def: 5 } };
const BASCULEGION = (nature) => ({ species: "Basculegion", nature, item: "Choice Band", ability: "Swift Swim", stat_points: { atk: 32 } });
const FROSLASS = { paste: "Froslass @ Froslassite\nAbility: Cursed Body\nLevel: 50\nEVs: 17 HP / 11 SpA / 32 SpD / 6 Spe\nModest Nature\n- Blizzard\n- Aurora Veil" };

test("lists the five tools", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["about", "damage", "lookup", "min_bulk", "speed"]);
});

test("Speed: Timid max-Speed Whimsicott 184, 122 at -1, 244 at -1 in Tailwind", async () => {
  const r = await call("speed", { pokemon: { species: "Whimsicott", nature: "Timid", stat_points: { spe: 32 } } });
  const at = (s) => r.table.find((x) => x.stage === s);
  assert.equal(at(0).speed, 184);
  assert.equal(at(-1).speed, 122);
  assert.equal(at(-1).in_tailwind, 244);
  assert.equal(at(0).in_tailwind, 368);
});

test("Speed: Jolly max-Speed Sneasler 189 (126 at -1, 252 at -1 in Tailwind)", async () => {
  const r = await call("speed", { pokemon: { species: "Sneasler", nature: "Jolly", stat_points: { spe: 32 } }, compare: [184] });
  assert.equal(r.table.find((x) => x.stage === 0).speed, 189);
  assert.equal(r.table.find((x) => x.stage === -1).in_tailwind, 252);
  assert.equal(r.compare[0].at_stage_0, "faster");
});

test("Choice Band counts: Adamant Band Basculegion Wave Crash vs Bold 31 HP / 5 Def Heatran is 254-302", async () => {
  const r = await call("damage", { attacker: BASCULEGION("Adamant"), defender: HEATRAN, move: "Wave Crash" });
  assert.equal(r.damage.min, 254);
  assert.equal(r.damage.max, 302);
  assert.match(r.description, /Choice Band/);
  assert.equal(r.defender_hp, 197);
  assert.equal(r.ohko_chance, "guaranteed OHKO");
});

test("Aurora Veil in doubles: the same hit is 169-201, 12.5% chance to OHKO (2/16), Showdown wording", async () => {
  const r = await call("damage", { attacker: BASCULEGION("Adamant"), defender: HEATRAN, move: "Wave Crash", field: { defender_side: { aurora_veil: true } } });
  assert.equal(r.damage.min, 169);
  assert.equal(r.damage.max, 201);
  assert.equal(r.ohko_rolls, "2/16");
  assert.equal(r.ohko_chance, "12.5% chance to OHKO (2/16 rolls)");
  assert.match(r.description, /169-201 \(85\.7 - 102%\) -- 12\.5% chance to OHKO/);
});

test("A paste with a Mega stone: Mega Froslass, Magma Storm from Life Orb Heatran in Snow is 195-229", async () => {
  const r = await call("damage", {
    attacker: { species: "Heatran", nature: "Modest", item: "Life Orb", stat_points: { spa: 32 } },
    defender: FROSLASS, move: "Magma Storm", field: { weather: "Snow" },
  });
  assert.match(r.defender.set, /Froslass-Mega/);
  assert.equal(r.defender_hp, 162);
  assert.equal(r.damage.min, 195);
  assert.equal(r.damage.max, 229);
});

test("M-D data: Mega Heatran exists with Water Compaction", async () => {
  const r = await call("lookup", { kind: "pokemon", name: "Mega Heatran" });
  assert.equal(r.found, true);
  assert.equal(r.abilities["0"], "Water Compaction");
});

test("min_bulk: Rillaboom needs 24 HP to always live Grassy Seed Sneasler's Dire Claw", async () => {
  const r = await call("min_bulk", {
    defender: { species: "Rillaboom", nature: "Adamant", item: "Life Orb", ability: "Grassy Surge", stat_points: { atk: 29, spe: 13 } },
    attacks: [{ attacker: { species: "Sneasler", nature: "Adamant", item: "Grassy Seed", stat_points: { hp: 2, atk: 32, spe: 32 } }, move: "Dire Claw", field: { terrain: "Grassy" } }],
    search: ["hp"],
  });
  assert.equal(r.found, true);
  assert.equal(r.options[0].hp, 24);
  assert.equal(r.options[0].def, 0);
  assert.equal(r.options[0].worst_ohko_chance, "no OHKO");
});

test("unknown names come back as a readable error with suggestions", async () => {
  const r = await call("damage", { attacker: { species: "Garchomp" }, defender: { species: "Indedee" }, move: "Earthquake" });
  assert.match(r.error, /Indeedee/);
});

test("old EVs are converted to stat points, and the conversion is noted", async () => {
  const r = await call("speed", { pokemon: { species: "Whimsicott", nature: "Timid", evs: { hp: 4, spe: 252 } } });
  assert.equal(r.table.find((x) => x.stage === 0).speed, 184);
  assert.ok(r.notes.some((n) => /old EVs/.test(n)));
});
