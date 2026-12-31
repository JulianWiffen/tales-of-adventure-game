// ===== Campaign rules: a persistent party between encounters =====
// Recovery (p14), medicine (p45–46) and XP awards (p11). Pure logic — the UI lives in ui/campaign.js.
import { roll3, d6, RNG, Unit } from './engine.js';

export const CAMPAIGN_VERSION = 1;

// Conditions that outlast a fight. Everything else on Unit.st (prone, stunned, fear…) clears when it ends.
export const PERSIST = ['armWound', 'legWound', 'armBroken', 'legBroken', 'armSevered', 'legSevered', 'scar', 'oneEye', 'bothEyes', 'throat', 'throatSerious', 'concussed', 'sprain', 'torn', 'baleful', 'armourDamaged', 'bleeding'];
// Medicine targets and healing time once treated (p46). Sprains and torn muscles aren't listed — treated like wounds here.
export const TREATABLE = {
  concussed: [12, 7], throat: [12, 7], scar: [12, 7], armWound: [12, 7], legWound: [12, 7], sprain: [12, 7], torn: [12, 7],
  armBroken: [16, 49], legBroken: [16, 49], throatSerious: [16, 49],
};
export const PERMANENT = ['armSevered', 'legSevered', 'oneEye', 'bothEyes'];
export const COND_NAMES = { armWound: 'Arm wound', legWound: 'Leg wound', armBroken: 'Broken arm', legBroken: 'Broken leg', armSevered: 'Severed arm', legSevered: 'Severed leg', scar: 'Nasty scar', oneEye: 'Blind in one eye', bothEyes: 'Blind', throat: 'Throat injury', throatSerious: 'Serious throat injury', concussed: 'Concussion', sprain: 'Bad sprain', torn: 'Torn muscles', baleful: 'Baleful wounds', armourDamaged: 'Damaged armour', bleeding: 'Bleeding' };

// Town services (silver). Physician: Int 1, Medicine 2, with proper tools.
export const TOWN = { physician: { int: 1, medicine: 2, bandage: 5, treat: 10, treatSerious: 25, staunch: 3 }, smithRepair: 5, shield: { buckler: 5, heater: 10, round: 10, kite: 20 }, potion: 20, javelin: 1, arrows: 1, inn: 1 };

export function resourceRoll(bonus, target) { const r = roll3(0); const tot = r.sum + bonus; return { r, tot, gain: Math.max(0, tot - target) }; }

// ----- making and loading -----
export function newCampaign(name, heroes, silver) {
  return { format: 'obscure-tales-campaign', version: CAMPAIGN_VERSION, id: 'k' + Date.now().toString(36), name, created: new Date().toISOString(), day: 1, silver, heroes, log: [{ day: 1, text: `The company gathers at the Hall of the Warmest Hearth.` }], fights: 0 };
}
// def: engine roster entry made from the hero's build; maxes come from it
export function newHero(build, def) {
  const ammo = {}; new Unit(def, 'A').weapons.forEach(w => { if (w.range && w.ammo < 99) ammo[w.key] = w.ammo; });
  return {
    id: build.id, build, alive: true, xpAwarded: 0,
    state: { hp: def.hp, stm: def.stm, mana: def.mana || 0, st: {}, treated: {}, potions: { heal: (def.potions || {}).heal || 0, stamina: (def.potions || {}).stamina || 0 }, ammo, healsToday: 0, restsToday: 0, meditationsToday: 0, shieldSplinters: 0 },
    companion: def.companion ? { id: def.companion, hp: null, alive: true } : null,
  };
}
export function heroLabel(h) { return h.build.name || 'Unnamed hero'; }
export function healCount(h) { return h.state.healsToday + (h.state.st.baleful || 0); }

// ----- moving state into and out of a battle -----
export function applyToUnit(h, u) {
  const s = h.state;
  u.hp = Math.min(s.hp, u.hpMax); u.stm = Math.min(s.stm, u.stmMax); u.mana = Math.min(s.mana, u.manaMax);
  for (const k of PERSIST) if (s.st[k]) u.st[k] = s.st[k];
  u.potions = { heal: s.potions.heal || 0, stamina: s.potions.stamina || 0 };
  u.weapons.forEach(w => { if (w.range && s.ammo[w.key] != null) w.ammo = s.ammo[w.key]; if (w.range) w.startAmmo = w.ammo; });
  if (u.shield) u.shield.splinters = s.shieldSplinters || 0;
  u.healsToday = s.healsToday;
  u.heroId = h.id;
  return u;
}
export function captureFromUnit(h, u, { won }) {
  const s = h.state;
  s.hp = Math.min(u.hp, u.hpMax); s.stm = Math.max(0, Math.min(u.stm, u.stmMax)); s.mana = Math.max(0, u.mana);
  for (const k of PERSIST) { if (u.st[k]) s.st[k] = u.st[k]; else if (k === 'bleeding') delete s.st[k]; }
  s.potions = { heal: u.potions.heal || 0, stamina: u.potions.stamina || 0 };
  s.healsToday = u.healsToday;
  u.weapons.forEach(w => {
    if (!w.range) return;
    const before = w.startAmmo != null ? w.startAmmo : w.ammo;
    const used = Math.max(0, before - w.ammo);
    // after a win the field can be searched: thrown weapons come back, about half the arrows and bolts
    const back = won ? (w.thrownOnly ? used : Math.floor(used / 2)) : 0;
    s.ammo[w.key] = w.ammo + back;
  });
  if (u.shield) s.shieldSplinters = u.shield.splinters || 0;
  if (u.out === 'dead') { h.alive = false; s.hp = Math.min(s.hp, -1); }
  return { dead: u.out === 'dead', down: !!u.out && u.out !== 'fled' };
}

