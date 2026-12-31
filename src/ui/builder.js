import { WEAPONS, WEAPON_GROUPS, SPELLS, ART_NAMES, ROSTER } from '../rules/data.js';
import { clamp, Unit } from '../rules/engine.js';
import { $, esc, store, S, scenario, renderSetup, bar } from './app.js';

// ===== Obscure Tales — CHARACTER BUILDER (rules: Building a Character, pp11–17, Skills, Supporting Abilities, Arms & Armour) =====
export const B_ATTRS = [['might', 'Might', 'Strength and stamina: damage, soak, hit points'], ['agility', 'Agility', 'Accuracy, dodging and initiative'], ['intellect', 'Intellect', 'Mental agility; casting spells'], ['presence', 'Presence', 'Charm, will and magic defence']];
// [left pole, right pole, engine key, sign applied to the left-pole value]
export const B_TRAITS = [['Bold', 'Cautious', 'bold', 1, 'Added to initiative; cautious to spotting dangers'], ['Mystical', 'Sceptical', 'mystic', 1, 'Mystical adds to mana; sceptical to magic defence'], ['Energetic', 'Relaxed', 'energetic', 1, 'Energetic adds to stamina'], ['Methodical', 'Spontaneous', 'spontaneous', -1, 'Spontaneous resists Bewilder'], ['Honest', 'Deceitful', 'honest', 1, ''], ['Trusting', 'Suspicious', 'trusting', 1, ''], ['Modest', 'Proud', 'modest', 1, ''], ['Amicable', 'Reserved', 'amicable', 1, ''], ['Forgiving', 'Vengeful', 'vengeful', -1, 'Vengeful adds to intimidation'], ['Generous', 'Prudent', 'generous', 1, ''], ['Temperate', 'Indulgent', 'temperate', 1, '']];
// skill key, name, xp per level, group, used in battle?
export const B_SKILLS = [
  ['h1', '1H Melee', 5, 'Combat', 1], ['h2', '2H Melee', 5, 'Combat', 1], ['thrown', 'Thrown Weapon', 5, 'Combat', 1], ['proj', 'Projectile Weapon', 5, 'Combat', 1], ['shield', 'Shield', 5, 'Combat', 1], ['brawl', 'Brawl', 5, 'Combat', 1],
  ['athletics', 'Athletics', 5, 'General', 1], ['dodge', 'Dodge', 5, 'General', 1], ['endurance', 'Endurance', 5, 'General', 1], ['perception', 'Perception', 5, 'General', 1], ['stealth', 'Stealth', 5, 'General', 0], ['craft', 'Craft', 2, 'General', 0],
  ['deception', 'Deception', 5, 'Social', 0], ['empathy', 'Empathy', 5, 'Social', 0], ['intimidate', 'Intimidate', 5, 'Social', 1], ['investigate', 'Investigate', 5, 'Social', 0], ['persuasion', 'Persuasion', 5, 'Social', 1],
  ['arcaneLore', 'Arcane Lore', 2, 'Learned', 0], ['herbalism', 'Herbalism', 5, 'Learned', 0], ['locationLore', '(Location) Lore', 2, 'Learned', 0], ['medicine', 'Medicine', 5, 'Learned', 0], ['monsterLore', 'Monster Lore', 2, 'Learned', 0], ['ride', 'Ride', 2, 'Learned', 0], ['sailing', 'Sailing', 2, 'Learned', 0], ['skulduggery', 'Skulduggery', 5, 'Learned', 0], ['wildernessLore', 'Wilderness Lore', 2, 'Learned', 0],
  ['assensing', 'Assensing', 5, 'Magical skills', 0], ['dispelling', 'Dispelling', 5, 'Magical skills', 1], ['divination', 'Divination', 10, 'Magical skills', 0], ['meditation', 'Meditation', 5, 'Magical skills', 0], ['shielding', 'Arcane Shielding', 5, 'Magical skills', 1], ['runecarving', 'Runecarving', 10, 'Magical skills', 0],
  ['aeromancy', 'Aeromancy', 10, 'Magical arts', 1], ['animalism', 'Animalism', 10, 'Magical arts', 0], ['enchantment', 'Enchantment', 10, 'Magical arts', 1], ['entropomancy', 'Entropomancy', 10, 'Magical arts', 1], ['geomancy', 'Geomancy', 10, 'Magical arts', 1], ['hydromancy', 'Hydromancy', 10, 'Magical arts', 1], ['illusion', 'Illusion', 10, 'Magical arts', 1], ['lifebinding', 'Life Binding', 10, 'Magical arts', 1], ['pyromancy', 'Pyromancy', 10, 'Magical arts', 1], ['verdant', 'Verdant Weaving', 10, 'Magical arts', 0], ['woundweaving', 'Wound Weaving', 10, 'Magical arts', 0],
];
// upgrades & supporting abilities: key, name, cost (per level if lv), max level, prerequisite(b) -> '' or reason, simulated?
export const B_UPS = [
  ['hhFrom1H', 'Hand-and-a-half (1H) — use 1H Melee for 1-or-2-handed weapons held in two hands', 5, 1, b => b.sk.h1 ? '' : 'needs 1H Melee', 1, '1H Melee'],
  ['hhFrom2H', 'Hand-and-a-half (2H) — use 2H Melee for 1-or-2-handed weapons held in one hand', 5, 1, b => b.sk.h2 ? '' : 'needs 2H Melee', 1, '2H Melee'],
  ['graceful', 'Graceful Parries — weapon parries cost 1 stamina', 10, 1, b => b.sk.h1 || b.sk.h2 ? '' : 'needs a melee skill', 1, 'Weapon skills'],
  ['stylish', 'Stylish Manoeuvres — a second advantage / disadvantage die', 10, 1, b => b.sk.h1 || b.sk.h2 || b.sk.brawl ? '' : 'needs a melee skill', 1, 'Weapon skills'],
  ['maintain', 'Maintain Position — manoeuvres last until your next turn', 20, 1, b => b.sk.h1 || b.sk.h2 ? '' : 'needs a melee skill', 1, 'Weapon skills'],
  ['masterfulParries', 'Masterful Parries — your parry makes the attacker re-roll their highest die', 20, 1, b => Math.max(b.sk.h1 || 0, b.sk.h2 || 0, b.sk.shield || 0) >= 2 ? '' : 'needs a weapon or shield skill of 2', 1, 'Weapon skills'],
  ['masterfulStrikes', 'Masterful Strikes — re-roll your lowest die when you press', 20, 1, b => Math.max(b.sk.h1 || 0, b.sk.h2 || 0, b.sk.brawl || 0) >= 2 ? '' : 'needs a weapon skill of 2', 1, 'Weapon skills'],
  ['bodyguard', 'Bodyguard — parry for an adjacent ally', 10, 1, b => (b.sk.h1 || 0) >= 2 || (b.sk.shield || 0) >= 2 ? '' : 'needs 1H Melee 2 or Shield 2', 1, 'Weapon skills'],
  ['powerfulBlows', 'Powerful Blows — +1 damage with two hands (II: +2)', 5, 2, (b, l) => !b.sk.h2 ? 'needs 2H Melee' : l >= 2 && (b.sk.h2 || 0) < 2 ? 'level II needs 2H Melee 2' : '', 1, '2H Melee', true],
  ['whirlingDoom', 'Whirling Doom — foes who attack you next round take −1 and risk a free attack', 10, 1, b => b.sk.h2 ? '' : 'needs 2H Melee', 1, '2H Melee'],
  ['mightyThrower', 'Mighty Thrower — +1 damage with thrown weapons (II: +2)', 10, 2, (b, l) => !b.sk.thrown ? 'needs Thrown Weapon' : l >= 2 && (b.sk.thrown || 0) < 2 ? 'level II needs Thrown 2' : '', 1, 'Thrown', true],
  ['distanceThrower', 'Distance Thrower — double thrown ranges', 10, 1, b => b.sk.thrown ? '' : 'needs Thrown Weapon', 1, 'Thrown'],
  ['powerfulDraw', 'Powerful Draw — +1 damage with bows (II: +2)', 10, 2, b => b.sk.proj ? '' : 'needs Projectile Weapon', 1, 'Projectile', true],
  ['longShot', 'Long Shot — double projectile ranges', 10, 1, b => b.sk.proj ? '' : 'needs Projectile Weapon', 1, 'Projectile'],
  ['readyToParry', 'Ready to Parry — shield parries after the free one cost 1 stamina', 20, 1, b => (b.sk.shield || 0) >= 2 ? '' : 'needs Shield 2', 1, 'Shield'],
  ['readyForMissiles', 'Ready for Missiles — use your shield for missile defence', 10, 1, b => b.sk.shield ? '' : 'needs Shield', 1, 'Shield'],
  ['shieldWall', 'Shield Wall — +level to shield skill beside another shield', 2, 3, b => b.sk.shield ? '' : 'needs Shield', 1, 'Shield'],
  ['quickFeet', 'Quick on Your Feet — dodging costs 2 stamina', 10, 1, b => b.sk.dodge ? '' : 'needs Dodge', 1, 'Dodge'],
  ['hitTheDirt', 'Hit the Dirt — dodge a missile by diving prone (attacker takes a disadvantage die)', 10, 1, b => b.sk.dodge ? '' : 'needs Dodge', 1, 'Dodge'],
  ['longWinded', 'Long Winded — pushing an athletics roll costs 1 stamina, not 2', 10, 1, b => b.sk.athletics ? '' : 'needs Athletics', 1, 'Athletics'],
  ['fearfulPresence', 'Fearful Presence — intimidated foes go straight to afraid', 10, 1, b => b.sk.intimidate ? '' : 'needs Intimidate', 1, 'Intimidate'],
  ['inspirational', 'Inspirational — rally allies (+1 to their skill rolls)', 10, 1, b => b.sk.persuasion ? '' : 'needs Persuasion', 1, 'Persuasion'],
  ['mysticBodyguard', 'Mystical Bodyguard — magical parry for an adjacent ally', 5, 1, b => b.sk.shielding ? '' : 'needs Arcane Shielding', 1, 'Arcane Shielding'],
  ['tough', 'Tough — +level to soak', 5, 3, () => '', 1, 'Supporting abilities', true],
  ['berserk', 'Berserk — rage for +level might (1 stamina a round, no spells)', 3, 3, () => '', 1, 'Supporting abilities', true],
  ['backstab', 'Backstab — +level damage vs distracted foes (double with light weapons)', 2, 4, () => '', 1, 'Supporting abilities', true],
  ['deadly', 'Deadly With (weapon type) — +level damage on a critical', 3, 3, () => '', 1, 'Supporting abilities', true],
  ['quick', 'Quick — +level to initiative', 5, 3, () => '', 1, 'Supporting abilities', true],
  ['alert', 'Alert — +level to observation', 5, 3, () => '', 1, 'Supporting abilities', true],
  ['incMana', 'Increased Mana — +4 mana per level', 5, 3, () => '', 1, 'Supporting abilities', true],
  ['formation', 'Formation Fighting — +level to attack beside another who has it', 2, 3, () => '', 1, 'Supporting abilities', true],
  ['ringingBlows', 'Ringing Blows — parries against you cost +1 stamina', 10, 1, b => (b.a.might || 0) >= 3 ? '' : 'needs Might 3', 1, 'Supporting abilities'],
  ['powerOfPeace', 'Power of Peace — never use weapons; mana ×1.5', 5, 1, () => '', 1, 'Supporting abilities'],
  ['unfettered', 'Unfettered Mana — wear no armour; mana ×1.5', 5, 1, () => '', 1, 'Supporting abilities'],
];
export const B_GEAR = { shortsword: 8, dagger: 2, club: 0, handaxe: 1, longsword: 10, mace: 5, battleaxe: 5, spear: 1, greatsword: 15, greatclub: 0, greataxe: 12, quarterstaff: 0, shortbow: 15, longbow: 30, crossbow: 30, sling: 1, javelin: 1 };
export const B_ARMOUR = { none: [0, 0, 0, 'None'], light: [3, 0, 25, 'Light (stiff leather, chainmail shirt)'], medium: [5, 1, 80, 'Medium (hauberk, scale, brigandine)'], heavy: [7, 2, 200, 'Heavy (plate)'] };
export const B_SHIELD = { none: [0, 'No shield'], buckler: [5, 'Buckler'], heater: [10, 'Heater / targe'], kite: [20, 'Kite / tower (−1 to attacks)'] };
export const AI_ROLES = { aggressive: 'Charges in and hits hard', duelist: 'Fencer — manoeuvres then strikes', guardian: 'Shield-bearer protecting friends', archer: 'Shoots, aiming when it can', skirmisher: 'Throws first, then closes', caster: 'Casts spells from the back', support: 'Heals and buffs allies', leader: 'Rallies allies, fights when engaged', balanced: 'All-rounder' };

