# Obscure Tales — the game

Battles, a character builder and (in progress) solo dungeon crawls for **Obscure Tales**, Julian Wiffen's heroic-fantasy tabletop RPG. The computer plays GM: foes follow the Tactics lines from their stat blocks, and every roll follows the Obscure Tales v1.0.6 rules.

## Running it

```sh
npm install
npm run dev        # local dev server with hot reload
npm run build      # dist/index.html — one self-contained file
npm test           # rules, builder and simulation tests
npm run sim        # batch-simulate encounters: npm run sim -- raid,i-goblins 100
npm run e2e        # browser tests of dist/index.html: skirmish + campaign (needs Playwright)
```

`dist/index.html` works as the Claude artifact, as an itch.io HTML5 upload, or opened straight from disk.

## Layout

| Path | What's there |
|---|---|
| `src/rules/data.js` | Weapons, armour, damage effects, benefits/drawbacks, spells, roster, tactics, encounters |
| `src/rules/engine.js` | Dice (seeded), units, the battle: actions, attacks, defences, soak, magic, morale |
| `src/rules/ai.js` | The computer GM's choices, driven by each creature's tactics |
| `src/ui/app.js` | Muster screen, battle screen, prompts, batch simulation |
| `src/rules/campaign.js` | Campaign rules: carrying state between fights, rest and recovery, medicine, XP awards |
| `src/ui/builder.js` | Character builder (and training mode for campaign heroes), JSON import/export |
| `src/ui/campaign.js` | Campaigns: the company, the town, fighting with a persistent party |
| `src/rules/dungeons.js` | Dungeon format (JSON-friendly room graphs), generated battle maps, wandering foes, alarms; the two starter dungeons |
| `src/ui/dungeon.js` | Expedition screen: fogged room map, fights, search, rest, field medicine, retreat |
| `tests/` | `node --test` suites; `helpers.js` builds headless battles |
| `tools/` | Batch simulators (`npm run sim`, `npm run dsim`) and browser tests (`npm run e2e`) |

## Replays

All randomness goes through one seeded generator. Each battle logs its seed; entering it under *Replay a battle* (with the same setup and choices) replays it exactly. Batch runs use consecutive seeds.

## Roadmap

1. **Foundations** — this repo, modules, build, tests, seeded dice. ✔
2. **Campaign state** — persistent party, rest and recovery (p14), medicine, town, XP advancement. ✔
3. **Dungeons** — room graph, battle map per fight, carry-over of wounds and resources, wandering foes, alarms. ✔
4. **Challenges & the computer GM** — traps, locks, searches; stealth and parley; GM narration.
5. **Rewards & pacing** — loot tables, XP awards, difficulty scaling.
6. **Generators** — dungeons from the Obscure Tales adventure generator; art; optional desktop packaging.
