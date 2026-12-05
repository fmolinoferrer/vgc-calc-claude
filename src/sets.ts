/**
 * Turning what a player gives Claude (a Showdown/PokéPaste set, or plain fields) into a calculator Pokémon for
 * Pokémon Champions: level 50, stat points 0-32 per stat (66 in total), no IVs. Everything the tool had to assume is
 * returned as `notes`, so Claude can say it instead of hiding it.
 */
import { Generations, Pokemon, toID } from "../vendor/smogon-calc/dist/index.js";

export const GEN = Generations.get(0); // Pokémon Champions in Smogon's calculator
export const STATS = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
export type Stat = (typeof STATS)[number];
export type StatTable = Partial<Record<Stat, number>>;
const LABEL: Record<string, Stat> = { hp: "hp", atk: "atk", def: "def", spa: "spa", spd: "spd", spe: "spe" };

export interface SetInput {
  paste?: string;
  species?: string;
  nature?: string;
  stat_points?: StatTable;
  evs?: StatTable;
  item?: string;
  ability?: string;
  level?: number;
  boosts?: StatTable;
  status?: "none" | "brn" | "par" | "psn" | "tox" | "slp" | "frz";
  hp_percent?: number;
  mega?: boolean;
}

export interface ParsedSet { species?: string; item?: string; ability?: string; level?: number; nature?: string; evs?: StatTable; moves: string[] }

/** One set from Showdown export text. A whole team may be given: `pick` chooses the set whose species matches. */
export function parsePaste(text: string, pick?: string): ParsedSet {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const sets = blocks.map(parseBlock);
  if (!sets.length) return { moves: [] };
  if (pick) {
    const want = toID(pick);
    const hit = sets.find((s) => s.species && (toID(s.species) === want || toID(s.species).startsWith(want) || want.startsWith(toID(s.species))));
    if (hit) return hit;
  }
  return sets[0]!;
}

function parseBlock(block: string): ParsedSet {
  const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: ParsedSet = { moves: [] };
  const first = lines.shift() ?? "";
  const [left = "", item] = first.split(/\s+@\s+/);
  const noGender = left.replace(/\s*\((M|F)\)\s*$/, "");
  const nick = noGender.match(/\(([^()]+)\)\s*$/);
  out.species = (nick ? nick[1]! : noGender).trim();
  if (item) out.item = item.trim();
  for (const l of lines) {
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^Ability:\s*(.+)$/i))) out.ability = m[1]!.trim();
    else if ((m = l.match(/^Level:\s*(\d+)/i))) out.level = Number(m[1]);
    else if ((m = l.match(/^(?:EVs|SPs|Stat Points):\s*(.+)$/i))) out.evs = parseStats(m[1]!);
    else if ((m = l.match(/^(\w+)\s+Nature\s*$/i))) out.nature = m[1]!;
    else if ((m = l.match(/^-\s*(.+)$/))) out.moves.push(m[1]!.trim());
  }
  return out;
}

function parseStats(s: string): StatTable {
  const out: StatTable = {};
  for (const m of s.matchAll(/(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)/gi)) out[LABEL[m[2]!.toLowerCase()]!] = Number(m[1]);
  return out;
}

/** Old-style EVs (0-252) to Champions stat points: 4 EVs make the first point, then every 8 EVs one more. */
export const evToStatPoints = (ev: number) => (ev <= 0 ? 0 : Math.min(32, 1 + Math.floor((ev - 4) / 8)));

/** Stat points from either table: values above 32 (or a total above 66) are read as old EVs and converted. */
function statPoints(sp: StatTable | undefined, evs: StatTable | undefined, notes: string[]): StatTable {
  const raw = sp ?? evs ?? {};
  const vals = STATS.map((k) => raw[k] ?? 0);
  const total = vals.reduce((a, b) => a + b, 0);
  if (vals.some((v) => v > 32) || total > 66) {
    notes.push("The spread was given as old EVs (0-252); converted to Champions stat points (0-32).");
    return Object.fromEntries(STATS.map((k) => [k, evToStatPoints(raw[k] ?? 0)]));
  }
  return Object.fromEntries(STATS.map((k) => [k, raw[k] ?? 0]));
}

/** Closest known names, for "did you mean" when a name isn't in the Champions data. */
export function suggest(name: string, pool: Iterable<{ name: string }>, n = 3): string[] {
  const id = toID(name);
  const scored: [number, string][] = [];
  for (const x of pool) scored.push([distance(id, toID(x.name)), x.name]);
  return scored.sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
}
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

export class InputError extends Error {}

