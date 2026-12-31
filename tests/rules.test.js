import test from 'node:test';
import assert from 'node:assert/strict';
import { outcome, roll3, seedRNG, Unit } from '../src/rules/engine.js';
import { ROSTER } from '../src/rules/data.js';

test('outcome table (p6)', () => {
  assert.equal(outcome(14, 12, [5, 5, 4]), 'success');
  assert.equal(outcome(12, 12, [5, 4, 3]), 'balance');
  assert.equal(outcome(18, 12, [6, 4, 2]), 'crit');        // beat by 6
  assert.equal(outcome(13, 12, [6, 6, 1]), 'crit');        // double six
  assert.equal(outcome(14, 12, [1, 1, 6]), 'balance');     // double one on a success
  assert.equal(outcome(10, 12, [6, 6, 1]), 'balance');     // double six on a fail
  assert.equal(outcome(6, 12, [2, 2, 2]), 'fumble');       // missed by 6
  assert.equal(outcome(11, 12, [1, 1, 3]), 'fumble');      // double one on a fail
  assert.equal(outcome(10, 12, [4, 3, 3]), 'fail');
});

test('advantage keeps the best three, disadvantage the worst', () => {
  seedRNG(42);
  for (let i = 0; i < 200; i++) {
    const a = roll3(2); assert.equal(a.all.length, 5); assert.deepEqual([...a.kept].sort(), [...a.all].sort((x, y) => y - x).slice(0, 3).sort());
    const d = roll3(-1); assert.equal(d.all.length, 4); assert.deepEqual([...d.kept].sort(), [...d.all].sort((x, y) => x - y).slice(0, 3).sort());
  }
});

test('pregen soaks match their sheets', () => {
  const want = { squire: 6, scout: 3, skinwalker: 3, hearthwarden: 0, reiver: 7, hearthguard: 6, stormpriest: 7, youth: 4, hermit: 3, merchant: 3, heir: 8 };
  for (const [id, s] of Object.entries(want)) assert.equal(new Unit(ROSTER.find(r => r.id === id), 'A').soakMod(true, false), s, id);
});

test('two-handed weapons add double might', () => {
  const r = new Unit(ROSTER.find(x => x.id === 'reiver'), 'A');
  const gs = r.weapons.find(w => w.key === 'greatsword');
  assert.equal(gs.base + r.might * gs.mm, 24);
});