export const pyr = (per, l) => per * l * (l + 1) / 2;
export const attrCost = v => v > 0 ? pyr(10, v) : v === -1 ? -5 : v === -2 ? -15 : 0;
export function blankChar() { return { id: 'c' + Date.now().toString(36), name: '', concept: '', budget: 100, a: { might: 0, agility: 0, intellect: 0, presence: 0 }, tr: {}, sk: {}, up: {}, pkg: [], spells: [], wild: {}, deadlyType: 'swords', gear: { weapons: [], armour: 'light', helm: false, shield: 'none', javelins: 0, quiver: false, heal: 0, stamina: 0 }, ai: 'balanced' }; }
export function customChars() { return store.get('customPCs', []); }
export function saveCustom(c) { const L = customChars().filter(x => x.id !== c.id); L.push(c); store.set('customPCs', L); syncRoster(); }
export function deleteCustom(id) { store.set('customPCs', customChars().filter(x => x.id !== id)); S.party = S.party.filter(x => x !== id); syncRoster(); }
export function syncRoster() { for (let i = ROSTER.length - 1; i >= 0; i--) if (ROSTER[i].set === 'custom') ROSTER.splice(i, 1); customChars().forEach(c => ROSTER.push(toDef(c))); }

export function artSpells(art) { return Object.entries(SPELLS).filter(([k, s]) => s.art === art).map(([k]) => k); }
export function costs(c) {
  const out = { attrs: 0, skills: 0, ups: 0, magic: 0 };
  for (const [k] of B_ATTRS) out.attrs += attrCost(c.a[k] || 0);
  for (const [k, , per] of B_SKILLS) out.skills += pyr(per, c.sk[k] || 0);
  for (const [k, , per, , , , , lv] of B_UPS) { const l = c.up[k] || 0; out.ups += lv ? pyr(per, l) : per * l; }
  out.magic += 10 * c.pkg.length;
  out.magic += 2 * c.spells.filter(s => !c.pkg.includes(SPELLS[s].art)).length;
  for (const [s, l] of Object.entries(c.wild)) out.magic += pyr(5, l);
  out.total = out.attrs + out.skills + out.ups + out.magic;
  return out;
}
export function silver(c) {
  const g = c.gear; let s = 0;
  g.weapons.forEach(w => s += B_GEAR[w.key] || 0);
  s += g.javelins * 1; if (g.quiver) s += 1; s += B_ARMOUR[g.armour][2]; if (g.helm) s += 15; s += B_SHIELD[g.shield][0]; s += 20 * (g.heal + g.stamina);
  return s;
}
export function traitVal(c, key, sign) { return (c.tr[key] || 0); }
export function derived(c) {
  const t = k => { const T = B_TRAITS.find(x => x[2] === k); return T ? (c.tr[k] || 0) : 0; };
  const M = c.a.might, A = c.a.agility, I = c.a.intellect, P = c.a.presence;
  const hp = (3 + M + (c.sk.endurance || 0)) * 4;
  const stm = Math.max(0, (3 + M + t('energetic') + (c.sk.endurance || 0)) * 4);
  let mana = Math.max(0, (I + P + t('mystic') + (c.up.incMana || 0)) * 4);
  const mult = (c.up.powerOfPeace ? .5 : 0) + (c.up.unfettered ? .5 : 0); mana = Math.floor(mana * (1 + mult));
  return { hp, stm, mana };
}
export function problems(c) {
  const P = []; const cs = costs(c); const d = derived(c);
  if (cs.total > c.budget) P.push(`${cs.total - c.budget} XP over budget`);
  if (!BT && silver(c) > 100) P.push(`${silver(c) - 100} silver over the 100 you start with`);
  for (const [k, , , , , , , ] of B_UPS) { const l = c.up[k] || 0; if (!l) continue; const u = B_UPS.find(x => x[0] === k); const why = u[4](c, l); if (why) P.push(`${u[1].split(' —')[0]}: ${why}`); }
  c.spells.forEach(s => { if (!(c.sk[SPELLS[s].art] || 0) && !c.wild[s]) P.push(`${SPELLS[s].name} needs ${ART_NAMES[SPELLS[s].art]} 1`); });
  c.pkg.forEach(a => { if (!(c.sk[a] || 0)) P.push(`The ${ART_NAMES[a]} package needs ${ART_NAMES[a]} 1`); });
  if (c.up.powerOfPeace && c.gear.weapons.length) P.push('Power of Peace: carry no weapons');
  if (c.up.unfettered && c.gear.armour !== 'none') P.push('Unfettered Mana: wear no armour');
  if (c.gear.weapons.some(w => w.key === 'longbow') && c.a.might < 1) P.push('A longbow needs Might 1');
  if (c.gear.weapons.filter(w => w.offhand).length > 1) P.push('Only one off-hand weapon');
  if (c.gear.weapons.some(w => w.offhand) && c.gear.shield !== 'none') P.push('An off-hand weapon and a shield can’t both be used');
  if (!c.name.trim()) P.push('Give them a name');
  return P;
}
// turn a build into a roster entry the battle engine understands
export function toDef(c) {
  const d = derived(c); const g = c.gear;
  const ab = {};
  const map = { graceful: 'graceful', stylish: 'stylish', maintain: 'maintain', bodyguard: 'bodyguard', powerfulBlows: 'powerfulBlows', whirlingDoom: 'whirlingDoom', mightyThrower: 'mightyThrower', distanceThrower: 'distanceThrower', powerfulDraw: 'powerfulDraw', longShot: 'longShot', readyToParry: 'readyToParry', readyForMissiles: 'readyForMissiles', shieldWall: 'shieldWall', quickFeet: 'quickFeet', fearfulPresence: 'fearfulPresence', inspirational: 'inspirational', mysticBodyguard: 'mysticBodyguard', tough: 'tough', berserk: 'berserk', backstab: 'backstab', quick: 'quick', alert: 'alert', ringingBlows: 'ringingBlows', masterfulParries: 'masterfulParries', masterfulStrikes: 'masterfulStrikes', hitTheDirt: 'hitTheDirt', longWinded: 'longWinded', formation: 'formation' };
  for (const [k, v] of Object.entries(map)) if (c.up[k]) ab[v] = c.up[k];
  if (c.up.deadly) ab.deadly = { [c.deadlyType]: c.up.deadly };
  if (c.up.powerOfPeace) ab.noWeapons = 1;
  const need = B_ARMOUR[g.armour][1]; if (c.a.might < need) ab.encumbered = need - c.a.might;
  const t = {}; B_TRAITS.forEach(([, , k, sign]) => { const v = c.tr[k] || 0; if (v) t[k] = v; });
  const sk = {}; for (const [k] of B_SKILLS) if (c.sk[k]) sk[k] = c.sk[k];
  Object.entries(c.wild).forEach(([s, l]) => { const art = SPELLS[s] && SPELLS[s].art; if (art) sk[art] = Math.max(sk[art] || 0, l); });
  const spells = [...new Set([...c.pkg.flatMap(artSpells), ...c.spells, ...Object.keys(c.wild)])].filter(s => SPELLS[s]);
  const sorted = [...g.weapons].sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
  const w = sorted.map(x => {
    const base = WEAPONS[x.key]; const ov = {};
    if (x.offhand) ov.offhand = true;
    if (base.hh) { if (x.grip === '2h') { ov.grip = '2h'; ov.skill = c.up.hhFrom1H && (c.sk.h1 || 0) > (c.sk.h2 || 0) ? 'h1' : 'h2'; } else { ov.grip = '1h'; ov.skill = c.up.hhFrom2H && (c.sk.h2 || 0) > (c.sk.h1 || 0) ? 'h2' : 'h1'; } }
    return [x.key, ov];
  });
  if (g.javelins) w.push(['javelin', { ammo: g.javelins }]);
  const words = c.name.split(/\s+/).filter(w => w && !/^(the|of|a|an|de|von|van)$/i.test(w)); const glyph = ((words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'PC').slice(0, 2)) || 'PC').toUpperCase();
  return { id: c.id, set: 'custom', pc: 1, name: c.name || 'Unnamed hero', glyph, a: [c.a.might, c.a.agility, c.a.intellect, c.a.presence], sk, ab, t, arm: B_ARMOUR[g.armour][0], helm: g.helm ? 1 : 0, sh: g.shield === 'none' ? undefined : g.shield, w, hp: d.hp, stm: d.stm, mana: d.mana, spells, potions: { heal: g.heal, stamina: g.stamina }, ai: c.ai, blurb: c.concept || 'A hero of your own making.' };
}
export function guessRole(c) {
  if (c.pkg.length || Object.keys(c.wild).length) return c.pkg.includes('lifebinding') ? 'support' : 'caster';
  const r = c.gear.weapons.find(w => ['shortbow', 'longbow', 'crossbow', 'sling'].includes(w.key)); if (r && (c.sk.proj || 0) >= (c.sk.h1 || 0)) return 'archer';
  if (c.gear.javelins) return 'skirmisher'; if (c.up.inspirational) return 'leader'; if (c.gear.shield !== 'none') return 'guardian'; if (c.up.stylish) return 'duelist';
  return 'aggressive';
}

