import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER, SCENARIOS } from '../src/rules/data.js';
import { Unit, Battle, seedRNG } from '../src/rules/engine.js';
import { AI } from '../src/rules/ai.js';
import * as K from '../src/rules/campaign.js';
import { fromDef, toDef, costs } from '../src/ui/builder.js';

const mk = id => { const b = fromDef(ROSTER.find(r => r.id === id)); const def = toDef(b); const h = K.newHero(b, def); h._def = def; return h; };

test('every pregen converts to a valid build with the same soak and hit points', () => {
  for (const r of ROSTER.filter(x => x.pc && x.set !== 'custom')) {
    const b = fromDef(r); const u0 = new Unit(r, 'A'), u1 = new Unit(toDef(b), 'A');
    assert.ok(costs(b).total <= b.budget, r.id);
    assert.equal(u1.soakMod(true, false), u0.soakMod(true, false), r.id + ' soak');
    assert.equal(u1.hpMax, (3 + r.a[0] + (r.sk.endurance || 0)) * 4, r.id + ' hp');
  }
});

test('wounds, injuries and ammunition carry out of a battle and back in', () => {
  const h = mk('scout'); const u = K.applyToUnit(h, new Unit(h._def, 'A'));
  const bow = u.weapons.find(w => w.key === 'crossbow'); assert.equal(bow.ammo, 20);
  u.hp = 9; u.stm = 4; u.st.legWound = true; u.st.prone = true; bow.ammo = 14;
  K.captureFromUnit(h, u, { won: true });
  assert.equal(h.state.hp, 9); assert.equal(h.state.st.legWound, true); assert.equal(h.state.st.prone, undefined);
  assert.equal(h.state.ammo.crossbow, 17, 'half of 6 spent bolts recovered after a win');
  const u2 = K.applyToUnit(h, new Unit(h._def, 'A'));
  assert.equal(u2.hp, 9); assert.ok(u2.st.legWound); assert.equal(u2.weapons.find(w => w.key === 'crossbow').ammo, 17);
});

test('a night’s rest restores stamina, rolls hit points and resets the day', () => {
  seedRNG(5); const h = mk('reiver'); h.state.hp = 5; h.state.stm = 0; h.state.healsToday = 3;
  const r = K.overnight(h);
  assert.equal(h.state.stm, h._def.stm); assert.equal(h.state.healsToday, 0);
  assert.ok(h.state.hp >= 5 && h.state.hp <= h._def.hp); assert.equal(h.state.hp, 5 + r.hp);
});

test('treated injuries heal after their time; healing gets harder through the day', () => {
  seedRNG(9); const c = K.newCampaign('t', [], 0); const h = mk('heir'); h.state.st.armWound = true;
  const healer = { int: 10, medicine: 10 };
  const t1 = K.treat(c, healer, h, 'armWound'); assert.ok(t1.ok); assert.equal(t1.target, 12);
  const t2 = K.bandage(healer, h); assert.equal(t2.target, 10, '+2 for the earlier healing today');
  c.day = t1.healsOn - 1; assert.deepEqual(K.healInjuries(c, h), []);
  c.day = t1.healsOn; assert.deepEqual(K.healInjuries(c, h), ['Arm wound']); assert.equal(h.state.st.armWound, undefined);
});

test('a company fights three encounters in a row without resting', async () => {
  const heroes = ['squire', 'reiver', 'hearthguard', 'stormpriest'].map(mk);
  for (const [i, id] of ['i-goblins', 'i-wolves', 'i-bandits'].entries()) {
    const sc = SCENARIOS.find(s => s.id === id); const fit = heroes.filter(h => h.alive && h.state.hp > 0);
    const pairs = fit.map(h => [h, K.applyToUnit(h, new Unit(h._def, 'A'))]);
    const foes = sc.enemies(fit.length).map(f => new Unit(ROSTER.find(r => r.id === f.id), 'B', { arrive: f.arrive, morale: sc.morale }));
    const units = [...pairs.map(p => p[1]), ...foes]; units.forEach(u => { if (u.side === 'A') u.morale = 'none'; });
    const b = new Battle({ map: sc.map, units, ctrl: { A: AI, B: AI }, opts: { seed: 300 + i } });
    const r = await b.run();
    pairs.forEach(([h, u]) => K.captureFromUnit(h, u, { won: r.winner === 'A' }));
  }
  const worn = heroes.some(h => h.state.hp < h._def.hp || h.state.stm < h._def.stm);
  assert.ok(worn, 'three fights leave a mark');
});
