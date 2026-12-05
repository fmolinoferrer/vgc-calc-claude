/**
 * The four calculations the tools expose, on Smogon's calculator in Pokémon Champions mode: damage (with the KO
 * chance, end-of-turn damage included), Speed in common situations, the least bulk that survives given attacks, and
 * data lookups.
 */
import { calculate, Field, Move, toID } from "../vendor/smogon-calc/dist/index.js";
import { getFinalSpeed } from "../vendor/smogon-calc/dist/mechanics/util.js";
import { buildSet, GEN, InputError, STATS, suggest, type SetInput, type StatTable } from "./sets.js";

export interface SideInput {
  reflect?: boolean; light_screen?: boolean; aurora_veil?: boolean; friend_guard?: boolean; helping_hand?: boolean;
  tailwind?: boolean; battery?: boolean; power_spot?: boolean; steely_spirit?: boolean; flower_gift?: boolean;
  stealth_rock?: boolean; spikes?: number;
}
export interface FieldInput {
  format?: "doubles" | "singles";
  weather?: "none" | "Sun" | "Rain" | "Sand" | "Snow";
  terrain?: "none" | "Electric" | "Grassy" | "Psychic" | "Misty";
  gravity?: boolean;
  attacker_side?: SideInput;
  defender_side?: SideInput;
}

const side = (s: SideInput = {}) => ({
  isReflect: !!s.reflect, isLightScreen: !!s.light_screen, isAuroraVeil: !!s.aurora_veil, isFriendGuard: !!s.friend_guard,
  isHelpingHand: !!s.helping_hand, isTailwind: !!s.tailwind, isBattery: !!s.battery, isPowerSpot: !!s.power_spot,
  isSteelySpirit: !!s.steely_spirit, isFlowerGift: !!s.flower_gift, isSR: !!s.stealth_rock, spikes: s.spikes ?? 0,
});
export function buildField(f: FieldInput = {}, swap = false) {
  const atk = side(f.attacker_side), def = side(f.defender_side);
  return new Field({
    gameType: f.format === "singles" ? "Singles" : "Doubles",
    weather: f.weather && f.weather !== "none" ? f.weather : undefined,
    terrain: f.terrain && f.terrain !== "none" ? f.terrain : undefined,
    isGravity: !!f.gravity,
    attackerSide: swap ? def : atk, defenderSide: swap ? atk : def,
  } as never);
}

/** KO chance from the attacker's side, the way the Showdown calc says it: "12.5% chance to OHKO (2/16 rolls)". */
export function ohkoChance(n: number, of: number): string {
  if (n >= of) return "guaranteed OHKO";
  if (n <= 0) return "no OHKO";
  return `${Math.round((n / of) * 1000) / 10}% chance to OHKO (${n}/${of} rolls)`;
}

/** The 16 damage rolls as totals (multi-hit moves add their hits roll by roll). */
export function rolls(d: number | number[] | number[][]): number[] {
  if (typeof d === "number") return [d];
  if (Array.isArray(d[0])) { const h = d as number[][]; return h[0]!.map((_, i) => h.reduce((t, x) => t + x[i]!, 0)); }
  return d as number[];
}

export interface DamageInput { attacker: SetInput; defender: SetInput; move: string; critical?: boolean; hits?: number; field?: FieldInput }

function getMove(name: string, opts: { critical?: boolean; hits?: number }, user: string) {
  const m = GEN.moves.get(toID(name));
  if (!m) throw new InputError(`The move "${name}" isn't in the Champions data. Did you mean: ${suggest(name, GEN.moves).join(", ")}?`);
  return new Move(GEN, m.name, { isCrit: !!opts.critical, hits: opts.hits, ability: undefined, item: undefined, species: user } as never);
}