// ---------- builder UI ----------
export let BC = null; // character being edited
// BT: training context when the builder is used to advance a campaign hero (purchases can only go up; no shopping)
export let BT = null;
export function openBuilder(id, opts = {}) {
  const ex = id && customChars().find(x => x.id === id);
  BC = opts.build ? JSON.parse(JSON.stringify(opts.build)) : ex ? JSON.parse(JSON.stringify(ex)) : blankChar();
  BT = opts.training || null;
  S.view = 'builder'; renderBuilder();
}
function lockVal(id) {
  if (!BT) return -Infinity; const L = BT.locked; const [kind, k] = id.split(':');
  if (kind === 'a') return L.a[k] || 0; if (kind === 's') return L.sk[k] || 0; if (kind === 'u') return L.up[k] || 0;
  return -Infinity;
}
export function stepper(id, v, { min = 0, max = 5, cost = '', label = '' } = {}) {
  min = Math.max(min, lockVal(id));
  return `<span class="stp" role="group" aria-label="${esc(label)}"><button class="x" data-st="${id}" data-d="-1" ${v <= min ? 'disabled' : ''} aria-label="Lower">−</button><b>${v}</b><button class="x" data-st="${id}" data-d="1" ${v >= max ? 'disabled' : ''} aria-label="Raise">+</button></span>${cost !== '' ? `<span class="cst">${cost}</span>` : ''}`;
}
// turn a roster entry (e.g. a pregen) into a build the builder can edit and advance
export function fromDef(def) {
  const c = blankChar(); c.id = def.set === 'custom' ? def.id : 'p-' + def.id + '-' + Date.now().toString(36);
  c.name = def.name; c.concept = def.blurb || ''; c.ai = def.ai || 'balanced';
  [c.a.might, c.a.agility, c.a.intellect, c.a.presence] = def.a;
  c.sk = Object.assign({}, def.sk); c.tr = Object.assign({}, def.t || {});
  const ab = def.ab || {};
  for (const [k] of B_UPS) if (ab[k] && typeof ab[k] === 'number') c.up[k] = ab[k];
  if (ab.noWeapons) c.up.powerOfPeace = 1;
  if (ab.deadly) { const [k, v] = Object.entries(ab.deadly)[0]; c.up.deadly = v; c.deadlyType = WEAPON_GROUPS[k] ? k : (Object.keys(WEAPON_GROUPS).find(g => WEAPON_GROUPS[g].includes(k)) || 'swords'); }
  const spells = def.spells || [];
  const arts = [...new Set(spells.map(s => SPELLS[s] && SPELLS[s].art).filter(Boolean))];
  for (const a of arts) { if (a === 'shielding') { c.spells.push(...spells.filter(s => SPELLS[s].art === a)); continue; } const all = artSpells(a); if (all.every(s => spells.includes(s)) || spells.filter(s => SPELLS[s].art === a).length >= 3) { c.pkg.push(a); if (!c.sk[a]) c.sk[a] = 1; } else c.spells.push(...spells.filter(s => SPELLS[s].art === a)); }
  const armKey = Object.entries(B_ARMOUR).find(([k, v]) => v[0] === def.arm);
  c.gear = { weapons: [], armour: armKey ? armKey[0] : 'light', helm: !!def.helm, shield: def.sh && B_SHIELD[def.sh] ? def.sh : (def.sh === 'round' ? 'heater' : 'none'), javelins: 0, quiver: false, heal: (def.potions || {}).heal || 0, stamina: (def.potions || {}).stamina || 0 };
  (def.w || []).forEach((w, i) => { const [key, ov] = Array.isArray(w) ? w : [w, {}]; if (key === 'javelin') { c.gear.javelins = ov.ammo || 3; return; } if (B_GEAR[key] === undefined) return; c.gear.weapons.push({ key, grip: ov.grip === '2h' ? '2h' : '1h', offhand: !!ov.offhand, primary: !c.gear.weapons.some(x => x.primary) && !ov.offhand }); if (WEAPONS[key].bow || key === 'crossbow') c.gear.quiver = true; });
  c.budget = Math.max(100, costs(c).total);
  return c;
}
export function renderBuilder() {
  const c = BC; const cs = costs(c); const d = derived(c); const ag = silver(c);
  const groups = [...new Set(B_SKILLS.map(s => s[3]))];
  const upGroups = [...new Set(B_UPS.map(u => u[6]))];
  const arts = B_SKILLS.filter(s => s[3] === 'Magical arts');
  const def = toDef(c); const probe = new Unit(def, 'A');
  const P = problems(c);
  const wRows = c.gear.weapons.map((w, i) => { const W = WEAPONS[w.key]; return `<div class="brow"><span><b>${esc(W.name)}</b> <span class="muted small">${B_GEAR[w.key]}s · ${W.base}${W.mm === 0 ? '' : W.mm === 2 ? ' + 2×might' : ' + might'}${W.range || W.thrown ? ` · ${(W.ranged || W.thrown || W.thrownOnly).join('/')}m` : ''}</span></span><span class="row" style="gap:6px">
     ${W.hh ? `<label class="small"><input type="checkbox" data-grip="${i}" ${w.grip === '2h' ? 'checked' : ''}> two hands</label>` : ''}${W.light ? `<label class="small"><input type="checkbox" data-off="${i}" ${w.offhand ? 'checked' : ''}> off-hand</label>` : ''}
     <label class="small"><input type="radio" name="prim" data-prim="${i}" ${w.primary ? 'checked' : ''}> in hand</label><button class="x" data-wrm="${i}" aria-label="Remove">✕</button></span></div>`; }).join('');
  const left = c.budget - cs.total, sLeft = 100 - ag;
  const secXP = n => `<span class="secxp">${n} XP</span>`;
  $('#app').innerHTML = `<div class="toolbar"><button id="bBack">${BT ? "← Back to town" : "← Back to the muster"}</button><span class="sc" style="font-size:22px">${BT ? "Training — " + esc(c.name) : "Character builder"}</span>${BT ? `<span class="small muted">Purchases already made are locked. Spend the XP your adventures have earned.</span>` : ""}</div>
  <div class="xpstrip ${left < 0 ? 'over' : ''}" role="status" aria-live="polite">
   <div><span class="lbl">XP spent</span><span class="big">${cs.total}</span><span class="muted"> of ${c.budget}</span></div>
   <div><span class="lbl">${left < 0 ? 'Over budget' : 'XP left'}</span><span class="big ${left < 0 ? 'foe' : 'ally'}">${Math.abs(left)}</span></div>
   <div class="parts small muted">Attributes ${cs.attrs} · Skills ${cs.skills} · Upgrades ${cs.ups} · Magic ${cs.magic}</div>
   ${BT ? "" : `<div><span class="lbl">Silver</span><span class="big ${sLeft < 0 ? 'foe' : ''}">${ag}</span><span class="muted"> of 100${sLeft >= 0 ? ` · ${sLeft} left` : ` · ${-sLeft} over`}</span></div>`}
  </div>
  <div class="builder"><div class="bmain">
   <section class="panel"><h2>Concept</h2><div class="opts"><label>Name<input id="bName" value="${esc(c.name)}" placeholder="e.g. Isabelle the Daring" maxlength="40"></label><label>${BT ? "Total XP earned" : "Starting XP"}<input id="bBudget" type="number" min="0" step="5" value="${c.budget}" ${BT ? "disabled" : ""}></label></div>
    <label class="small muted" style="display:block;margin-top:8px">Concept — a motivation, something for a fight, something outside one, a source of information<textarea id="bConcept" rows="2" maxlength="300">${esc(c.concept)}</textarea></label></section>
   <section class="panel"><h2>Attributes ${secXP(cs.attrs)}</h2><p class="small muted">10 XP × the level bought (Might 2 costs 10 + 20). Starting at −1 refunds 5 XP, at −2 refunds 15.</p>
    ${B_ATTRS.map(([k, n, why]) => `<div class="brow"><span><b>${n}</b> <span class="muted small">${why}</span></span>${stepper('a:' + k, c.a[k], { min: -2, max: 5, cost: attrCost(c.a[k]) < 0 ? 'refund ' + (-attrCost(c.a[k])) : attrCost(c.a[k]) + ' XP', label: n })}</div>`).join('')}</section>
   <section class="panel"><h2>Personality</h2><p class="small muted">Pairs always sum to zero; no trait above +2 at the start. Setting three or four is plenty.</p>
    ${B_TRAITS.map(([L, R, k, sign, why]) => { const v = (c.tr[k] || 0) * sign; return `<div class="brow trait"><span class="tl ${v > 0 ? 'on' : ''}">${L} ${v > 0 ? '+' + v : ''}</span><input type="range" min="-2" max="2" step="1" value="${v}" data-tr="${k}" data-sign="${sign}" aria-label="${L} or ${R}"><span class="tr ${v < 0 ? 'on' : ''}">${R} ${v < 0 ? '+' + (-v) : ''}</span>${why ? `<span class="muted small why">${why}</span>` : ''}</div>`; }).join('')}</section>
   <section class="panel"><h2>Skills ${secXP(cs.skills)}</h2><p class="small muted">Cost per level × the level bought. Skills marked ◆ matter in the battle simulator.</p>
    <div class="bcols">${groups.map(g => `<div><h3>${g}</h3>${B_SKILLS.filter(s => s[3] === g).map(([k, n, per, , sim]) => `<div class="brow"><span>${sim ? '◆ ' : ''}${n} <span class="muted small">${per}/lvl</span></span>${stepper('s:' + k, c.sk[k] || 0, { max: 5, cost: (c.sk[k] ? pyr(per, c.sk[k]) + ' XP' : ''), label: n })}</div>`).join('')}</div>`).join('')}</div></section>
   <section class="panel"><h2>Upgrades and supporting abilities ${secXP(cs.ups)}</h2><p class="small muted">◆ = used in battles. Greyed ones need a skill first.</p>
    <div class="bcols">${upGroups.map(g => `<div><h3>${g}</h3>${B_UPS.filter(u => u[6] === g).map(([k, n, per, max, pre, sim, , lv]) => { const l = c.up[k] || 0; const why = pre(c, Math.max(1, l + (l < max ? 1 : 0))); const blocked = !l && why; return `<div class="brow ${blocked ? 'blocked' : ''}"><span>${sim ? '◆ ' : ''}${esc(n)} <span class="muted small">${per} XP${lv ? '/lvl' : ''}${blocked ? ' — ' + why : ''}</span>${k === 'deadly' && l ? ` <select data-deadly="1">${Object.keys(WEAPON_GROUPS).map(x => `<option ${c.deadlyType === x ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}</span>${stepper('u:' + k, l, { max: blocked ? 0 : max, cost: l ? (lv ? pyr(per, l) : per * l) + ' XP' : '', label: n })}</div>`; }).join('')}</div>`).join('')}</div></section>
   <section class="panel"><h2>Magic ${secXP(cs.magic)}</h2><p class="small muted">Buy an art in Skills first. Each art’s basic spells come as a package for 10 XP, or 2 XP a spell. A wild talent gives one spell without the art (5 XP × level).</p>
    ${arts.map(([art, n, , , sim]) => { const sp = artSpells(art); const has = c.sk[art] || 0; if (!sp.length) return `<div class="brow blocked"><span>${n} <span class="muted small">— spells not in the simulator yet</span></span></div>`;
      return `<div class="artbox ${has ? '' : 'blocked'}"><div class="brow"><span><b>${n}</b> ${has ? `rank ${has}` : '<span class="muted small">— no ranks yet</span>'}</span><label class="small"><input type="checkbox" data-pkg="${art}" ${c.pkg.includes(art) ? 'checked' : ''} ${has ? '' : 'disabled'}> basic package (10 XP)</label></div>
      <div class="spells">${sp.map(s => { const inPkg = c.pkg.includes(art); const own = inPkg || c.spells.includes(s); return `<label class="small sp ${own ? 'own' : ''}" title="${esc(SPELLS[s].desc)}"><input type="checkbox" data-spell="${s}" ${own ? 'checked' : ''} ${inPkg || !has ? 'disabled' : ''}> ${esc(SPELLS[s].name)} <span class="muted">${SPELLS[s].cost} mana</span>${!has ? ` <button class="x small" data-wild="${s}">${c.wild[s] ? 'wild talent ✓' : 'wild talent'}</button>` : ''}</label>`; }).join('')}</div></div>`; }).join('')}</section>
   ${BT ? `<section class="panel"><h2>Equipment</h2><p class="small muted">Kit is bought and repaired in town between adventures.</p></section>` : `   <section class="panel"><h2>Equipment <span class="secxp">${ag} silver</span></h2><p class="small muted">100 silver to start. One weapon is in hand when the fight begins; switching costs an action.</p>
    <div class="row"><select id="bWeap">${Object.entries(B_GEAR).filter(([k]) => k !== 'javelin').map(([k, s]) => `<option value="${k}">${esc(WEAPONS[k].name)} — ${s}s</option>`).join('')}</select><button id="bAddW">Add weapon</button></div>
    <div style="margin:8px 0">${wRows || '<p class="muted small">No weapons yet.</p>'}</div>
    <div class="opts"><label>Armour<select id="bArm">${Object.entries(B_ARMOUR).map(([k, [v, m, s, n]]) => `<option value="${k}" ${c.gear.armour === k ? 'selected' : ''}>${n} — soak +${v}, might ${m}, ${s}s</option>`).join('')}</select></label>
     <label>Shield<select id="bSh">${Object.entries(B_SHIELD).map(([k, [s, n]]) => `<option value="${k}" ${c.gear.shield === k ? 'selected' : ''}>${n}${s ? ' — ' + s + 's' : ''}</option>`).join('')}</select></label>
     <label><span><input type="checkbox" id="bHelm" ${c.gear.helm ? 'checked' : ''}> Helmet (+1 soak, −1 perception) — 15s</span></label>
     <label><span><input type="checkbox" id="bQuiv" ${c.gear.quiver ? 'checked' : ''}> Quiver of 20 arrows or bolts — 1s</span></label></div>
    <div class="brow"><span>Javelins <span class="muted small">1s each</span></span>${stepper('g:javelins', c.gear.javelins, { max: 6, label: 'Javelins' })}</div>
    <div class="brow"><span>Hesfanor (heals 6 hp) <span class="muted small">20s</span></span>${stepper('g:heal', c.gear.heal, { max: 4, label: 'Healing potions' })}</div>
    <div class="brow"><span>Ospesmorine (restores 4 stamina) <span class="muted small">20s</span></span>${stepper('g:stamina', c.gear.stamina, { max: 4, label: 'Stamina potions' })}</div></section>
`}
   <section class="panel"><h2>In battle</h2><label class="small muted">When the computer plays them<select id="bAi">${Object.entries(AI_ROLES).map(([k, v]) => `<option value="${k}" ${c.ai === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label> <button id="bGuess" class="x">Suggest from the build</button></section>
  </div>
  <aside class="bside"><div class="panel sheet"><div class="row"><span class="seal">${esc(def.glyph)}</span><div><div class="sc" style="font-size:22px;color:var(--ink)">${esc(c.name || 'Unnamed hero')}</div><div class="small muted">${esc(c.concept || '')}</div></div></div>
    <div class="xpbar"><span>XP</span><span class="bar"><i style="width:${Math.min(100, cs.total / Math.max(1, c.budget) * 100)}%;${cs.total > c.budget ? 'background:var(--foe)' : ''}"></i></span><b>${cs.total} / ${c.budget}</b></div>
    <div class="small muted">Attributes ${cs.attrs} · skills ${cs.skills} · upgrades ${cs.ups} · magic ${cs.magic}</div>
    <div class="xpbar"><span>Silver</span><span class="bar"><i style="width:${Math.min(100, ag)}%;${ag > 100 ? 'background:var(--foe)' : ''}"></i></span><b>${ag} / 100</b></div>
    <table class="dtab"><tbody>
     <tr><td>Hit points</td><td class="n">${d.hp}</td><td class="muted small">(3 + might + endurance) × 4</td></tr>
     <tr><td>Stamina</td><td class="n">${d.stm}</td><td class="muted small">(3 + might + energetic + endurance) × 4</td></tr>
     <tr><td>Mana</td><td class="n">${d.mana}</td><td class="muted small">(int + pres + mystical + inc. mana) × 4</td></tr>
     <tr><td>Initiative</td><td class="n">+${c.a.agility + (c.tr.bold || 0) + (c.up.quick || 0)}</td><td class="muted small">agility + bold</td></tr>
     <tr><td>Observation</td><td class="n">${10 + c.a.intellect - (c.tr.bold || 0) + (c.sk.perception || 0) + (c.up.alert || 0) - (c.gear.helm ? 1 : 0)}</td><td class="muted small">10 + int + cautious + perception</td></tr>
     <tr><td>Melee defence</td><td class="n">${probe.meleeDef(null)}</td><td class="muted small">best of dodge, parry, shield</td></tr>
     <tr><td>Missile defence</td><td class="n">${probe.missileDef(null)}</td><td></td></tr>
     <tr><td>Magic defence</td><td class="n">${probe.magicDef()}</td><td class="muted small">10 + pres + sceptical + shielding</td></tr>
     <tr><td>Soak</td><td class="n">+${probe.soakMod(true, false)}</td><td class="muted small">${probe.soakParts(true, false).filter(p => p[1]).map(([k, v]) => k + ' ' + v).join(', ')}</td></tr>
    </tbody></table>
    <div class="small">${probe.weapons.map((w, i) => `${i === probe.ready ? '<b>' : ''}${esc(w.name)} +${probe.agi + (w.natural ? probe.skill('brawl') : probe.skill(w.skill)) + (w.hitBonus || 0)} / ${w.base + (w.mm === 0 ? 0 : probe.might * (w.mm || 1)) + ((w.grip === '2h' || (w.twoH && !w.range)) ? (probe.ab.powerfulBlows || 0) : 0) + (w.bow ? (probe.ab.powerfulDraw || 0) : 0)}${w.grip === '2h' ? ' (two hands)' : ''}${w.offhand ? ' (off-hand)' : ''}${i === probe.ready ? '</b>' : ''}`).join(' · ') || '<span class="muted">Unarmed</span>'}${def.ab.encumbered ? `<br><span class="foe">Armour too heavy for their might: −${def.ab.encumbered} die on attacks.</span>` : ''}</div>
    ${def.spells.length ? `<div class="small" style="margin-top:6px">Spells: ${def.spells.map(s => esc(SPELLS[s].name)).join(', ')}</div>` : ''}
    ${P.length ? `<div class="warnbox">${P.map(p => `<div>• ${esc(p)}</div>`).join('')}</div>` : '<div class="okbox">Ready for adventure.</div>'}
    ${BT ? `<div class="choices" style="margin-top:10px"><button class="primary" id="bTrainDone" ${cs.total > c.budget ? 'disabled' : ''}>Finish training</button><button id="bTrainCancel">Cancel — keep them as they were</button></div>` : `<div class="choices" style="margin-top:10px"><button class="primary" id="bSave">Save character</button><button id="bFight">Save and take them into battle</button>${customChars().some(x => x.id === c.id) ? '<button id="bDel">Delete this character</button>' : ''}<button id="bExport">Export as JSON</button><button id="bImport">Import JSON</button></div>`}
  </div></aside></div>`;
  bindBuilder();
}
export function bindBuilder() {
  const c = BC; const re = () => renderBuilder();
  $('#bBack').onclick = () => { if (BT) { const t = BT; BT = null; return t.onCancel(); } S.view = 'setup'; renderSetup(); };
  if (BT) { const t = BT; $('#bTrainDone').onclick = () => { if (costs(c).total > c.budget) return toast('That’s more XP than they have.'); BT = null; t.onSave(JSON.parse(JSON.stringify(c))); }; $('#bTrainCancel').onclick = () => { BT = null; t.onCancel(); }; }
  $('#bName').onchange = e => { c.name = e.target.value; re(); };
  $('#bConcept').onchange = e => { c.concept = e.target.value; re(); };
  $('#bBudget').onchange = e => { c.budget = Math.max(0, +e.target.value || 0); re(); };
  document.querySelectorAll('[data-st]').forEach(el => el.onclick = () => {
    const [kind, k] = el.dataset.st.split(':'); const dlt = +el.dataset.d;
    if (dlt < 0 && BT) { const cur = kind === 'a' ? c.a[k] : kind === 's' ? (c.sk[k] || 0) : kind === 'u' ? (c.up[k] || 0) : null; if (cur !== null && cur <= lockVal(el.dataset.st)) return; }
    if (kind === 'a') c.a[k] = clamp((c.a[k] || 0) + dlt, -2, 5);
    if (kind === 's') { c.sk[k] = clamp((c.sk[k] || 0) + dlt, 0, 5); if (!c.sk[k]) { delete c.sk[k]; c.pkg = c.pkg.filter(a => a !== k); c.spells = c.spells.filter(s => SPELLS[s].art !== k); } }
    if (kind === 'u') { const u = B_UPS.find(x => x[0] === k); c.up[k] = clamp((c.up[k] || 0) + dlt, 0, u[3]); if (!c.up[k]) delete c.up[k]; }
    if (kind === 'g') c.gear[k] = clamp((c.gear[k] || 0) + dlt, 0, 6);
    re();
  });
  document.querySelectorAll('[data-tr]').forEach(el => el.oninput = el.onchange = () => { const k = el.dataset.tr, sign = +el.dataset.sign; const v = +el.value * sign; if (v) c.tr[k] = v; else delete c.tr[k]; re(); });
  document.querySelectorAll('[data-pkg]').forEach(el => el.onchange = () => { const a = el.dataset.pkg; if (BT && !el.checked && BT.locked.pkg.includes(a)) { el.checked = true; return toast('Already learned.'); } c.pkg = el.checked ? [...new Set([...c.pkg, a])] : c.pkg.filter(x => x !== a); re(); });
  document.querySelectorAll('[data-spell]').forEach(el => el.onchange = () => { const s = el.dataset.spell; if (BT && !el.checked && BT.locked.spells.includes(s)) { el.checked = true; return toast('Already learned.'); } c.spells = el.checked ? [...new Set([...c.spells, s])] : c.spells.filter(x => x !== s); re(); });
  document.querySelectorAll('[data-wild]').forEach(el => el.onclick = e => { e.preventDefault(); const s = el.dataset.wild; if (BT && BT.locked.wild[s] && c.wild[s]) return toast('Already learned.'); if (c.wild[s]) delete c.wild[s]; else c.wild[s] = 1; re(); });
  const dl = document.querySelector('[data-deadly]'); if (dl) dl.onchange = e => { c.deadlyType = e.target.value; re(); };
  if ($('#bAddW')) $('#bAddW').onclick = () => { const k = $('#bWeap').value; const W = WEAPONS[k]; c.gear.weapons.push({ key: k, grip: W.hh && !c.gear.weapons.length && c.gear.shield === 'none' && (c.sk.h2 || 0) > (c.sk.h1 || 0) ? '2h' : '1h', offhand: false, primary: !c.gear.weapons.some(w => w.primary) }); if (W.bow || k === 'crossbow') c.gear.quiver = true; re(); };
  document.querySelectorAll('[data-wrm]').forEach(el => el.onclick = () => { const w = c.gear.weapons.splice(+el.dataset.wrm, 1)[0]; if (w.primary && c.gear.weapons[0]) c.gear.weapons[0].primary = true; re(); });
  document.querySelectorAll('[data-grip]').forEach(el => el.onchange = () => { c.gear.weapons[+el.dataset.grip].grip = el.checked ? '2h' : '1h'; re(); });
  document.querySelectorAll('[data-off]').forEach(el => el.onchange = () => { const w = c.gear.weapons[+el.dataset.off]; w.offhand = el.checked; if (w.offhand && w.primary) { w.primary = false; const o = c.gear.weapons.find(x => !x.offhand); if (o) o.primary = true; } re(); });
  document.querySelectorAll('[data-prim]').forEach(el => el.onchange = () => { c.gear.weapons.forEach((w, i) => { w.primary = i === +el.dataset.prim; if (w.primary) w.offhand = false; }); re(); });
  if ($('#bArm')) $('#bArm').onchange = e => { c.gear.armour = e.target.value; re(); };
  if ($('#bSh')) $('#bSh').onchange = e => { c.gear.shield = e.target.value; re(); };
  if ($('#bHelm')) $('#bHelm').onchange = e => { c.gear.helm = e.target.checked; re(); };
  if ($('#bQuiv')) $('#bQuiv').onchange = e => { c.gear.quiver = e.target.checked; re(); };
  $('#bAi').onchange = e => { c.ai = e.target.value; re(); };
  $('#bGuess').onclick = () => { c.ai = guessRole(c); re(); };
  const save = () => { if (!c.name.trim()) c.name = 'Unnamed hero'; if (c.ai === 'balanced') c.ai = guessRole(c); saveCustom(JSON.parse(JSON.stringify(c))); };
  if ($('#bSave')) $('#bSave').onclick = () => { save(); re(); toast('Saved — they’ll appear under “Your characters” when you gather the heroes.'); };
  if ($('#bFight')) $('#bFight').onclick = () => { save(); if (!S.party.includes(c.id)) { const sc = scenario(); const max = sc.maxParty || 6; if (S.party.length >= max) S.party = S.party.slice(0, max - 1); S.party.push(c.id); store.set('party', S.party); } S.foes = null; S.view = 'setup'; renderSetup(); };
  const del = $('#bDel'); if (del) del.onclick = () => { if (del.dataset.sure) { deleteCustom(c.id); S.view = 'setup'; renderSetup(); } else { del.dataset.sure = 1; del.textContent = 'Click again to delete'; } };
  if ($('#bExport')) $('#bExport').onclick = () => openExport([JSON.parse(JSON.stringify(c))], 'Export ' + (c.name || 'character'));
  if ($('#bImport')) $('#bImport').onclick = () => openImport(list => { BC = JSON.parse(JSON.stringify(list[0])); renderBuilder(); });
}
export function toast(msg) { let t = document.getElementById('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); } t.textContent = msg; t.className = 'show'; clearTimeout(t._h); t._h = setTimeout(() => t.className = '', 3200); }

// ---------- JSON export / import ----------
export const CHAR_FORMAT = 'obscure-tales-characters';
export function sheetOf(c) { const d = derived(c); const u = new Unit(toDef(c), 'A'); return { xpSpent: costs(c).total, silverSpent: silver(c), hitPoints: d.hp, stamina: d.stm, mana: d.mana, meleeDefence: u.meleeDef(null), missileDefence: u.missileDef(null), magicDefence: u.magicDef(), soak: u.soakMod(true, false), spells: toDef(c).spells.map(s => SPELLS[s].name) }; }
export function exportJSON(list) {
  return JSON.stringify({ format: CHAR_FORMAT, version: 1, exported: new Date().toISOString(), characters: list.map(c => Object.assign({}, c, { sheet: sheetOf(c) })) }, null, 2);
}
export function parseImport(text) {
  const o = JSON.parse(text);
  const raw = Array.isArray(o) ? o : o && Array.isArray(o.characters) ? o.characters : [o];
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object' || !r.a || typeof r.a !== 'object') continue;
    const base = blankChar();
    const c = Object.assign(base, r, { a: Object.assign(base.a, r.a), gear: Object.assign(base.gear, r.gear || {}), tr: r.tr || {}, sk: r.sk || {}, up: r.up || {}, pkg: Array.isArray(r.pkg) ? r.pkg.filter(a => ART_NAMES[a]) : [], spells: Array.isArray(r.spells) ? r.spells.filter(s => SPELLS[s]) : [], wild: r.wild && typeof r.wild === 'object' ? r.wild : {} });
    delete c.sheet;
    c.id = typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id) ? r.id : base.id;
    c.name = String(c.name || 'Unnamed hero').slice(0, 40); c.concept = String(c.concept || '').slice(0, 300);
    c.gear.weapons = (c.gear.weapons || []).filter(w => w && WEAPONS[w.key] && B_GEAR[w.key] !== undefined);
    for (const k of Object.keys(c.a)) c.a[k] = clamp(+c.a[k] || 0, -2, 5);
    out.push(c);
  }
  if (!out.length) throw new Error('none');
  return out;
}
export function showModal(html, bind) {
  let m = document.getElementById('modal'); if (!m) { m = document.createElement('div'); m.id = 'modal'; document.body.appendChild(m); }
  m.innerHTML = `<div class="mbox panel" role="dialog" aria-modal="true">${html}<div class="row" style="justify-content:flex-end;margin-top:10px"><button id="mClose">Close</button></div></div>`;
  m.className = 'show'; const close = () => { m.className = ''; m.innerHTML = ''; };
  $('#mClose').onclick = close; m.onclick = e => { if (e.target === m) close(); };
  if (bind) bind(close);
}
export function openExport(list, title) {
  const txt = exportJSON(list);
  showModal(`<h2>${esc(title)}</h2><p class="small muted">${list.length} character${list.length === 1 ? '' : 's'} as JSON. Copy it and keep it in a file, or paste it into Import on another browser.</p><textarea id="mTxt" rows="14" readonly spellcheck="false" class="mono">${esc(txt)}</textarea><div class="row" style="margin-top:8px"><button class="primary" id="mCopy">Copy JSON</button><span id="mMsg" class="small muted"></span></div>`, () => {
    $('#mCopy').onclick = async () => { const t = $('#mTxt'); try { await navigator.clipboard.writeText(txt); $('#mMsg').textContent = 'Copied.'; } catch (e) { t.focus(); t.select(); $('#mMsg').textContent = 'Selected — press Ctrl/Cmd+C to copy.'; } };
  });
}
export function openImport(after) {
  showModal(`<h2>Import characters</h2><p class="small muted">Choose a .json file or paste JSON exported from this builder — a single character or a whole set. A character with the same id as one you already have replaces it.</p>
   <label class="small">From a file <input type="file" id="mFile" accept=".json,application/json,text/plain"></label>
   <textarea id="mTxt" rows="10" spellcheck="false" class="mono" placeholder="…or paste JSON here"></textarea>
   <div class="row" style="margin-top:8px"><button class="primary" id="mGo">Import</button><span id="mMsg" class="small"></span></div>`, close => {
    $('#mFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('#mTxt').value = rd.result; $('#mMsg').textContent = f.name + ' loaded — press Import.'; }; rd.readAsText(f); };
    $('#mGo').onclick = () => {
      let list; try { list = parseImport($('#mTxt').value); } catch (e) { $('#mMsg').textContent = 'That isn’t character JSON from this builder.'; $('#mMsg').className = 'small foe'; return; }
      const have = new Set(customChars().map(c => c.id)); let rep = 0;
      list.forEach(c => { if (have.has(c.id)) rep++; saveCustom(c); });
      close(); toast(`Imported ${list.length} character${list.length === 1 ? '' : 's'}${rep ? ` (${rep} replaced)` : ''}.`); after && after(list);
    };
  });
}
