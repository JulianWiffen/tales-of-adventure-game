// ===== Challenges in dungeons: traps, locks, searching, stealth, scouting and parley (the computer GM's rulings) =====
// Pure rules over the campaign (c), the dungeon (d) and the expedition state (x). Every function returns
// { lines: [{ text, calc }] , ... } so the UI can narrate and show the dice. Nothing here touches the DOM.
//
// Data (all optional, see dungeons.js):
//  room.trap = { name, hide (3d6+hide vs the leader's observation), spot (target when searching carefully),
//    disarm, blocks, battle (the room's fight is the trap: spotting it removes the man-traps from the battle),
//    attack: { bonus, adv, dmg } (vs missile defence) | save: { attr, skill, target, dmg, legOnly, armour }
//    stuck: { target } (victim held fast until freed), text, sprung }
//  room.treasure.hidden (target to find it), room.treasure.lock = Lock
//  dungeon.doors = [{ between:[a,b], name, hidden, lock: Lock }]
//  Lock = { name, target, reroll (skilled maker: forced re-rolls), pick:false (can't be picked), force:{ target, noisy } }
//  room.fight.alert (foes already watchful: no sneaking), room.fight.stealthAdv (dice for sneakers)
//  room.parley = { who, text, target, likes:[trait], dislikes:[trait], read, readText, needs, patience,
//    deceive:{ target, adv, text }, intimidate:{ target } | false, bribe (silver for an advantage die),
//    success:{ effect:'pass'|'flee'|'goal'|'reveal', text, reveal:{ doors:[[a,b]], treasure }, noLoot },
//    fail:{ effect:'fight'|'alarm'|'none', text, alarm:{ to, foes, text } } }
import { ROSTER } from './data.js';
import { d6 } from './engine.js';
import * as K from './campaign.js';
import { check, hazardRoll, hurtHero, missileDef, observation, bestFor, trait, traitName, skill, attr } from './checks.js';
import { roomFoes, expandFoes } from './dungeons.js';

const L = (text, calc) => ({ text, calc });
const name = h => K.heroLabel(h);
export const fit = c => c.heroes.filter(h => h.alive && h.state.hp > 0);
export function ensure(x) {
  for (const k of ['found', 'unlocked', 'jammed', 'peace', 'scouted']) x[k] = x[k] || [];
  for (const k of ['traps', 'aware', 'talks', 'lockFails']) x[k] = x[k] || {};
  return x;
}
export function leader(c, x) { const f = fit(c); return f.find(h => h.id === x.lead) || f[0] || null; }
const doorKey = (a, b) => 'door:' + [a, b].sort().join('|');
export function doorBetween(d, a, b) { return (d.doors || []).find(o => o.between.includes(a) && o.between.includes(b)) || null; }
// exits the company knows about (hidden doors only once found)
export function knownExits(d, x, roomId) { ensure(x); return d.rooms[roomId].exits.filter(e => { const o = doorBetween(d, roomId, e); return !o || !o.hidden || x.found.includes(doorKey(roomId, e)); }); }
export function doorLocked(d, x, a, b) { const o = doorBetween(d, a, b); return !!(o && o.lock && !x.unlocked.includes(doorKey(a, b))); }
export function lockInfo(d, x, key) {
  if (key.startsWith('door:')) { const [a, b] = key.slice(5).split('|'); const o = doorBetween(d, a, b); return o && o.lock ? { lock: o.lock, label: o.name || 'the door' } : null; }
  const room = d.rooms[key.slice(9)]; const t = room && room.treasure; return t && t.lock ? { lock: t.lock, label: t.lock.name || 'the lock' } : null;
}
export function treasureState(d, x, roomId) {
  ensure(x); const t = d.rooms[roomId].treasure; if (!t) return 'none';
  if (x.looted.includes(roomId)) return 'looted';
  if (t.hidden && !x.found.includes('treasure:' + roomId)) return 'hidden';
  if (t.lock && !x.unlocked.includes('treasure:' + roomId)) return 'locked';
  return 'open';
}
function foeObs(foes, aware) { let best = 0; for (const f of foes) { const def = ROSTER.find(r => r.id === f.id); if (def) best = Math.max(best, observation(def)); } return best + (aware ? 3 : 0); }

