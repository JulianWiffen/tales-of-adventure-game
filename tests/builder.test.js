import test from 'node:test';
import assert from 'node:assert/strict';
import { blankChar, costs, derived, toDef, silver } from '../src/ui/builder.js';
import { Unit } from '../src/rules/engine.js';

test('Isabelle the Daring matches the worked example (pp16–17)', () => {
  const b = blankChar(); b.name = 'Isabelle the Daring';
  b.a = { might: 0, agility: 2, intellect: 1, presence: 1 };
  b.tr = { bold: 2, energetic: 2, honest: -2, modest: -2 };
  b.sk = { athletics: 2, stealth: 2, dodge: 1, deception: 1, skulduggery: 1, investigate: 1 };
  b.gear = { weapons: [{ key: 'shortsword', grip: '1h', primary: true }], armour: 'light', helm: false, shield: 'none', javelins: 0, quiver: false, heal: 0, stamina: 0 };
  assert.equal(costs(b).total, 100);
  assert.deepEqual(derived(b), { hp: 12, stm: 20, mana: 8 });
  const u = new Unit(toDef(b), 'A');
  assert.equal(u.meleeDef(null), 13); assert.equal(u.missileDef(null), 13); assert.equal(u.magicDef(), 11); assert.equal(u.soakMod(true, false), 3);
  assert.equal(u.weapon.base + u.might, 18);
  assert.equal(silver(b), 33);
});

test('hand-and-a-half from 1H skill in two hands', () => {
  const r = blankChar(); r.name = 'Test'; r.a.might = 2; r.sk.h1 = 2; r.up.hhFrom1H = 1; r.up.berserk = 2;
  r.gear.weapons = [{ key: 'longsword', grip: '2h', primary: true }];
  const u = new Unit(toDef(r), 'A');
  assert.equal(u.weapon.skill, 'h1');
  assert.equal(u.weapon.base + u.might * u.weapon.mm, 25);
  assert.equal(costs(r).total, 59);
});
