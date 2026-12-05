# VGC Calc for Claude

[Español](README.es.md)

Ask Claude your Pokémon Champions / VGC calcs in plain words and get the real numbers:

> Does my Bold 31 HP / 5 Def Heatran live a Choice Band Wave Crash from Adamant Basculegion behind Aurora Veil?

> Jolly Sneasler's Speed at −1 in Tailwind?

> How much HP does my Life Orb Rillaboom need to always live Grassy Seed Sneasler's Dire Claw?

Claude answers with damage ranges, the KO chance (end-of-turn damage included), Speed tables, and the least bulk a
spread needs. Results read like the Showdown calc, from the attacker's side:
`169-201 (85.7 - 102%) -- 12.5% chance to OHKO`, "guaranteed OHKO", "guaranteed 2HKO", with exact rolls out of 16. It uses **Smogon's damage calculator** (the one behind the Showdown calc) in Pokémon Champions mode:
level 50, stat points 0–32, doubles by default.

**Always current.** Smogon adds new formats on GitHub weeks before they reach npm. This project builds the
calculator straight from [smogon/damage-calc](https://github.com/smogon/damage-calc) every day. When there is a new
commit and every known answer still checks out, it publishes a new version automatically.

## Install

You need [Node.js](https://nodejs.org) 20 or newer.

### Claude Code (terminal, or the Code tab of the Claude desktop app)

```
/plugin marketplace add fmolinoferrer/vgc-calc-claude
/plugin install vgc-calc@vgc-calc-claude
```

That installs the calculator and the instructions Claude follows to use it. `/plugin marketplace update` picks up new
versions.

### Claude desktop app (chat)

Open **Settings → Developer → Edit Config** and add the server to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "vgc-calc": { "command": "npx", "args": ["-y", "vgc-calc-claude@latest"] }
  }
}
```

Restart Claude. `@latest` fetches the newest version each time Claude starts.

Optional: to get the same answer style as Claude Code, zip the `skills/vgc-calc` folder and add it under
**Settings → Capabilities → Skills**.

## What Claude can do with it

| Tool | What it answers |
|---|---|
| `damage` | Damage of one move: range, % of HP, all 16 rolls, and the KO chance as the Showdown calc says it ("12.5% chance to OHKO (2/16 rolls)", "guaranteed OHKO"). Weather, terrain, Aurora Veil / screens, Helping Hand, Intimidate (`boosts`), crits, multi-hit moves. |
| `speed` | Speed at −1 / 0 / +1 / +2 (or any stages), with and without Tailwind, including Choice Scarf, paralysis and weather abilities. Compares against other Speeds. |
| `min_bulk` | The cheapest HP / Def / SpD stat points that survive a list of attacks (guaranteed, or with some KO rolls allowed). |
| `lookup` | A Pokémon's types, base stats, abilities and Mega formes, or a move, item or ability, as Champions has it. |
| `about` | Which Smogon calculator commit is running. |

Sets can be typed out or pasted: Showdown / PokéPaste text, a whole team, old EVs (converted to stat points). A Mega
stone gives the Mega forme. Anything that isn't in the Champions data (a misspelled item, say) is reported, never
silently dropped.

## How it works

- `vendor/smogon-calc/`: a build of Smogon's `calc/` folder at the commit in `SOURCE.json` (MIT, see
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
- `src/`: the MCP server (`server.ts`), set and paste parsing (`sets.ts`) and the calculations (`calc.ts`).
- `dist/index.js`: everything bundled into one file, committed so the plugin runs straight from GitHub.
- `skills/vgc-calc/SKILL.md`: how Claude should use the tools (ask for the nature, run Adamant and Jolly side by side
  when unknown, lead with the answer).
- `.github/workflows/release.yml`: the daily update. It runs `scripts/update-calc.mjs`, then the known answers in
  `test/known-answers.test.mjs` (hand-checked calcs). If they pass, it commits a new patch version and publishes it to
  npm. If one breaks, it publishes nothing and opens an issue.

## Develop

```
npm ci
npm test                       # builds dist/index.js and runs the known answers
node scripts/update-calc.mjs   # pull Smogon's newest calculator into vendor/
```

## Maintaining (repository owner)

npm publishing uses **trusted publishing**: GitHub Actions proves who it is to npm, so no npm token is stored anywhere.
One-time setup:

1. Publish the first version by hand from your own computer: `npm login`, then `npm publish --access public`.
2. On npmjs.com, open the package → **Settings → Trusted publishing** → GitHub Actions. Repository
   `fmolinoferrer/vgc-calc-claude`, workflow `release.yml`.

After that, every daily update publishes itself. Until it's set up, the workflow still commits updates to GitHub (so
the Claude Code plugin stays current) and only warns about npm.

## License

MIT. Not affiliated with Nintendo, The Pokémon Company, Smogon or Anthropic.