// ----- taking the treasure -----
export function takeTreasure(c, d, x, roomId) {
  const t = d.rooms[roomId].treasure; const A = fit(c).length ? fit(c) : c.heroes.filter(h => h.alive); const got = [];
  x.looted.push(roomId);
  if (t.silver) { c.silver += t.silver; got.push(`${t.silver} silver`); }
  for (const k of ['heal', 'stamina']) for (let i = 0; i < ((t.potions || {})[k] || 0); i++) { const h = [...A].sort((a, b) => (a.state.potions[k] || 0) - (b.state.potions[k] || 0))[0]; h.state.potions[k] = (h.state.potions[k] || 0) + 1; got.push(`a ${k === 'heal' ? 'healing' : 'stamina'} potion for ${name(h)}`); }
  if (t.javelins) { const h = A.find(h => h.state.ammo.javelin != null) || A[0]; h.state.ammo.javelin = (h.state.ammo.javelin || 0) + t.javelins; got.push(`${t.javelins} javelins for ${name(h)}`); }
  return L(`${t.text || 'You gather up what there is.'} (${got.join(', ') || 'nothing of value'})`);
}

// ----- traps -----
// Called the first time the company walks into a room. careful: the leader is searching as they go.
export async function enterRoom(c, d, x, roomId, careful) {
  ensure(x); const room = d.rooms[roomId]; const tr = room.trap; const lines = [];
  if (!tr || x.traps[roomId]) return { lines };
  const lead = leader(c, x); if (!lead) return { lines };
  if (careful) {
    const searcher = bestFor(fit(c), { attr: 'intellect', skill: 'perception', traits: ['cautious'] });
    const r = check(searcher._def, { attr: 'intellect', skill: 'perception', target: tr.spot || 13, extra: [['cautious', trait(searcher._def, 'cautious')]] });
    if (r.ok) { x.traps[roomId] = 'spotted'; lines.push(L(`Moving slowly, ${name(searcher)} spots ${tr.name.toLowerCase()} just in time. ${tr.blocks ? 'It bars the way on — it will have to be disarmed or braved.' : 'The company steps carefully around it.'}`, `${name(searcher)}, perception: ${r.calc}`)); return { lines, spotted: true }; }
    lines.push(L(`${name(searcher)} searches the way ahead but misses the signs.`, `${name(searcher)}, perception: ${r.calc}`));
  } else {
    const o = observation(lead._def);
    const r = hazardRoll(tr.hide || 3, o);
    if (!r.ok) { x.traps[roomId] = 'spotted'; lines.push(L(`${name(lead)}, at the front, notices ${tr.name.toLowerCase()} before stepping into it. ${tr.blocks ? 'It bars the way on.' : 'The company edges around it.'}`, `Trap ${r.calc.replace(/vs \d+/, `vs observation ${o}`)} — noticed`)); return { lines, spotted: true }; }
    lines.push(L(`${name(lead)} doesn’t see ${tr.name.toLowerCase()}…`, `Trap ${r.calc.replace(/vs \d+/, `vs observation ${o}`)} — unnoticed`));
  }
  x.traps[roomId] = 'sprung';
  if (tr.battle) { lines.push(L(tr.sprung || 'The trap is sprung!')); return { lines, battleTrap: true }; }
  lines.push(...(await springTrap(c, x, roomId, tr, lead)).lines);
  return { lines, sprung: true };
}
export async function springTrap(c, x, roomId, tr, victim) {
  const lines = [L(tr.sprung || `${tr.name} is sprung!`)]; let hit = true; const def = victim._def;
  if (tr.attack) {
    const md = missileDef(def); const r = hazardRoll(tr.attack.bonus || 0, md, tr.attack.adv || 0); hit = r.ok;
    lines.push(L(hit ? `It catches ${name(victim)}.` : `${name(victim)} twists aside at the last moment.`, `Attack ${r.calc.replace(/vs \d+/, `vs missile defence ${md}`)}`));
  } else if (tr.save) {
    const s = tr.save; const r = check(def, { attr: s.attr || 'agility', skill: s.skill || 'dodge', target: s.target }); hit = !r.ok;
    lines.push(L(hit ? `${name(victim)} can’t get clear.` : `${name(victim)} throws themselves clear.`, `${name(victim)}, ${s.skill || 'dodge'}: ${r.calc}`));
  }
  if (!hit) return { lines };
  const dmg = (tr.attack || tr.save).dmg;
  if (dmg) { const h = await hurtHero(victim, dmg, { legOnly: (tr.save || tr.attack).legOnly, armour: (tr.save || tr.attack).armour !== false, label: tr.name }); lines.push(L(`${name(victim)} is hurt${h.short ? ` (−${h.short} hp)` : ', but the armour holds'}.${h.dead ? ` ${name(victim)} is killed!` : h.down ? ` ${name(victim)} collapses.` : ''}`, h.lines.join(' · '))); }
  if (tr.stuck && victim.alive) { x.stuck = { hero: victim.id, room: roomId, target: tr.stuck.target || 12, dmg }; lines.push(L(`${name(victim)} is held fast and can’t move on until freed.`)); }
  return { lines };
}
export async function disarmTrap(c, d, x, actorId) {
  ensure(x); const tr = d.rooms[x.room].trap; const h = bestFor(fit(c), { attr: 'agility', skill: 'skulduggery' }, actorId);
  const r = check(h._def, { attr: 'agility', skill: 'skulduggery', target: tr.disarm || 12 });
  const lines = [];
  if (r.ok && r.out !== 'balance') { x.traps[x.room] = 'disarmed'; lines.push(L(`${name(h)} jams ${tr.name.toLowerCase()} — safe to pass.`, `${name(h)}, skulduggery: ${r.calc}`)); return { lines, ok: true }; }
  if (r.out === 'balance' || r.out === 'fumble') { lines.push(L(`Something clicks under ${name(h)}’s fingers…`, `${name(h)}, skulduggery: ${r.calc}`)); x.traps[x.room] = r.ok ? 'disarmed' : 'spotted'; lines.push(...(await springTrap(c, x, x.room, tr, h)).lines); return { lines, ok: r.ok }; }
  lines.push(L(`${name(h)} can’t find a safe way to disable it.`, `${name(h)}, skulduggery: ${r.calc}`)); return { lines, ok: false };
}
// Getting someone out of a trap: agility + skulduggery or straight might; the victim alone takes a disadvantage die (Croak and Dagger p9)
export async function freeStuck(c, x, actorId) {
  const st = x.stuck; const victim = c.heroes.find(h => h.id === st.hero); const others = fit(c).filter(h => h !== victim);
  const helper = (actorId && fit(c).find(h => h.id === actorId)) || bestFor(others.length ? others : [victim], { attr: 'agility', skill: 'skulduggery' });
  const self = helper === victim; const useSkul = skill(helper._def, 'skulduggery') + attr(helper._def, 'agility') >= attr(helper._def, 'might');
  const r = check(helper._def, useSkul ? { attr: 'agility', skill: 'skulduggery', target: st.target, adv: self ? -1 : 0, advWhy: self ? 'freeing themselves' : '' } : { attr: 'might', target: st.target, adv: self ? -1 : 0, advWhy: self ? 'freeing themselves' : '' });
  const lines = [L(r.ok ? `${self ? name(victim) + ' works free' : name(helper) + ' prises ' + name(victim) + ' loose'}.` : 'The jaws won’t budge.', `${name(helper)}, ${useSkul ? 'skulduggery' : 'might'}: ${r.calc}`)];
  if (r.ok) delete x.stuck;
  else if (r.out === 'fumble' && st.dmg) { const hh = await hurtHero(victim, st.dmg, { legOnly: true, label: 'Trap' }); lines.push(L(`It snaps back on ${name(victim)}!`, hh.lines.join(' · '))); }
  return { lines, ok: r.ok };
}

