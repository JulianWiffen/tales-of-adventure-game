// node tools/dungeon-sim.js [dungeon] [runs] — how often pregen companies reach the goal without resting in town
import { DUNGEONS } from '../src/rules/dungeons.js';
import { company, runExpedition } from '../tests/dungeon-helpers.js';
const PARTIES = { fighters: ['squire', 'reiver', 'hearthguard', 'stormpriest'], mixed: ['scout', 'skinwalker', 'hearthwarden', 'youth', 'hermit'], saravar: ['saramerchant', 'griffin', 'motherless', 'nomad', 'stargazer', 'priestmany'], pair: ['merchant', 'heir'] };
const ids = process.argv[2] ? [process.argv[2]] : DUNGEONS.map(d => d.id); const n = +process.argv[3] || 20;
for (const id of ids) { const d = DUNGEONS.find(x => x.id === id);
  for (const [name, p] of Object.entries(PARTIES)) { let ok = 0, dead = 0; const fails = {};
    for (let s = 1; s <= n; s++) { const r = await runExpedition(d, company(p), s); if (r.ok) { ok++; dead += r.dead; } else fails[r.reason] = (fails[r.reason] || 0) + 1; }
    console.log(id.padEnd(8), name.padEnd(9), `reached the goal ${ok}/${n}`.padEnd(24), ok ? `deaths/run ${(dead / ok).toFixed(1)}` : '', JSON.stringify(fails)); } }