export function damage(i: DamageInput) {
  const a = buildSet(i.attacker, "Attacker"), d = buildSet(i.defender, "Defender");
  const move = getMove(i.move, { critical: i.critical, hits: i.hits }, a.mon.name);
  if (move.category === "Status") throw new InputError(`${move.name} is a status move: it does no damage.`);
  const res = calculate(GEN, a.mon, d.mon, move, buildField(i.field));
  const r = rolls(res.damage as never);
  const hp = d.mon.maxHP();
  const startHP = (d.mon as unknown as { originalCurHP: number }).originalCurHP ?? hp;
  let ko: { chance?: number; n?: number; text?: string } = {};
  try { ko = res.kochance(); } catch { /* immune or no damage */ }
  const pct = (x: number) => Math.round((x / hp) * 1000) / 10;
  return {
    description: safeDesc(res),
    damage: { min: Math.min(...r), max: Math.max(...r), percent_min: pct(Math.min(...r)), percent_max: pct(Math.max(...r)), rolls: r },
    defender_hp: hp,
    defender_current_hp: startHP,
    ohko_rolls: `${r.filter((x) => x >= startHP).length}/${r.length}`,
    ohko_chance: ohkoChance(r.filter((x) => x >= startHP).length, r.length),
    ko: ko.text ?? "",
    attacker: { set: a.summary, stats: a.mon.stats },
    defender: { set: d.summary, stats: d.mon.stats },
    move: { name: move.name, type: move.type, category: move.category, base_power: move.bp },
    notes: [...a.notes, ...d.notes],
  };
}
function safeDesc(res: { desc(): string }) { try { return res.desc(); } catch { return "No damage (immune or the move fails)."; } }

export interface SpeedInput { pokemon: SetInput; stages?: number[]; field?: FieldInput; compare?: number[] }

/** Final Speed in each situation, by Smogon's game logic (stages, Tailwind, Choice Scarf, paralysis, weather abilities). */
export function speed(i: SpeedInput) {
  const s = buildSet(i.pokemon, "Pokémon");
  const stages = i.stages?.length ? i.stages : [-1, 0, 1, 2];
  const row = (stage: number, tailwind: boolean) => {
    const mon = s.mon.clone();
    mon.boosts.spe = stage;
    const f = buildField({ ...i.field, attacker_side: { ...i.field?.attacker_side, tailwind } });
    return getFinalSpeed(GEN, mon as never, f as never, f.attackerSide as never);
  };
  const table = stages.map((st) => ({ stage: st, speed: row(st, false), in_tailwind: row(st, true) }));
  return {
    pokemon: s.summary,
    speed_stat: s.mon.rawStats.spe,
    table,
    compare: i.compare?.map((v) => { const own = row(0, false); return { other_speed: v, at_stage_0: own > v ? "faster" : own === v ? "tie" : "slower" }; }),
    notes: [...s.notes, "Ties (same Speed) are a coin flip. Item, status and weather in the set and field are included."],
  };
}

export interface BulkAttack { attacker: SetInput; move: string; critical?: boolean; field?: FieldInput }
export interface BulkInput {
  defender: SetInput;
  attacks: BulkAttack[];
  /** "guaranteed": no roll KOs. A number: at most this many of the 16 rolls may KO. */
  survive?: "guaranteed" | number;
  /** Which stats may get points (default all three); the others keep the defender's given points. */
  search?: ("hp" | "def" | "spd")[];
  max_options?: number;
}

/**
 * The cheapest HP / Def / SpD stat points that survive every listed attack (each one on its own, from full HP).
 * The defender's other stat points stay as given; only HP and the defence that each attack targets are searched.
 */