// ----- searching -----
// Obvious things are found at once; hidden ones need intellect + perception (or investigate, whichever is better).
export function searchRoom(c, d, x, actorId) {
  ensure(x); const roomId = x.room; const room = d.rooms[roomId]; const lines = [];
  const hidden = [];
  if (room.treasure && treasureState(d, x, roomId) === 'hidden') hidden.push({ key: 'treasure:' + roomId, target: room.treasure.hidden, what: room.treasure.foundText || 'a hiding place' });
  for (const e of room.exits) { const o = doorBetween(d, roomId, e); if (o && o.hidden && !x.found.includes(doorKey(roomId, e))) hidden.push({ key: doorKey(roomId, e), target: o.hidden, what: o.name || 'a hidden way' }); }
  if (hidden.length) {
    const h = bestFor(fit(c), { attr: 'intellect', skill: 'investigate' }, actorId); const sk = skill(h._def, 'investigate') >= skill(h._def, 'perception') - (h._def.helm ? 1 : 0) ? 'investigate' : 'perception';
    const target = Math.min(...hidden.map(o => o.target));
    const r = check(h._def, { attr: 'intellect', skill: sk, target });
    const got = r.out === 'fumble' ? [] : hidden.filter(o => r.tot >= o.target);
    got.forEach(o => x.found.push(o.key));
    lines.push(L(got.length ? `${name(h)} searches carefully and finds ${got.map(o => o.what).join(' and ')}.` : `${name(h)} searches every corner but finds nothing more.`, `${name(h)}, ${sk}: ${r.calc}`));
  } else lines.push(L('You search the room; if anything else is hidden here, you don’t find it.'));
  if (room.treasure) {
    const s = treasureState(d, x, roomId);
    if (s === 'open') lines.push(takeTreasure(c, d, x, roomId));
    else if (s === 'locked') lines.push(L(`The prize is behind ${lockInfo(d, x, 'treasure:' + roomId).label.toLowerCase()}.`));
  }
  x.searched = x.searched || []; if (!x.searched.includes(roomId)) x.searched.push(roomId);
  return { lines };
}

