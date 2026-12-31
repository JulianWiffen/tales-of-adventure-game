# Obscure Tales — the game

Battles, a character builder and (in progress) solo dungeon crawls for **Obscure Tales**, Julian Wiffen's heroic-fantasy tabletop RPG. The computer plays GM: foes follow the Tactics lines from their stat blocks, and every roll follows the Obscure Tales v1.0.6 rules.


## Just want to play?

Open **`play/obscure-tales.html`** in a browser — it's the whole game in one file, no installation needed. (The `index.html` at the top of the project is only the starting point for the build tools and shows just a title if opened directly.)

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
| `src/rules/checks.js` | Skill checks outside battle: attribute + skill + trait, untrained dice, observation, trap damage through the soak rules |
| `src/rules/challenges.js` | The computer GM's rulings in dungeons: traps, locks, searching, secret doors, stealth, scouting, parley |
| `src/ui/dungeon.js` | Expedition screen: fogged room map, fights, search, rest, field medicine, retreat |
| `tests/` | `node --test` suites; `helpers.js` builds headless battles |
| `tools/` | Batch simulators (`npm run sim`, `npm run dsim`) and browser tests (`npm run e2e`) |

## Replays

All randomness goes through one seeded generator. Each battle logs its seed; entering it under *Replay a battle* (with the same setup and choices) replays it exactly. Batch runs use consecutive seeds.

## Roadmap

1. **Foundations** — this repo, modules, build, tests, seeded dice. ✔
2. **Campaign state** — persistent party, rest and recovery (p14), medicine, town, XP advancement. ✔
3. **Dungeons** — room graph, battle map per fight, carry-over of wounds and resources, wandering foes, alarms. ✔
4. **Challenges & the computer GM** — traps, locks, searches, secret doors; stealth, scouting and parley; narrated rulings with the dice shown. ✔
5. **Rewards & pacing** — loot tables, XP awards, difficulty scaling.
6. **Generators** — dungeons from the Obscure Tales adventure generator; art; optional desktop packaging.

## Challenge rules in brief

- **Traps** roll 3d6 + their hide value against the leader's observation (10 + intellect + cautious + perception, −1 for a helm). Moving carefully lets the best perceiver search actively instead (intellect + perception vs the trap's spot target) but takes twice as long. Trap damage goes through the normal soak and damage-effect rules; the computer allocates the effects.
- **Locks** (Skulduggery, p50): agility + skulduggery vs the lock's target, with forced re-rolls for a skilled maker. A second failure, or a fumble, jams it. Forcing is might + athletics (2 stamina for an advantage die) and is noisy: neighbouring foes become watchful and a wandering-monster check is made.
- **Searching**: intellect + the better of perception or investigate, against each hidden thing in the room.
- **Stealth** (p34): every hero rolls agility + stealth against the best observation among the foes (+3 if they're watchful). Creep past, ambush (the foes are surprised) or send a scout ahead. A fumble means they saw you and you didn't know: they ambush you.
- **Parley** (pp35–40): persuasion with a chosen personality trait (one they like adds an advantage die, one they dislike a disadvantage die and a penalty), deception (with the deceitful trait), or intimidation (vs 10 + presence + bold, +2 per earlier attempt). An empathy check reads what approach will work; a fumble gives totally the wrong idea. Failed attempts add disadvantage dice and patience runs out. Talking your way past earns the same XP as winning the fight.
- Not modelled yet: encumbrance, nudges and re-rolls from abilities, terrain specialists, tools.
