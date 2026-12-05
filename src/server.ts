import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { damage, lookup, minBulk, speed } from "./calc.js";
import { InputError } from "./sets.js";

declare const __VERSION__: string;
declare const __CALC_SOURCE__: { commit: string; committedAt: string; subject: string };
export const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "dev";
export const CALC_SOURCE = typeof __CALC_SOURCE__ === "object" ? __CALC_SOURCE__ : { commit: "dev", committedAt: "", subject: "" };

type Result = { content: { type: "text"; text: string }[]; isError?: boolean };
const ok = (data: unknown): Result => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const fail = (err: unknown): Result => ({
  content: [{ type: "text", text: err instanceof InputError ? err.message : `Calculation failed: ${(err as Error)?.message ?? String(err)}` }],
  isError: true,
});
const wrap = <A>(fn: (a: A) => unknown) => async (a: A) => { try { return ok(fn(a)); } catch (e) { return fail(e); } };

const stats = z.object({
  hp: z.number().int().min(0).max(252).optional(), atk: z.number().int().min(0).max(252).optional(),
  def: z.number().int().min(0).max(252).optional(), spa: z.number().int().min(0).max(252).optional(),
  spd: z.number().int().min(0).max(252).optional(), spe: z.number().int().min(0).max(252).optional(),
});
const boosts = z.object({
  atk: z.number().int().min(-6).max(6).optional(), def: z.number().int().min(-6).max(6).optional(),
  spa: z.number().int().min(-6).max(6).optional(), spd: z.number().int().min(-6).max(6).optional(),
  spe: z.number().int().min(-6).max(6).optional(),
});
const set = z.object({
  paste: z.string().max(5000).optional().describe("Showdown / PokéPaste text of the set (a whole team is fine: `species` picks the set). Fields below override it."),
  species: z.string().optional().describe("e.g. Heatran, Sneasler, Indeedee-F, Charizard-Mega-Y"),
  nature: z.string().optional().describe("e.g. Adamant. Ask the player if unknown; neutral is assumed otherwise"),
  stat_points: stats.optional().describe("Champions stat points, 0-32 each, 66 total, e.g. {hp: 31, def: 5}"),
  evs: stats.optional().describe("Old-style EVs (0-252); converted to stat points. Use stat_points for Champions spreads"),
  item: z.string().optional().describe("e.g. Choice Band, Life Orb, Froslassite (a Mega stone makes the Mega forme)"),
  ability: z.string().optional(),
  level: z.number().int().min(1).max(100).optional().describe("Default 50 (VGC)"),
  boosts: boosts.optional().describe("Stat stages, e.g. {atk: -1} after Intimidate"),
  status: z.enum(["none", "brn", "par", "psn", "tox", "slp", "frz"]).optional(),
  hp_percent: z.number().min(1).max(100).optional().describe("Current HP in % (default full)"),
  mega: z.boolean().optional().describe("false = calculate the base forme even when holding its Mega stone"),
});
const sideFx = z.object({
  reflect: z.boolean().optional(), light_screen: z.boolean().optional(), aurora_veil: z.boolean().optional(),
  friend_guard: z.boolean().optional(), helping_hand: z.boolean().optional(), tailwind: z.boolean().optional(),
  battery: z.boolean().optional(), power_spot: z.boolean().optional(), steely_spirit: z.boolean().optional(),
  flower_gift: z.boolean().optional(), stealth_rock: z.boolean().optional(), spikes: z.number().int().min(0).max(3).optional(),
});
const field = z.object({
  format: z.enum(["doubles", "singles"]).optional().describe("Default doubles (VGC): spread moves do 0.75x, screens 2/3"),
  weather: z.enum(["none", "Sun", "Rain", "Sand", "Snow"]).optional(),
  terrain: z.enum(["none", "Electric", "Grassy", "Psychic", "Misty"]).optional(),
  gravity: z.boolean().optional(),
  attacker_side: sideFx.optional().describe("Effects on the attacker's side: helping_hand, tailwind, battery, power_spot..."),
  defender_side: sideFx.optional().describe("Effects on the defender's side: aurora_veil, reflect, light_screen, friend_guard..."),
});