// ----- locks (Skulduggery p50): picking is agility + skulduggery vs the maker's target; repeat failures may jam it -----
export function pickLock(c, d, x, key, actorId) {
  ensure(x); const { lock, label } = lockInfo(d, x, key); const h = bestFor(fit(c), { attr: 'agility', skill: 'skulduggery' }, actorId);
  const r = check(h._def, { attr: 'agility', skill: 'skulduggery', target: lock.target, reroll: lock.reroll || 0 });
  const lines = []; const calc = `${name(h)}, skulduggery: ${r.calc}`;
  if (r.ok) { x.unlocked.push(key); lines.push(L(r.out === 'balance' ? `The last tumbler gives — with a loud clack that echoes away into the dark.` : `${name(h)} works ${label.toLowerCase()} open.`, calc)); if (key.startsWith('treasure:')) lines.push(takeTreasure(c, d, x, key.slice(9))); return { lines, ok: true, noise: r.out === 'balance' }; }
  x.lockFails[key] = (x.lockFails[key] || 0) + 1;
  if (r.out === 'fumble' || x.lockFails[key] >= 2) { x.jammed.push(key); lines.push(L(`${r.out === 'fumble' ? 'A pick snaps off' : 'Forcing the picks again'} — ${label.toLowerCase()} is jammed. It will have to be broken open.`, calc)); }
  else lines.push(L(`${name(h)} can’t make the lock give. Another try risks jamming it.`, calc));
  return { lines, ok: false };
}
// Forcing: might + athletics, putting your back into it (2 stamina for an advantage die, p20). Always noisy.
export function forceLock(c, d, x, key, actorId) {
  ensure(x); const { lock, label } = lockInfo(d, x, key); const f = lock.force || { target: lock.target + 2, noisy: true };
  const h = bestFor(fit(c), { attr: 'might', skill: 'athletics' }, actorId); const boost = h.state.stm >= 2; if (boost) h.state.stm -= 2;
  const r = check(h._def, { attr: 'might', skill: 'athletics', target: f.target, adv: boost ? 1 : 0, advWhy: boost ? '2 stamina' : '' });
  const lines = []; const calc = `${name(h)}, might + athletics: ${r.calc}`;
  if (r.ok) { x.unlocked.push(key); lines.push(L(`${name(h)} heaves — ${label.toLowerCase()} gives way with a crash.`, calc)); if (key.startsWith('treasure:')) lines.push(takeTreasure(c, d, x, key.slice(9))); }
  else lines.push(L(`${name(h)} strains at ${label.toLowerCase()}, but it holds.`, calc));
  return { lines, ok: r.ok, noise: f.noisy !== false };
}
// a loud noise rouses watchful foes in neighbouring rooms
export function makeNoise(d, x, roomId) { ensure(x); const roused = []; for (const e of d.rooms[roomId].exits) if (d.rooms[e].fight && !x.cleared.includes(e) && !x.aware[e]) { x.aware[e] = true; roused.push(e); } return roused; }

