// Headless battle set-up shared by the tests and the sim tool.
import { ROSTER, SCENARIOS } from '../src/rules/data.js';
import { Unit, Battle } from '../src/rules/engine.js';
import { AI } from '../src/rules/ai.js';

export const PARTIES = {
  marchesFighters: ['squire', 'reiver', 'hearthguard', 'stormpriest'],
  marchesMixed: ['scout', 'skinwalker', 'hearthwarden', 'youth', 'hermit'],
  weakPair: ['merchant', 'heir'],
  saravar: ['saramerchant', 'griffin', 'motherless', 'nomad', 'stargazer', 'priestmany'],
};

export function buildBattle(scId, party, { seed, logs } = {}) {
  const sc = SCENARIOS.find(s => s.id === scId);
  if (!sc) throw new Error('No scenario ' + scId);
  const heroes = sc.maxParty ? party.slice(0, sc.maxParty) : party;
  const units = [];
  heroes.forEach(id => {
    const d = ROSTER.find(r => r.id === id);
    units.push(new Unit(d, 'A'));
    if (d.companion) units.push(new Unit(ROSTER.find(r => r.id === d.companion), 'A', { morale: 'none' }));
  });
  sc.enemies(heroes.length).forEach(e => {
    const d = ROSTER.find(r => r.id === e.id);
    const u = new Unit(d, 'B', { arrive: e.arrive, morale: sc.morale, tac: e.tac });
    if (e.pos) u.placePref = e.pos;
    units.push(u);
  });
  units.forEach(u => { if (u.side === 'A') u.morale = 'none'; });
  return new Battle({ map: sc.map, units, ctrl: { A: AI, B: AI }, opts: { seed, trapped: sc.trapped }, logger: l => logs && logs.push(l.msg) });
}

export async function runMany(scId, party, n, seed0 = 1) {
  const w = { A: 0, B: 0, D: 0 }; let rounds = 0;
  for (let i = 0; i < n; i++) {
    const b = buildBattle(scId, party, { seed: seed0 + i });
    const r = await b.run();
    w[r.winner || 'D']++; rounds += b.round;
  }
  return { ...w, rounds: rounds / n };
}
