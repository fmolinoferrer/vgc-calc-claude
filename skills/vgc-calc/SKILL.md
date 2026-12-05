---
name: vgc-calc
description: Pokémon Champions / VGC damage and speed calcs with Smogon's damage calculator, reported like the Showdown calc (KO chance from the attacker's side). Use whenever a player asks if a Pokémon survives or KOs a hit, how much damage a move does, a Pokémon's Speed (at -1, in Tailwind, with Scarf), what bulk a spread needs, or about a set, item, move or ability in Pokémon Champions or VGC. Works with Showdown pastes and pokepast.es / team-link text.
---

# VGC calcs

The `vgc-calc` tools run Smogon's damage calculator (github.com/smogon/damage-calc) in **Pokémon Champions** mode:
level 50, **stat points** 0-32 per stat and 66 in total (no IVs), doubles by default. Never estimate damage or Speed
yourself: always call a tool, and report its numbers.

## Which tool

- **damage**: one move, attacker to defender. "Does X live Y", "does X OHKO Y", "how much does Y do".
- **speed**: Speed at stat stages (default -1, 0, +1, +2) with and without Tailwind; `compare` other Speeds.
- **min_bulk**: the cheapest HP / Def / SpD stat points that survive a list of attacks. Use `search: ["hp"]` when
  the player asks "how much HP do I need", and `survive: <n>` when some KO rolls are acceptable.
- **lookup**: a Pokémon's types, base stats, abilities and Mega formes, or a move, item or ability, in Champions.
- **about**: which Smogon calculator commit is running (say it when a player asks how current the data is).

## Getting the sets right

1. **Use what the player gave.** A pasted set or team goes in `paste` (with `species` to pick one Pokémon from a team).
   Old EVs (0-252) are converted to stat points automatically; say so if the tool notes it.
2. **Ask before guessing what decides the result**: the opponent's nature, their attacking or defending stat points,
   and their item (Choice Band, Life Orb, Choice Specs, Assault Vest change everything). If the player doesn't know,
   run the common options side by side (for example Adamant and Jolly, Life Orb and no item) instead of picking one.
3. **A Mega stone means the Mega forme** unless the player says it hasn't Mega Evolved (`mega: false`).
4. **Field**: set what applies and ask when it could swing the result: weather (Rain, Sun, Snow, Sand), terrain
   (Grassy halves Earthquake / High Horsepower and heals), Aurora Veil / Reflect / Light Screen on the defender's side,
   Helping Hand or Tailwind on the attacker's side, Intimidate as `boosts: {atk: -1}`.
5. **Read the notes** in every result. An item, ability or move that "isn't in the Champions data" was ignored or
   replaced: tell the player, because the result may be wrong for what they meant.

## How to answer

**Always state the KO chance from the attacker's side, the way the Showdown calc does.** Players read calcs that way.
Never turn it into a survival chance: write "18.8% chance to OHKO", not "survives 81%".

- Use the tool's `ohko_chance` and Smogon's `description` as they are: exact n/16 rolls, never rounded further.
  "12.5% chance to OHKO (2/16 rolls)", "guaranteed OHKO", "guaranteed 2HKO", "no OHKO".
- Lead with the answer in one line, in those words: "No OHKO: 169-201 is 85.7-102%, 12.5% chance to OHKO (2/16)", or
  "Guaranteed OHKO".
- Then a small table when there are several cases (with / without Veil, Adamant / Jolly, rain / no rain). Columns:
  damage range, % of HP, and the KO chance (Smogon's wording). Keep the individual rolls out unless asked.
- When quoting a whole result, keep Smogon's format: "169-201 (85.7 - 102%) -- 12.5% chance to OHKO".
- For `min_bulk`, say what the spread prevents: "24 HP: Dire Claw no longer OHKOs (0/16 rolls)".
- Say what you assumed (natures, items, field) in one short line.
- For end-of-turn damage (Magma Storm's trap, Life Orb recoil, weather, Grassy Terrain healing) quote the tool's KO
  text, which already includes it.
- Champions vocabulary: "stat points", not EVs; "Mega Froslass", not "Froslass-Mega", in prose.
- Answer in the player's language.