// ----- stealth (p34): every sneaker rolls agility + stealth against the best observation among the foes -----
export function sneak(c, d, x, mode) {
  ensure(x); const room = d.rooms[x.room]; const foes = roomFoes(d, x, x.room, fit(c).length || 1);
  const aware = !!x.aware[x.room]; const target = foeObs(foes, aware); const adv = (room.fight && room.fight.stealthAdv) || 0;
  const lines = [L(mode === 'ambush' ? 'The company tries to creep into position for an ambush…' : 'The company tries to slip past unseen…')];
  const outs = [];
  for (const h of fit(c)) { const r = check(h._def, { attr: 'agility', skill: 'stealth', target, adv, advWhy: adv ? 'cover' : '' }); outs.push(r); lines[0].calc = (lines[0].calc ? lines[0].calc + ' · ' : '') + `${name(h)}: ${r.calc}`; }
  const worst = outs.some(r => r.out === 'fumble') ? 'fumble' : outs.some(r => !r.ok) ? 'fail' : outs.some(r => r.out === 'balance') ? 'balance' : 'success';
  const ok = worst === 'success' || worst === 'balance';
  if (ok && worst === 'balance') x.aware[x.room] = true;
  if (mode === 'ambush') {
    if (ok) lines.push(L(`Unseen, the company takes its positions${worst === 'balance' ? ' — though the foes are growing uneasy' : ''}. They are caught by surprise!`));
    else if (worst === 'fumble') lines.push(L('A stone turns underfoot. The foes were waiting — and you never knew you’d been seen. They strike first!'));
    else lines.push(L('A twig snaps. The foes turn — no surprise this time.'));
    return { lines, fight: true, surprise: ok ? 'B' : worst === 'fumble' ? 'A' : null };
  }
  if (ok) { lines.push(L(`The company slips past${worst === 'balance' ? ', though someone was half-glimpsed and the foes are now watchful' : ''}.`)); return { lines, passed: true }; }
  x.aware[x.room] = true;
  lines.push(L(worst === 'fumble' ? 'You are seen — and walk straight into them. They strike first!' : 'You are spotted. Weapons come out.'));
  return { lines, fight: true, surprise: worst === 'fumble' ? 'A' : null };
}
// Scouting ahead (p34): the leader (or chosen scout) creeps up to the next room and looks in
export function scout(c, d, x, to, actorId) {
  ensure(x); const h = bestFor(fit(c), { attr: 'agility', skill: 'stealth' }, actorId);
  const foes = roomFoes(d, x, to, fit(c).length || 1); const room = d.rooms[to]; const lines = [];
  if (!x.scouted.includes(to)) x.scouted.push(to);
  if (!foes.length) { lines.push(L(`${name(h)} creeps ahead to ${room.name.toLowerCase()} and finds it quiet.`)); return { lines }; }
  const target = foeObs(foes, x.aware[to]); const r = check(h._def, { attr: 'agility', skill: 'stealth', target, adv: (room.fight && room.fight.stealthAdv) || 0 });
  const what = summarise(foes);
  if (r.ok) { lines.push(L(`${name(h)} creeps ahead and peers into ${room.name.toLowerCase()}: ${what}.${r.out === 'balance' ? ' Something stirs — they may have heard.' : ''}`, `${name(h)}, stealth: ${r.calc}`)); if (r.out === 'balance') x.aware[to] = true; }
  else { x.aware[to] = true; lines.push(L(`${name(h)} gets a glimpse — ${what} — but is seen, and scrambles back. They’ll be ready for you.`, `${name(h)}, stealth: ${r.calc}`)); }
  return { lines };
}
export function summarise(list) { const n = {}; list.forEach(f => n[f.id] = (n[f.id] || 0) + 1); return Object.entries(n).map(([id, k]) => `${k > 1 ? k + ' × ' : ''}${(ROSTER.find(r => r.id === id) || { name: id }).name}`).join(', '); }