export function minBulk(i: BulkInput) {
  const base = buildSet(i.defender, "Defender");
  const given: StatTable = Object.fromEntries(STATS.map((k) => [k, (base.mon.evs as Record<string, number>)[k] ?? 0]));
  const fixed = STATS.filter((k) => !["hp", "def", "spd"].includes(k)).reduce((t, k) => t + (given[k] ?? 0), 0);
  const budget = 66 - fixed;
  const allowKO = i.survive === undefined || i.survive === "guaranteed" ? 0 : Math.max(0, Math.min(15, i.survive));
  const atks = i.attacks.map((x, n) => {
    const a = buildSet(x.attacker, `Attack ${n + 1}`);
    const mv = getMove(x.move, { critical: x.critical }, a.mon.name);
    const def: "def" | "spd" = mv.overrideDefensiveStat === "def" || (mv.category === "Physical" && mv.overrideDefensiveStat !== "spd") ? "def" : "spd";
    return { a, mv, def, field: buildField(x.field) };
  });
  const kos = (hp: number, df: number, sd: number, which: typeof atks) => {
    const evs = { ...given, hp, def: df, spd: sd };
    let worst = 0;
    for (const x of which) {
      const d = buildSet({ ...i.defender, paste: undefined, species: base.mon.name, item: base.mon.item, ability: base.mon.ability, nature: base.mon.nature, stat_points: evs, evs: undefined, mega: false }, "Defender").mon;
      const r = rolls(calculate(GEN, x.a.mon, d, x.mv, x.field).damage as never);
      worst = Math.max(worst, r.filter((v) => v >= d.maxHP()).length);
    }
    return worst;
  };
  const phys = atks.filter((x) => x.def === "def"), spec = atks.filter((x) => x.def === "spd");
  const can = new Set(i.search?.length ? i.search : ["hp", "def", "spd"]);
  const options: { hp: number; def: number; spd: number; total: number; worst_ko_rolls: number; worst_ohko_chance?: string }[] = [];
  const hps = can.has("hp") ? Array.from({ length: 33 }, (_, n) => n) : [given.hp ?? 0];
  for (const hp of hps) {
    const least = (list: typeof atks, which: "def" | "spd") => {
      const keep = given[which] ?? 0;
      if (!list.length) return keep;
      if (!can.has(which)) return kos(hp, which === "def" ? keep : 0, which === "spd" ? keep : 0, list) <= allowKO ? keep : null;
      for (let v = 0; v <= 32; v++) if (kos(hp, which === "def" ? v : 0, which === "spd" ? v : 0, list) <= allowKO) return v;
      return null;
    };
    const df = least(phys, "def"), sd = least(spec, "spd");
    if (df === null || sd === null) continue;
    const total = hp + df + sd;
    if (total > budget) continue;
    const worst = kos(hp, df, sd, atks);
    options.push({ hp, def: df, spd: sd, total, worst_ko_rolls: worst, worst_ohko_chance: ohkoChance(worst, 16) });
  }
  options.sort((a, b) => a.total - b.total || b.hp - a.hp);
  const best = options.slice(0, i.max_options ?? 5).map((o) => ({ ...o, left_over: budget - o.total }));
  return {
    defender: base.summary,
    rule: allowKO ? `the hardest hit may OHKO on at most ${allowKO}/16 rolls (${ohkoChance(allowKO, 16)})` : "no hit may OHKO on any roll",
    budget_for_hp_def_spd: budget,
    attacks: atks.map((x) => `${x.a.summary} — ${x.mv.name} (hits ${x.def === "def" ? "Def" : "SpD"})`),
    options: best,
    found: best.length > 0,
    notes: [...base.notes, ...atks.flatMap((x) => x.a.notes), ...(best.length ? [] : ["No spread within 66 stat points survives all of these; try fewer attacks, Aurora Veil, or a different nature."])],
  };
}

/** Data lookups: a Pokémon, a move, an item or an ability, as the Champions data has it. */
export function lookup(kind: "pokemon" | "move" | "item" | "ability", name: string) {
  const id = toID(name.replace(/^Mega\s+(.+?)(?:\s+([XYZ]))?$/i, (_m, b: string, x?: string) => `${b}-Mega${x ? `-${x}` : ""}`));
  const table = { pokemon: GEN.species, move: GEN.moves, item: GEN.items, ability: GEN.abilities }[kind];
  const x = table.get(id as never) as unknown as Record<string, unknown> | undefined;
  if (!x) return { found: false, name, in_champions: false, did_you_mean: suggest(name, table as Iterable<{ name: string }>) };
  if (kind === "pokemon") {
    const megas = [...GEN.species].filter((s) => s.baseSpecies === x["name"] && /-Mega/.test(s.name)).map((s) => s.name);
    return { found: true, in_champions: true, name: x["name"], types: x["types"], base_stats: x["baseStats"], abilities: x["abilities"], weight_kg: x["weightkg"], mega_formes: megas, base_species: x["baseSpecies"] ?? x["name"] };
  }
  return { found: true, in_champions: true, ...x };
}
