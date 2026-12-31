import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/rules/data.js';
import { buildBattle, runMany, PARTIES } from './helpers.js';

test('every encounter runs to an end without errors', async () => {
  for (const sc of SCENARIOS.filter(s => s.id !== 'custom')) {
    for (const p of Object.values(PARTIES)) {
      const b = buildBattle(sc.id, p, { seed: 7 });
      const r = await b.run();
      assert.ok(r, sc.id);
    }
  }
});

test('the same seed replays the same battle', async () => {
  const a = [], b = [];
  await buildBattle('raid', PARTIES.marchesFighters, { seed: 12345, logs: a }).run();
  await buildBattle('raid', PARTIES.marchesFighters, { seed: 12345, logs: b }).run();
  assert.deepEqual(a, b);
});

test('introductory skirmishes stay gentle', async () => {
  for (const id of ['i-bandits', 'i-goblins', 'i-wolves', 'i-hounds', 'i-barrow']) {
    const r = await runMany(id, PARTIES.marchesFighters, 20, 1000);
    assert.ok(r.A >= 16, `${id}: heroes won ${r.A}/20`);
  }
});
