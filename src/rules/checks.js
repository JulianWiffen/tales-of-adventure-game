// ===== Skill checks outside battle (rules pp6–10, Skills pp18–50) =====
// Pure rules: no DOM. Everything returns plain objects with the dice and the sums, so the UI can show its working.
import { roll3, outcome, diceStr, OUT_NAME, rerollDie, Unit, Battle } from './engine.js';
import { AI } from './ai.js';
import { OPEN_MAP, SKILL_NAMES } from './data.js';
import * as K from './campaign.js';

const ATTR = { might: 0, agility: 1, intellect: 2, presence: 3 };
// personality trait poles: name → [engine key, sign] (pairs always sum to zero)
const POLES = { bold: ['bold', 1], cautious: ['bold', -1], mystical: ['mystic', 1], sceptical: ['mystic', -1], energetic: ['energetic', 1], relaxed: ['energetic', -1], methodical: ['spontaneous', -1], spontaneous: ['spontaneous', 1], honest: ['honest', 1], deceitful: ['honest', -1], trusting: ['trusting', 1], suspicious: ['trusting', -1], modest: ['modest', 1], proud: ['modest', -1], amicable: ['amicable', 1], reserved: ['amicable', -1], forgiving: ['vengeful', -1], vengeful: ['vengeful', 1], generous: ['generous', 1], prudent: ['generous', -1], temperate: ['temperate', 1], indulgent: ['temperate', -1] };
export const TRAIT_LIST = Object.keys(POLES);
export const traitName = t => t[0].toUpperCase() + t.slice(1);
// Learned skills can be tried untrained with two disadvantage dice; magical skills not at all (p18)
const LEARNED = ['arcaneLore', 'herbalism', 'locationLore', 'medicine', 'monsterLore', 'ride', 'sailing', 'skulduggery', 'wildernessLore'];
const MAGICAL = ['assensing', 'dispelling', 'divination', 'shielding', 'runecarving'];
const NAMES = Object.assign({}, SKILL_NAMES, { skulduggery: 'Skulduggery', deception: 'Deception', empathy: 'Empathy', investigate: 'Investigate', medicine: 'Medicine', monsterLore: 'Monster Lore', wildernessLore: 'Wilderness Lore', arcaneLore: 'Arcane Lore', assensing: 'Assensing' });
export const skillName = k => NAMES[k] || k;

export function trait(def, name) { const p = POLES[name]; if (!p) return 0; return (p[1] * ((def.t || {})[p[0]] || 0)) || 0; }
export function attr(def, a) { return (def.a || [0, 0, 0, 0])[ATTR[a]] || 0; }
export function skill(def, s) { return (def.sk || {})[s] || 0; }
// traits the character can show (positive value), for choosing a persuasion approach
export function positiveTraits(def) { return TRAIT_LIST.filter(t => trait(def, t) > 0); }
// Observation (p11): 10 + intellect + cautious + perception, −1 for a helm
export function observation(def) { return 10 + attr(def, 'intellect') + trait(def, 'cautious') + skill(def, 'perception') - (def.helm ? 1 : 0); }

// One check. spec = { attr, skill, target, adv, extra:[[label, value]], reroll (forced re-rolls of the best die, e.g. a skilled crafter) }
export function check(def, spec) {
  const parts = [];
  const a = attr(def, spec.attr); if (a) parts.push([spec.attr, a]);
  let adv = spec.adv || 0; const notes = [];
  if (spec.skill) {
    const s = skill(def, spec.skill);
    if (s) parts.push([skillName(spec.skill).toLowerCase(), s]);
    else if (MAGICAL.includes(spec.skill)) return { impossible: true, text: `${def.name} has no training in ${skillName(spec.skill)}.` };
    else if (LEARNED.includes(spec.skill)) { adv -= 2; notes.push('untrained −2 dice'); }
    if ((spec.skill === 'perception') && def.helm) parts.push(['helm', -1]);
  }
  for (const [k, v] of spec.extra || []) if (v) parts.push([k, v]);
  if (spec.adv) notes.push(`${spec.adv > 0 ? '+' : ''}${spec.adv} ${Math.abs(spec.adv) === 1 ? 'die' : 'dice'}${spec.advWhy ? ' (' + spec.advWhy + ')' : ''}`);
  const r = roll3(adv);
  for (let i = 0; i < (spec.reroll || 0); i++) { const [o, n] = rerollDie(r, 'high'); notes.push(`forced re-roll ${o}→${n}`); }
  const mod = parts.reduce((s, p) => s + p[1], 0);
  const tot = r.sum + mod; const out = outcome(tot, spec.target, r.kept);
  const ok = out === 'success' || out === 'crit' || out === 'balance' && tot >= spec.target;
  const calc = `3d6 ${diceStr(r)} = ${r.sum}${parts.length ? ' ' + parts.map(([k, v]) => `${v >= 0 ? '+' : '−'}${Math.abs(v)} ${k}`).join(' ') : ''} = ${tot} vs ${spec.target}${notes.length ? ' (' + notes.join('; ') + ')' : ''} — ${OUT_NAME[out]}`;
  return { r, mod, tot, target: spec.target, out, ok, calc, who: def.name };
}
// An opposed-style roll for a hazard: 3d6 + bonus vs a target
export function hazardRoll(bonus, target, adv = 0) {
  const r = roll3(adv); const tot = r.sum + bonus; const out = outcome(tot, target, r.kept);
  return { r, tot, target, out, ok: tot >= target, calc: `3d6 ${diceStr(r)} = ${r.sum} +${bonus} = ${tot} vs ${target}` };
}

// Pick the hero best suited to a check (or the one the player chose)
export function bestFor(heroes, spec, chosenId) {
  const fit = heroes.filter(h => h.alive && h.state.hp > 0);
  if (chosenId) { const h = fit.find(x => x.id === chosenId); if (h) return h; }
  const score = h => { const d = h._def; let v = attr(d, spec.attr) + skill(d, spec.skill) + (spec.traits ? Math.max(0, ...spec.traits.map(t => trait(d, t))) : 0); if (!skill(d, spec.skill) && LEARNED.includes(spec.skill)) v -= 3; if (spec.skill === 'perception' && d.helm) v -= 1; return v; };
  return [...fit].sort((a, b) => score(b) - score(a))[0] || null;
}

// ----- damage outside battle: reuse the battle engine's soak and damage-effect rules -----
// opts: { armour, legOnly, label }. Returns { lines, short, dead, down }.
export async function hurtHero(h, dmg, opts = {}) {
  const lines = [];
  const u = K.applyToUnit(h, new Unit(h._def, 'A')); u.morale = 'none';
  const b = new Battle({ map: OPEN_MAP, units: [u], ctrl: { A: AI, B: AI }, opts: {}, logger: l => lines.push(l.msg.trim()) });
  u.placed = true; u.pos = { x: 1, y: 1 };
  const hp0 = u.hp;
  await b.soakHit(u, dmg, { armour: opts.armour !== false, legOnly: !!opts.legOnly, label: opts.label });
  const r = K.captureFromUnit(h, u, { won: true });
  return { lines, short: Math.max(0, hp0 - u.hp), dead: r.dead, down: r.down || u.hp <= 0 };
}
// A trap or hazard's attack roll against the hero's missile defence
export function missileDef(def) { return 10 + attr(def, 'agility') + skill(def, 'dodge'); }
