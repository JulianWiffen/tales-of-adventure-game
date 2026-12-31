import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../src/rules/data.js';
import { seedRNG } from '../src/rules/engine.js';
import { check, observation, trait, hurtHero } from '../src/rules/checks.js';
import * as C from '../src/rules/challenges.js';
import { DUNGEONS, newExpedition } from '../src/rules/dungeons.js';
import { company } from './dungeon-helpers.js';

const def = id => ROSTER.find(r => r.id === id);
const camp = ids => ({ heroes: company(ids), silver: 100, log: [], day: 1, fights: 0 });
const barrow = DUNGEONS.find(d => d.id === 'barrow'), shrine = DUNGEONS.find(d => d.id === 'shrine');

test('derived scores and traits follow the rulebook', () => {
  assert.equal(observation(def('scout')), 12); // 10 + int 0 + cautious 1 + perception 1
  assert.equal(observation(def('hearthguard')), 10 + 0 + 2 + 1 - 1); // helm −1
  assert.equal(trait(def('scout'), 'deceitful'), 1);
  assert.equal(trait(def('reiver'), 'cautious'), 0);
});

test('untrained learned skills take two disadvantage dice; magical ones are impossible', () => {
  seedRNG(5);
  const r = check(def('reiver'), { attr: 'agility', skill: 'skulduggery', target: 12 });
  assert.equal(r.r.all.length, 5); assert.match(r.calc, /untrained/);
  const s = check(def('scout'), { attr: 'agility', skill: 'skulduggery', target: 12 });
  assert.equal(s.r.all.length, 3);
  assert.ok(check(def('reiver'), { attr: 'intellect', skill: 'assensing', target: 10 }).impossible);
});

test('trap damage outside battle uses soak and damage effects', async () => {
  seedRNG(11); const c = camp(['merchant']); const h = c.heroes[0]; let hurt = 0;
  for (let i = 0; i < 10 && h.alive; i++) { const before = h.state.hp; const r = await hurtHero(h, 22, { label: 'test' }); assert.ok(r.lines.length); hurt += before - h.state.hp; }
  assert.ok(hurt > 0);
});

test('careful movement finds traps more often than blundering in', async () => {
  let careful = 0, careless = 0;
  for (let s = 1; s <= 60; s++) {
    seedRNG(s); let c = camp(['squire', 'scout']), x = C.ensure(newExpedition(barrow));
    if ((await C.enterRoom(c, barrow, x, 'ante', true)).spotted) careful++;
    seedRNG(s); c = camp(['squire', 'scout']); x = C.ensure(newExpedition(barrow)); x.lead = c.heroes[0].id;
    if ((await C.enterRoom(c, barrow, x, 'ante', false)).spotted) careless++;
  }
  assert.ok(careful > careless, `${careful} vs ${careless}`);
});

test('hidden treasure and secret doors can be found by searching', () => {
  let found = 0;
  for (let s = 1; s <= 30; s++) { seedRNG(s); const c = camp(['skinwalker']); const x = C.ensure(newExpedition(barrow)); x.room = 'niche'; C.searchRoom(c, barrow, x); if (C.knownExits(barrow, x, 'niche').includes('crypt')) found++; }
  assert.ok(found > 0 && found < 30, `found ${found}/30`);
});

test('locks: picking, jamming and forcing', () => {
  seedRNG(3); const c = camp(['scout', 'reiver']); const x = C.ensure(newExpedition(shrine)); x.room = 'hut'; x.cleared.push('hut');
  const key = 'treasure:hut'; assert.equal(C.treasureState(shrine, x, 'hut'), 'locked');
  for (let i = 0; i < 5 && !x.unlocked.includes(key) && !x.jammed.includes(key); i++) C.pickLock(c, shrine, x, key, c.heroes[0].id);
  for (let i = 0; i < 20 && !x.unlocked.includes(key); i++) C.forceLock(c, shrine, x, key, c.heroes[1].id);
  assert.ok(x.unlocked.includes(key)); assert.equal(C.treasureState(shrine, x, 'hut'), 'looted');
  // the crypt door can only be forced
  const xb = C.ensure(newExpedition(barrow)); assert.ok(C.doorLocked(barrow, xb, 'hall', 'crypt'));
  assert.equal(C.lockInfo(barrow, xb, 'door:crypt|hall').lock.pick, false);
});

test('talking: a won parley clears the way; a lost one starts a fight', () => {
  let won = 0, fights = 0;
  for (let s = 1; s <= 40; s++) {
    seedRNG(s); const c = camp(['heir', 'merchant']); const x = C.ensure(newExpedition(shrine)); x.room = 'guard';
    for (let i = 0; i < 4; i++) { const r = C.talk(c, shrine, x, 'persuade:none', null, false); if (r.won) { C.applyParleyWin(c, shrine, x, r.effect); won++; break; } if (r.lost) { assert.equal(C.applyParleyLoss(c, shrine, x, r.effect).fight, true); fights++; break; } }
    if (x.peace.includes('guard')) assert.ok(x.cleared.includes('guard'));
  }
  assert.ok(won > 0 && fights > 0, `won ${won}, fights ${fights}`);
  // the grey lady reveals the crawlway
  seedRNG(2); const c = camp(['heir']); const x = C.ensure(newExpedition(barrow)); x.room = 'niche';
  const w = C.applyParleyWin(c, barrow, x, 'reveal'); assert.ok(C.knownExits(barrow, x, 'niche').includes('crypt')); assert.equal(C.treasureState(barrow, x, 'niche'), 'open'); assert.ok(w.xp > 0);
});

test('stealth: sneaking past or ambushing', () => {
  let passed = 0, spotted = 0;
  for (let s = 1; s <= 40; s++) { seedRNG(s); const c = camp(['scout', 'skinwalker']); const x = C.ensure(newExpedition(barrow)); x.room = 'hall'; const r = C.sneak(c, barrow, x, 'creep'); if (r.passed) passed++; else { spotted++; assert.ok(r.fight); assert.ok(x.aware.hall); } }
  assert.ok(passed > spotted, `${passed} passed, ${spotted} spotted`);
  seedRNG(9); const c = camp(['reiver']); const x = C.ensure(newExpedition(barrow)); x.room = 'hall'; const r = C.sneak(c, barrow, x, 'ambush'); assert.ok(r.fight); assert.ok(['B', 'A', null].includes(r.surprise));
});

test('dungeon features are well formed', () => {
  for (const d of DUNGEONS) {
    for (const o of d.doors || []) { const [a, b] = o.between; assert.ok(d.rooms[a] && d.rooms[b], `${d.id} door`); assert.ok(d.rooms[a].exits.includes(b) && d.rooms[b].exits.includes(a), `${d.id} door ${a}-${b} is a real exit`); }
    for (const [id, r] of Object.entries(d.rooms)) {
      if (r.trap) assert.ok(r.trap.battle || r.trap.save || r.trap.attack, `${d.id}.${id} trap does something`);
      if (r.parley) { assert.ok(r.parley.success && r.parley.fail && r.parley.who, `${d.id}.${id} parley`); for (const t of [...(r.parley.likes || []), ...(r.parley.dislikes || [])]) assert.ok(trait({ t: { bold: 1 } }, t) !== undefined && ['bold','cautious','mystical','sceptical','energetic','relaxed','methodical','spontaneous','honest','deceitful','trusting','suspicious','modest','proud','amicable','reserved','forgiving','vengeful','generous','prudent','temperate','indulgent'].includes(t), t); }
    }
  }
});