// ----- parley (Social skills pp35–40) -----
export function talkState(x, roomId) { ensure(x); return (x.talks[roomId] = x.talks[roomId] || { fails: 0, successes: 0, intim: 0, read: null, over: null }); }
export function readThem(c, d, x, actorId) {
  const p = d.rooms[x.room].parley; const st = talkState(x, x.room); const h = bestFor(fit(c), { attr: 'intellect', skill: 'empathy' }, actorId);
  const r = check(h._def, { attr: 'intellect', skill: 'empathy', target: p.read || 12 });
  const lines = []; const calc = `${name(h)}, empathy: ${r.calc}`;
  if (r.out === 'fumble') { st.read = { likes: p.dislikes || [], dislikes: p.likes || [], wrong: true }; lines.push(L(`${name(h)} is sure they have the measure of ${p.who}…`, calc)); }
  else if (r.ok) { st.read = { likes: p.likes || [], dislikes: p.dislikes || [] }; lines.push(L(`${name(h)} reads ${p.who}: ${p.readText || ''} ${describeRead(st.read)}`.replace(/\s+/g, ' ').trim(), calc)); }
  else { st.read = st.read || { none: true }; lines.push(L(`${name(h)} can’t tell what would move ${p.who}.`, calc)); }
  return { lines };
}
export function describeRead(rd) { if (!rd || rd.none) return ''; const f = a => a.map(traitName).join(' or '); return `${rd.likes.length ? `A ${f(rd.likes).toLowerCase()} approach should go down well` : ''}${rd.likes.length && rd.dislikes.length ? '; ' : ''}${rd.dislikes.length ? `${f(rd.dislikes).toLowerCase()} will not` : ''}.`; }
// approach = 'persuade:<trait|none>' | 'deceive' | 'intimidate'
export function talk(c, d, x, approach, actorId, bribe) {
  const room = d.rooms[x.room]; const p = room.parley; const st = talkState(x, x.room); const lines = [];
  const [kind, tr] = approach.split(':');
  const h = bestFor(fit(c), { attr: 'presence', skill: kind === 'deceive' ? 'deception' : kind === 'intimidate' ? 'intimidate' : 'persuasion', traits: tr && tr !== 'none' ? [tr] : null }, actorId);
  const extra = []; let adv = -st.fails; const why = st.fails ? [`${st.fails} failed ${st.fails > 1 ? 'attempts' : 'attempt'}`] : [];
  if (x.aware[x.room]) { adv -= 1; why.push('wary'); }
  let target = p.target || 14; let sk = 'persuasion'; let label = 'persuasion';
  if (kind === 'persuade' && tr && tr !== 'none') {
    const v = trait(h._def, tr);
    if ((p.likes || []).includes(tr)) { extra.push([tr, v]); adv += 1; why.push(`${tr} suits them`); }
    else if ((p.dislikes || []).includes(tr)) { extra.push([tr, -v]); adv -= 1; why.push(`${tr} rubs them up the wrong way`); }
    else extra.push([tr, v]);
  }
  if (kind === 'deceive') { sk = 'deception'; label = 'deception'; target = (p.deceive && p.deceive.target) || target; adv += (p.deceive && p.deceive.adv) || 0; extra.push(['deceitful', trait(h._def, 'deceitful')]); }
  if (kind === 'intimidate') {
    sk = 'intimidate'; label = 'intimidation'; extra.push(['vengeful', trait(h._def, 'vengeful')]);
    const lead = roomFoes(d, x, x.room, 1).map(f => ROSTER.find(r => r.id === f.id)).filter(Boolean).sort((a, b) => attr(b, 'presence') - attr(a, 'presence'))[0];
    target = (p.intimidate && p.intimidate.target) || (10 + (lead ? attr(lead, 'presence') + trait(lead, 'bold') : 0)); target += 2 * st.intim; st.intim++;
    adv = 0; why.length = 0; // threats aren't hampered by earlier failed pleas, but each one is harder (p38)
  }
  if (bribe && p.bribe && kind !== 'intimidate' && c.silver >= p.bribe) { c.silver -= p.bribe; adv += 1; why.push(`${p.bribe} silver`); }
  const r = check(h._def, { attr: 'presence', skill: sk, target, adv, advWhy: why.join(', '), extra });
  const calc = `${name(h)}, ${label}: ${r.calc}`;
  if (r.ok) {
    st.successes += r.out === 'crit' ? 2 : 1;
    if (st.successes >= (p.needs || 1)) { st.over = 'won'; lines.push(L(`${name(h)} speaks${kind === 'deceive' ? ' smoothly — and they believe it' : kind === 'intimidate' ? ' — and the threat lands' : ' — and wins them over'}. ${kind === 'intimidate' && p.intimidated ? p.intimidated : p.success.text}`, calc)); return { lines, won: true, effect: kind === 'intimidate' && p.success.effect === 'pass' && p.intimidateEffect ? p.intimidateEffect : p.success.effect }; }
    lines.push(L(`${name(h)} makes headway, but ${p.who} aren’t convinced yet.`, calc)); return { lines };
  }
  st.fails++;
  if (r.out === 'fumble' || st.fails > (p.patience ?? 2)) { st.over = 'lost'; lines.push(L(`${name(h)}’s words go badly wrong. ${p.fail.text}`, calc)); return { lines, lost: true, effect: p.fail.effect }; }
  lines.push(L(`${p.who[0].toUpperCase() + p.who.slice(1)} aren’t moved. ${kind === 'deceive' ? 'They narrow their eyes.' : 'Pressing them again will be harder.'}`, calc));
  return { lines };
}
// what a won parley does to the room. Returns { xp, lines }
export function applyParleyWin(c, d, x, effect) {
  const roomId = x.room; const room = d.rooms[roomId]; const p = room.parley; const lines = []; let xp = 0;
  const foes = roomFoes(d, x, roomId, fit(c).length || 1);
  if (effect === 'pass' || effect === 'goal' || effect === 'flee') {
    if (effect === 'flee' && foes.length) { const to = room.fallback || room.exits.find(e => e !== x.prev); if (to) { x.adds[to] = (x.adds[to] || []).concat(foes.map(f => ({ id: f.id }))); x.aware[to] = true; lines.push(L(`They run for ${d.rooms[to].name.toLowerCase()}.`)); } }
    if (!x.cleared.includes(roomId)) { x.cleared.push(roomId); xp = room.fight ? room.fight.xp || 3 : 2; }
    if (effect !== 'flee') x.peace.push(roomId);
    delete x.adds[roomId];
  }
  if (p.success.reveal) { for (const [a, b] of p.success.reveal.doors || []) x.found.push(doorKey(a, b)); if (p.success.reveal.treasure) for (const r of [].concat(p.success.reveal.treasure)) x.found.push('treasure:' + r); if (!room.fight) xp = Math.max(xp, 2); }
  if (p.success.noLoot && !x.looted.includes(roomId)) x.looted.push(roomId);
  return { xp, lines };
}
export function applyParleyLoss(c, d, x, effect) {
  const p = d.rooms[x.room].parley; const lines = [];
  if (effect === 'alarm' && p.fail.alarm) { const a = p.fail.alarm; x.adds[a.to] = (x.adds[a.to] || []).concat(expandFoes(a.foes, fit(c).length || 1).map(f => ({ id: f.id }))); x.aware[a.to] = true; if (x.cleared.includes(a.to)) x.cleared = x.cleared.filter(r => r !== a.to); lines.push(L(a.text)); }
  if (effect === 'fight') x.aware[x.room] = true;
  return { lines, fight: effect === 'fight' };
}
export { d6 };
