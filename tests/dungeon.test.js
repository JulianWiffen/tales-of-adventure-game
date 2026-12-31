import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../src/rules/data.js';
import { DUNGEONS, generateMap, foeCount, roomMap } from '../src/rules/dungeons.js';
import { company, runExpedition } from './dungeon-helpers.js';

test('dungeon data is well formed', () => {
  for (const d of DUNGEONS) {
    assert.ok(d.rooms[d.start], d.id + ' start');
    assert.ok(Object.values(d.rooms).some(r => r.goal), d.id + ' goal');
    for (const [id, r] of Object.entries(d.rooms)) {
      for (const e of r.exits) { assert.ok(d.rooms[e], `${d.id}.${id} → ${e}`); assert.ok(d.rooms[e].exits.includes(id), `${d.id}: ${e} links back to ${id}`); }
      const foes = [...(r.fight ? r.fight.foes : []), ...(r.alarm ? r.alarm.foes : [])];
      for (const f of foes) assert.ok(ROSTER.some(x => x.id === f.id), `${d.id}.${id}: foe ${f.id}`);
      const m = roomMap(d, id, r, 3); assert.equal(m.length, 16); assert.ok(m.every(row => row.length === 26));
    }
  }
});

test('foe counts scale with the party', () => {
  assert.equal(foeCount({ per: 1, plus: -1, min: 1 }, 1), 1);
  assert.equal(foeCount({ per: 1, plus: -1, min: 1 }, 4), 3);
  assert.equal(foeCount({ per: 0.75, min: 2 }, 4), 3);
  assert.equal(foeCount({ n: 2 }, 6), 2);
});

test('generated battle maps leave the entry rows open', () => {
  for (const t of ['cave', 'barrow', 'webs', 'marsh', 'village', 'hut', 'forest']) for (let s = 1; s < 20; s++) {
    const m = generateMap(t, s); assert.ok(!/[RHT]/.test(m[15].slice(6, 20)) && !/[RHT]/.test(m[0].slice(6, 20)), `${t} ${s}`);
  }
});

test('a capable company usually clears the barrow', async () => {
  const d = DUNGEONS.find(x => x.id === 'barrow'); let ok = 0;
  for (let s = 1; s <= 12; s++) { const r = await runExpedition(d, company(['squire', 'reiver', 'hearthguard', 'stormpriest']), s); if (r.ok) ok++; }
  assert.ok(ok >= 8, `cleared ${ok}/12`);
});
