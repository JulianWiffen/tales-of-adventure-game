// Headless expedition: the company walks to the goal, fighting each room, resting when tired.
import { ROSTER } from '../src/rules/data.js';
import { Unit, Battle } from '../src/rules/engine.js';
import { AI } from '../src/rules/ai.js';
import * as K from '../src/rules/campaign.js';
import { roomFoes, roomMap, newExpedition } from '../src/rules/dungeons.js';
import { fromDef, toDef } from '../src/ui/builder.js';

export function company(ids) { return ids.map(id => { const b = fromDef(ROSTER.find(r => r.id === id)); const def = toDef(b); const h = K.newHero(b, def); h._def = def; return h; }); }
function route(d) { // BFS from start to goal
  const goal = Object.keys(d.rooms).find(k => d.rooms[k].goal); const prev = { [d.start]: null }; const q = [d.start];
  while (q.length) { const r = q.shift(); for (const e of d.rooms[r].exits) if (!(e in prev)) { prev[e] = r; q.push(e); } }
  const path = []; for (let r = goal; r; r = prev[r]) path.unshift(r); return path;
}
export async function runExpedition(d, heroes, seed = 1) {
  const x = newExpedition(d); let fights = 0;
  for (const roomId of route(d)) {
    const up = heroes.filter(h => h.alive && h.state.hp > 0);
    if (!up.length) return { ok: false, fights, reason: 'fallen' };
    // rest if the company is spent
    if (up.some(h => h.state.stm < h._def.stm / 2)) up.forEach(h => K.shortRest(h));
    up.forEach(h => { if (h.state.hp < h._def.hp * 0.5 && h.state.potions.heal) K.drinkPotion(h, 'heal'); });
    const foes = roomFoes(d, x, roomId, up.length); if (!foes.length) continue;
    const room = d.rooms[roomId];
    const pairs = up.map(h => [h, K.applyToUnit(h, new Unit(h._def, 'A'))]);
    const units = [...pairs.map(p => p[1]), ...foes.map(f => { const u = new Unit(ROSTER.find(r => r.id === f.id), 'B', { arrive: f.arrive, morale: room.fight.morale, tac: f.tac }); if (f.pos) u.placePref = f.pos; return u; })];
    units.forEach(u => { if (u.side === 'A') u.morale = 'none'; });
    const b = new Battle({ map: roomMap(d, roomId, room, seed), units, ctrl: { A: AI, B: AI }, opts: { seed: seed * 101 + fights, trapped: room.fight.trapped } });
    const r = await b.run(); fights++;
    pairs.forEach(([h, u]) => K.captureFromUnit(h, u, { won: r.winner === 'A' }));
    if (r.winner !== 'A') return { ok: false, fights, reason: 'beaten in ' + room.name };
    x.cleared.push(roomId);
  }
  return { ok: true, fights, dead: heroes.filter(h => !h.alive).length };
}