// ----- recovery (p14) -----
// 30 minutes' rest: stamina resource roll vs 8, +2 for each earlier rest today
export function shortRest(h) {
  const s = h.state, def = h._def; const target = 8 + 2 * s.restsToday;
  const { tot, gain } = resourceRoll(def.a[0] + (def.sk.endurance || 0) - (def.t.energetic || 0), target);
  const g = Math.min(gain, def.stm - s.stm); s.stm += g; s.restsToday++;
  if (s.stm > 0 && h.stmOut) h.stmOut = false;
  return { tot, target, gain: g };
}
// a night's rest: hit points and mana resource rolls vs 8; stamina restored; the day's counters reset
export function overnight(h, { goodBed = false } = {}) {
  const s = h.state, def = h._def; const out = {};
  if (!h.alive) return out;
  s.healsToday = 0; s.restsToday = 0; s.meditationsToday = 0;
  const target = 8 + 2 * (s.st.baleful || 0);
  const relaxed = -(def.t.energetic || 0);
  if (s.st.bleeding) { out.bled = Math.min(3, s.hp + 1); s.hp -= out.bled; if (s.hp < 0) { h.alive = false; out.died = true; return out; } }
  const hp = resourceRoll(def.a[0] + (def.sk.endurance || 0) + relaxed, target);
  out.hp = Math.min(hp.gain, def.hp - s.hp); s.hp += out.hp;
  const mp = resourceRoll(def.a[2] + (def.sk.meditation || 0) + relaxed, 8);
  out.mana = Math.min(mp.gain, (def.mana || 0) - s.mana); s.mana += out.mana;
  s.stm = def.stm;
  return out;
}
// advancing a day also lets treated injuries finish healing
export function healInjuries(c, h) {
  const s = h.state; const healed = [];
  for (const [k, day] of Object.entries(s.treated || {})) {
    if (c.day >= day) { delete s.st[k]; delete s.treated[k]; healed.push(COND_NAMES[k] || k); }
  }
  return healed;
}
// medicine (p46): healer = { int, medicine, tools }
export function bandage(healer, h) {
  const s = h.state, def = h._def; const target = 8 + 2 * healCount(h);
  const r = roll3(healer.tools === false ? -1 : 0); const tot = r.sum + healer.int + healer.medicine; const gain = Math.max(0, tot - target);
  const g = Math.min(gain, def.hp - s.hp); s.hp += g; s.healsToday++;
  return { tot, target, gain: g };
}
export function staunch(healer, h) {
  const s = h.state; const target = 13 + 2 * healCount(h);
  const r = roll3(healer.tools === false ? -1 : 0); const tot = r.sum + healer.int + healer.medicine; s.healsToday++;
  if (tot >= target) delete s.st.bleeding;
  return { tot, target, ok: tot >= target };
}
export function treat(c, healer, h, key) {
  const s = h.state; const [base, days] = TREATABLE[key]; const target = base + 2 * healCount(h);
  const r = roll3(healer.tools === false ? -1 : 0); const tot = r.sum + healer.int + healer.medicine; s.healsToday++;
  const ok = tot >= target;
  if (ok) { const crit = tot - target >= 6; s.treated = s.treated || {}; s.treated[key] = c.day + (crit ? Math.ceil(days * 2 / 3) : days); }
  return { tot, target, ok, healsOn: ok ? s.treated[key] : null };
}
export function drinkPotion(h, kind) {
  const s = h.state, def = h._def;
  if (!(s.potions[kind] > 0)) return null;
  s.potions[kind]--; s.healsToday++;
  if (kind === 'heal') { const g = Math.min(6, def.hp - s.hp); s.hp += g; return g; }
  const g = Math.min(4, def.stm - s.stm); s.stm += g; return g;
}

// ----- rewards (p11): 2–5 xp per encounter or challenge, by how hard it was -----
export function encounterXP(sc, won) {
  if (!won) return 1;
  if (sc.group === 'intro') return 2;
  if (sc.group === 'croak') return sc.id === 'village' ? 5 : 4;
  return 3;
}
// placeholder spoils until loot tables arrive (M5): a few silver per beaten foe
export function encounterSilver(foesBeaten) { let s = 0; for (let i = 0; i < foesBeaten; i++) s += d6(); return s; }

export function logEvent(c, text) { c.log.push({ day: c.day, text }); if (c.log.length > 300) c.log.splice(0, c.log.length - 300); }
export { RNG };

// Life Binding outside battle: Treat Lesser Wounds (2 mana) — Int + art vs 8 + 2 × heals today; heals the margin
export function canHealSpell(h) { return h.alive && (h._def.spells || []).includes('treatLesser') && h.state.mana >= 2 && (h._def.sk.lifebinding || 0) > 0; }
export function castHeal(caster, h) {
  const target = 8 + 2 * healCount(h); const r = roll3(0); const tot = r.sum + caster._def.a[2] + (caster._def.sk.lifebinding || 0);
  caster.state.mana -= 2; h.state.healsToday++;
  const g = Math.min(Math.max(0, tot - target), h._def.hp - h.state.hp); h.state.hp += g;
  return { tot, target, gain: g };
}
// the company's own healer for bandaging in the field (no surgeon's tools: a disadvantage die)
export function fieldHealer(heroes) {
  let best = null;
  for (const h of heroes) { if (!h.alive || h.state.hp <= 0) continue; const v = h._def.a[2] + (h._def.sk.medicine || 0); if (!best || v > best.v) best = { h, v, int: h._def.a[2], medicine: h._def.sk.medicine || 0, tools: false }; }
  return best;
}