export function createServer(): McpServer {
  const server = new McpServer({ name: "vgc-calc", version: VERSION });
  const ro = { readOnlyHint: true, openWorldHint: false };

  server.registerTool("damage", {
    title: "Damage calc (Pokémon Champions / VGC)",
    description: "Damage of one move from an attacker to a defender with Smogon's damage calculator in Pokémon Champions mode " +
      "(level 50, stat points 0-32). Returns the range, % of HP, all 16 rolls, and the KO chance from the attacker's side as the " +
      "Showdown calc says it: ohko_chance ('12.5% chance to OHKO (2/16 rolls)', 'guaranteed OHKO', 'no OHKO') and Smogon's " +
      "description ('169-201 (85.7 - 102%) -- 12.5% chance to OHKO', including 2HKO and the KO text " +
      "with end-of-turn damage such as Magma Storm's trap, Life Orb or weather), both sides' stats, and notes on " +
      "anything assumed or ignored (an item not in the data, a default ability). Doubles by default.",
    inputSchema: { attacker: set, defender: set, move: z.string(), critical: z.boolean().optional(), hits: z.number().int().min(1).max(10).optional().describe("Hits of a multi-hit move"), field: field.optional() },
    annotations: ro,
  }, wrap(damage));

  server.registerTool("speed", {
    title: "Speed in common situations",
    description: "Final Speed of a Pokémon at the given stat stages (default -1, 0, +1, +2), with and without Tailwind, " +
      "using its item (Choice Scarf), status (paralysis) and the field's weather/terrain (Swift Swim, Chlorophyll...). " +
      "Optionally compares against other Speed values.",
    inputSchema: { pokemon: set, stages: z.array(z.number().int().min(-6).max(6)).max(13).optional(), field: field.optional(), compare: z.array(z.number().int()).max(20).optional() },
    annotations: ro,
  }, wrap(speed));

  server.registerTool("min_bulk", {
    title: "Least bulk that survives",
    description: "Searches the cheapest HP / Def / SpD stat points (Champions, 66 total) for the defender to survive every listed " +
      "attack on its own from full HP. The defender's other stat points (Atk, SpA, Spe) are kept as given. survive: " +
      "'guaranteed' (default: no attack can OHKO on any roll) or the number of the 16 rolls each attack may OHKO on. " +
      "Returns the cheapest options, each with the worst attack's OHKO chance (worst_ohko_chance).",
    inputSchema: {
      defender: set,
      attacks: z.array(z.object({ attacker: set, move: z.string(), critical: z.boolean().optional(), field: field.optional() })).min(1).max(6),
      survive: z.union([z.literal("guaranteed"), z.number().int().min(0).max(15)]).optional(),
      search: z.array(z.enum(["hp", "def", "spd"])).min(1).optional().describe("Stats that may get points (default all three), e.g. [\"hp\"] for 'how much HP do I need'"),
      max_options: z.number().int().min(1).max(10).optional(),
    },
    annotations: ro,
  }, wrap(minBulk));

  server.registerTool("lookup", {
    title: "Look up Champions data",
    description: "A Pokémon (types, base stats, abilities, Mega formes), move, item or ability as the Pokémon Champions data has it. " +
      "found: false means it isn't in Champions, with the closest names.",
    inputSchema: { kind: z.enum(["pokemon", "move", "item", "ability"]), name: z.string() },
    annotations: ro,
  }, wrap(({ kind, name }: { kind: "pokemon" | "move" | "item" | "ability"; name: string }) => lookup(kind, name)));

  server.registerTool("about", {
    title: "Calculator version",
    description: "Which Smogon calculator commit this server runs and when it was made.",
    inputSchema: {},
    annotations: ro,
  }, wrap(() => ({ server_version: VERSION, smogon_calc: { repository: "https://github.com/smogon/damage-calc", ...CALC_SOURCE }, mode: "Pokémon Champions (gen 0), level 50, stat points" })));

  return server;
}