/** "Indeedee♀" / "indeedee (F)" / "Charizard Mega Y" -> a species the data knows, or null. */
function findSpecies(name: string) {
  const tries = [name, name.replace(/\s*(♀|\(F\))\s*$/i, "-F").replace(/\s*(♂|\(M\))\s*$/i, "-M"),
    name.replace(/^Mega\s+(.+?)(?:\s+([XYZ]))?$/i, (_m, b: string, x?: string) => `${b}-Mega${x ? `-${x}` : ""}`)];
  for (const t of tries) { const s = GEN.species.get(toID(t)); if (s) return s; }
  return null;
}

export interface BuiltSet { mon: InstanceType<typeof Pokemon>; notes: string[]; moves: string[]; summary: string }

/** Builds the calculator Pokémon. Throws InputError for an unknown species; anything else assumed goes in notes. */
export function buildSet(input: SetInput, role: string): BuiltSet {
  const notes: string[] = [];
  const p = input.paste ? parsePaste(input.paste, input.species) : { moves: [] as string[] } as ParsedSet;
  const name = input.species ?? p.species;
  if (!name) throw new InputError(`${role}: give a species (or a Showdown paste).`);
  let sp = findSpecies(name);
  if (!sp) throw new InputError(`${role}: "${name}" isn't in the Pokémon Champions data. Did you mean: ${suggest(name, GEN.species).join(", ")}?`);

  let item = input.item ?? p.item;
  if (item) {
    const it = GEN.items.get(toID(item));
    if (!it) { notes.push(`${role}: the item "${item}" isn't in the Champions data, so the calc ignores it (did you mean ${suggest(item, GEN.items).join(", ")}?).`); item = undefined; }
    else {
      item = it.name;
      // holding its own Mega stone: calculate the Mega forme unless told not to (mega: false)
      const mega = (it as unknown as { megaStone?: Record<string, string> }).megaStone?.[sp.baseSpecies ?? sp.name] ?? (it as unknown as { megaStone?: Record<string, string> }).megaStone?.[sp.name];
      if (mega && input.mega !== false && !/-Mega/.test(sp.name)) {
        const m = GEN.species.get(toID(mega));
        if (m) { notes.push(`${role}: holding ${item}, so the Mega forme ${m.name} is used (pass mega: false for the base forme).`); sp = m; }
      }
    }
  }
  const nature = input.nature ?? p.nature;
  if (!nature) notes.push(`${role}: no nature given; a neutral nature (Serious) is assumed.`);
  else if (!GEN.natures.get(toID(nature))) throw new InputError(`${role}: "${nature}" isn't a nature.`);
  const points = statPoints(input.stat_points, input.evs ?? p.evs, notes);
  const total = STATS.reduce((a, k) => a + (points[k] ?? 0), 0);
  if (total > 66) notes.push(`${role}: ${total} stat points in total; Champions allows 66.`);
  let ability = input.ability ?? p.ability;
  const abilities = Object.values((sp as unknown as { abilities?: Record<string, string> }).abilities ?? {});
  if (/-Mega/.test(sp.name) && abilities[0]) ability = abilities[0]; // a Mega's ability is fixed
  else if (ability && !GEN.abilities.get(toID(ability))) { notes.push(`${role}: the ability "${ability}" isn't in the Champions data; using ${abilities[0] ?? "its default"}.`); ability = abilities[0]; }
  else if (!ability) { ability = abilities[0]; if (abilities.length > 1) notes.push(`${role}: no ability given; ${ability} assumed (it can also have ${abilities.slice(1).join(" / ")}).`); }

  const level = input.level ?? p.level ?? 50;
  const mon = new Pokemon(GEN, sp.name, {
    level, nature: nature ?? "Serious", item, ability, evs: points, boosts: input.boosts ?? {},
    status: input.status && input.status !== "none" ? input.status : "",
  } as never);
  if (input.hp_percent != null && input.hp_percent < 100) {
    (mon as unknown as { originalCurHP: number }).originalCurHP = Math.max(1, Math.floor(mon.maxHP() * input.hp_percent / 100));
  }
  const spread = STATS.filter((k) => points[k]).map((k) => `${points[k]} ${k === "hp" ? "HP" : k[0]!.toUpperCase() + k.slice(1).replace("pa", "pA").replace("pd", "pD")}`).join(" / ") || "no stat points";
  const summary = `${sp.name}${item ? ` @ ${item}` : ""} · ${nature ?? "Serious"} ${spread}${ability ? ` · ${ability}` : ""}${level !== 50 ? ` · Lv ${level}` : ""}`;
  return { mon, notes, moves: p.moves, summary };
}
