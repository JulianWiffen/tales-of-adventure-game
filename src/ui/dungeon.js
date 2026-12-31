// ===== Dungeon expeditions: move room to room, fight, search, rest, and get out alive =====
import { ROSTER } from '../rules/data.js';
import { mulberry32 } from '../rules/engine.js';
import * as K from '../rules/campaign.js';
import { DUNGEONS, newExpedition, roomFoes, roomMap, wanderCheck, expandFoes } from '../rules/dungeons.js';
import { $, esc, S, bar } from './app.js';
import { renderTown, companyBattle, awardXP, endOfFight, saveCampaign, alive } from './campaign.js';
import { toast } from './builder.js';

const dungeonOf = c => DUNGEONS.find(d => d.id === c.active);
const xp = c => c.expeditions[c.active];
const partySize = c => alive(c).filter(h => h.state.hp > 0).length || 1;
const foeName = id => (ROSTER.find(r => r.id === id) || { name: id }).name;
function foeSummary(list) { const n = {}; list.forEach(f => n[f.id] = (n[f.id] || 0) + 1); return Object.entries(n).map(([id, k]) => `${k > 1 ? k + ' × ' : ''}${foeName(id)}`).join(', '); }
function note(c, text) { const x = xp(c); x.log = x.log || []; x.log.push({ t: x.time, text }); if (x.log.length > 200) x.log.shift(); }

export function enterDungeon(c, id) {
  c.expeditions = c.expeditions || {};
  const d = DUNGEONS.find(x => x.id === id);
  if (!c.expeditions[id] || c.expeditions[id].complete) c.expeditions[id] = Object.assign(newExpedition(d), { seed: (Math.random() * 4294967296) >>> 0, log: [] });
  const x = c.expeditions[id];
  c.active = id; x.room = d.start; x.prev = null;
  K.logEvent(c, `The company enters ${d.name}.`); note(c, `You stand at ${d.rooms[d.start].name.toLowerCase()}.`);
  saveCampaign(c); renderDungeon(c);
}
function leave(c) {
  const d = dungeonOf(c); c.active = null; c.day++;
  K.logEvent(c, `The company leaves ${d.name} and returns to the Hall (day ${c.day}).`);
  saveCampaign(c); renderTown(c);
}
// ----- time and wandering monsters -----
function passTime(c, turns) {
  const d = dungeonOf(c), x = xp(c); const rnd = mulberry32((x.seed + x.time * 7919) >>> 0);
  const safe = d.rooms[x.room].safe;
  for (let i = 0; i < turns; i++) {
    x.time++;
    const w = wanderCheck(d, rnd);
    if (w && !(safe && rnd() < 0.5)) return w;
  }
  return null;
}
function wanderingFight(c, w) {
  const d = dungeonOf(c), x = xp(c);
  note(c, w.text);
  K.logEvent(c, `${d.name}: ${w.text}`);
  const ok = companyBattle(c, { name: 'Wandering: ' + foeSummary(expandFoes(w.foes, partySize(c))), map: w.map ? roomMap(d, '_', { map: w.map }) : roomMap(d, x.room + x.time, { terrain: w.terrain || d.rooms[x.room].terrain }, x.seed), foes: expandFoes(w.foes, partySize(c)), onDone: res => afterFight(c, null, res) });
  if (!ok) renderDungeon(c);
}
// ----- moving -----
function moveTo(c, to) {
  const d = dungeonOf(c), x = xp(c);
  x.prev = x.room; x.room = to; if (!x.visited.includes(to)) x.visited.push(to);
  note(c, `You go to ${d.rooms[to].name.toLowerCase()}.`);
  const w = passTime(c, 1); saveCampaign(c);
  if (w) return wanderingFight(c, w);
  renderDungeon(c);
}
// ----- fights in rooms -----
function fightRoom(c) {
  const d = dungeonOf(c), x = xp(c), room = d.rooms[x.room];
  const foes = roomFoes(d, x, x.room, partySize(c));
  companyBattle(c, { name: room.name, map: roomMap(d, x.room, room, x.seed), foes, morale: room.fight ? room.fight.morale : undefined, trapped: room.fight && room.fight.trapped && !x.cleared.includes(x.room) && !x.trapSprung?.includes(x.room), onDone: res => afterFight(c, x.room, res) });
  if (room.fight && room.fight.trapped) { x.trapSprung = x.trapSprung || []; if (!x.trapSprung.includes(x.room)) x.trapSprung.push(x.room); }
}
function afterFight(c, roomId, res) {
  const d = dungeonOf(c), x = xp(c); const room = roomId ? d.rooms[roomId] : null;
  c.fights++;
  const parts = [];
  if (res.won) {
    const gain = room ? (room.fight ? (x.cleared.includes(roomId) ? 1 : room.fight.xp || 3) : 2) : 2;
    if (room && room.fight && !x.cleared.includes(roomId)) x.cleared.push(roomId);
    if (roomId) delete x.adds[roomId];
    awardXP(c, gain); parts.push(`Victory — ${gain} XP each.`);
    const s = K.encounterSilver(res.beaten); if (s) { c.silver += s; parts.push(`${s} silver from the fallen.`); }
  } else if (res.retreated) {
    parts.push('The company falls back.');
    if (roomId) { x.adds[roomId] = (x.adds[roomId] || []).filter(() => false); // the room's own fight stays; extra survivors remain as reinforcements
      const own = room.fight && !x.cleared.includes(roomId) ? expandFoes(room.fight.foes, partySize(c)).length : 0;
      const left = res.standing.slice(own); if (left.length) x.adds[roomId] = left.map(id => ({ id }));
      if (x.prev) { x.room = x.prev; x.prev = null; } }
  } else parts.push('Defeat.');
  // foes who ran regroup further in
  if (res.fled.length && room) {
    const to = room.fallback || room.exits.find(e => !x.cleared.includes(e) && e !== x.prev) || null;
    if (to && to !== roomId) { x.adds[to] = (x.adds[to] || []).concat(res.fled.map(id => ({ id }))); parts.push(`${res.fled.length} fled towards ${d.rooms[to].name.toLowerCase()}.`); }
  }
  // alarms: long or noisy fights rouse the next room
  if (room && room.alarm && !x.alarms.includes(roomId) && (res.rounds > room.alarm.afterRounds || res.fled.length)) {
    x.alarms.push(roomId); const a = room.alarm;
    x.adds[a.to] = (x.adds[a.to] || []).concat(expandFoes(a.foes, partySize(c)).map(f => ({ id: f.id })));
    if (x.cleared.includes(a.to)) x.cleared = x.cleared.filter(r => r !== a.to);
    parts.push(a.text);
  }
  parts.push(...res.lines);
  note(c, parts.join(' ')); K.logEvent(c, `${d.name} — ${room ? room.name : 'wandering foes'}: ${parts.join(' ')}`);
  // completing the dungeon
  const goal = Object.entries(d.rooms).find(([, r]) => r.goal);
  if (goal && x.cleared.includes(goal[0]) && !x.complete) { x.complete = true; awardXP(c, d.completeXP || 0); note(c, `The heart of ${d.name} is won (+${d.completeXP} XP each).`); K.logEvent(c, `${d.name} is conquered! ${d.completeXP} XP each.`); }
  endOfFight(c);
  if (!alive(c).length) { c.active = null; saveCampaign(c); return renderTown(c); }
  if (!res.won && !res.retreated) {
    // beaten: the survivors are dragged out of the dungeon
    c.active = null; c.day++; K.logEvent(c, `The survivors stagger out of ${d.name} and limp back to the Hall.`); saveCampaign(c); return renderTown(c);
  }
  saveCampaign(c); renderDungeon(c);
}
// ----- searching, resting, healing -----
function search(c) {
  const d = dungeonOf(c), x = xp(c), room = d.rooms[x.room]; const t = room.treasure; const A = alive(c);
  x.looted.push(x.room); const got = [];
  if (t.silver) { c.silver += t.silver; got.push(`${t.silver} silver`); }
  for (const k of ['heal', 'stamina']) for (let i = 0; i < ((t.potions || {})[k] || 0); i++) { const h = [...A].sort((a, b) => (a.state.potions[k] || 0) - (b.state.potions[k] || 0))[0]; h.state.potions[k] = (h.state.potions[k] || 0) + 1; got.push(`a ${k === 'heal' ? 'healing' : 'stamina'} potion for ${K.heroLabel(h)}`); }
  if (t.javelins) { const h = A.find(h => h.state.ammo.javelin != null) || A[0]; h.state.ammo.javelin = (h.state.ammo.javelin || 0) + t.javelins; got.push(`${t.javelins} javelins for ${K.heroLabel(h)}`); }
  note(c, `${t.text || 'You search the room.'} (${got.join(', ')})`);
  const w = passTime(c, 1); saveCampaign(c); if (w) return wanderingFight(c, w); renderDungeon(c);
}
function rest(c) {
  const msgs = alive(c).map(h => { const r = K.shortRest(h); return r.gain ? `${K.heroLabel(h)} +${r.gain}` : null; }).filter(Boolean);
  note(c, `A half-hour's rest. Stamina: ${msgs.join(', ') || 'nobody recovers much'}.`);
  const w = passTime(c, 3); saveCampaign(c); if (w) { note(c, 'Your rest is interrupted!'); return wanderingFight(c, w); } renderDungeon(c);
}
function tend(c) {
  const healer = K.fieldHealer(alive(c)); if (!healer) return;
  const hurt = alive(c).filter(h => h.state.hp < h._def.hp);
  const msgs = hurt.map(h => { const r = K.bandage(healer, h); return `${K.heroLabel(h)} ${r.tot} vs ${r.target}, +${r.gain}`; });
  const st = alive(c).filter(h => h.state.st.bleeding).map(h => { const r = K.staunch(healer, h); return `${K.heroLabel(h)} ${r.ok ? 'stops bleeding' : 'still bleeds'}`; });
  note(c, `${K.heroLabel(healer.h)} binds wounds (no surgeon’s tools: a disadvantage die). ${[...msgs, ...st].join('; ')}.`);
  const w = passTime(c, 1); saveCampaign(c); if (w) return wanderingFight(c, w); renderDungeon(c);
}

// ----- drawing -----
function mapSvg(d, x) {
  const R = d.rooms; const vis = id => x.visited.includes(id) || x.visited.some(v => R[v].exits.includes(id));
  const P = id => [70 + R[id].pos[0] * 150, 40 + R[id].pos[1] * 92];
  const shown = Object.keys(R).filter(vis).map(P);
  const x0 = Math.min(...shown.map(p => p[0])) - 80, x1 = Math.max(...shown.map(p => p[0])) + 80, y0 = Math.min(...shown.map(p => p[1])) - 40, y1 = Math.max(...shown.map(p => p[1])) + 40;
  const Wd = Math.max(x1 - x0, 420), Ht = y1 - y0; const vx = x0 - (Wd - (x1 - x0)) / 2;
  let edges = '', nodes = ''; const seen = new Set();
  for (const [id, r] of Object.entries(R)) for (const e of r.exits) { const k = [id, e].sort().join(); if (seen.has(k) || !vis(id) || !vis(e) || !(x.visited.includes(id) || x.visited.includes(e))) continue; seen.add(k); const [a, b] = [P(id), P(e)]; edges += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--ink2)" stroke-width="2" ${x.visited.includes(id) && x.visited.includes(e) ? '' : 'stroke-dasharray="5 4"'}/>`; }
  for (const [id, r] of Object.entries(R)) {
    if (!vis(id)) continue; const [cx, cy] = P(id); const known = x.visited.includes(id);
    const here = x.room === id; const foes = known && (r.fight && !x.cleared.includes(id) || (x.adds[id] || []).length); const adj = R[x.room].exits.includes(id);
    const fill = here ? 'var(--hl)' : !known ? 'var(--paper2)' : foes ? 'var(--foeBg)' : 'var(--sageBg)';
    const stroke = here ? 'var(--gold)' : foes ? 'var(--foe)' : known ? 'var(--sage)' : 'var(--rule)';
    nodes += `<g class="room ${adj ? 'adj' : ''}" data-room="${id}" tabindex="${adj ? 0 : -1}" role="${adj ? 'button' : 'img'}" aria-label="${esc(known ? r.name : 'Unexplored')}"><rect x="${cx - 62}" y="${cy - 26}" width="124" height="52" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${here ? 4 : 2}" ${known ? '' : 'stroke-dasharray="4 3"'}/>
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="13" fill="var(--ink)">${esc(known ? (r.name.length > 20 ? r.name.slice(0, 19) + '…' : r.name) : '?')}</text>
      <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" fill="var(--ink2)">${known ? (foes ? 'foes' : r.goal ? (x.complete ? 'won' : 'the goal') : x.looted.includes(id) ? 'searched' : r.treasure ? 'unsearched' : 'clear') : 'unexplored'}</text></g>`;
  }
  return `<svg viewBox="${vx} ${y0} ${Wd} ${Ht}" class="dmap" role="img" aria-label="Map of ${esc(d.name)}">${edges}${nodes}</svg>`;
}
export function renderDungeon(c) {
  S.view = 'dungeon'; S.campaign = c;
  const d = dungeonOf(c), x = xp(c), room = d.rooms[x.room];
  const foes = roomFoes(d, x, x.room, partySize(c));
  const canLeave = d.exits.includes(x.room) && !foes.length;
  const healer = K.fieldHealer(alive(c));
  const heal = alive(c).filter(K.canHealSpell);
  let acts = '';
  if (foes.length) {
    acts += `<p><b class="foe">Foes:</b> ${esc(foeSummary(foes))}</p><div class="row"><button class="primary" id="dFight">Fight</button>${x.prev ? `<button id="dBack">Fall back to ${esc(d.rooms[x.prev].name.toLowerCase())}</button>` : ''}${d.exits.includes(x.room) ? '<button id="dLeave">Turn back to town</button>' : ''}</div><p class="small muted">Sneaking past and parley come with M4.</p>`;
  } else {
    acts += `<div class="row">${room.treasure && !x.looted.includes(x.room) ? '<button class="primary" id="dSearch">Search the room</button>' : ''}<button id="dRest">Rest half an hour</button>${healer && alive(c).some(h => h.state.hp < h._def.hp || h.state.st.bleeding) ? `<button id="dTend">${esc(K.heroLabel(healer.h))} tends wounds</button>` : ''}${canLeave ? '<button id="dLeave">Leave the dungeon</button>' : ''}</div>`;
    acts += `<h3 style="margin-top:12px">Onward</h3><div class="row">${room.exits.map(e => `<button data-to="${e}">${x.visited.includes(e) ? esc(d.rooms[e].name) : 'An unexplored way'}${x.visited.includes(e) && (roomFoes(d, x, e, partySize(c)).length) ? ' (foes)' : ''}</button>`).join('')}</div>`;
  }
  if (heal.length) acts += `<div class="row small" style="margin-top:8px">${heal.map(h => alive(c).filter(t => t.state.hp < t._def.hp).map(t => `<button class="x" data-heal="${h.id}:${t.id}">${esc(K.heroLabel(h))}: Treat Lesser Wounds on ${esc(K.heroLabel(t))} (2 mana)</button>`).join('')).join('')}</div>`;
  const party = c.heroes.filter(h => h.alive).map(h => `<div class="pmini"><b>${esc(h._def.name)}</b><div class="bars">${bar('HP', h.state.hp, h._def.hp, 'h')}${bar('Stm', h.state.stm, h._def.stm, '')}${h._def.mana ? bar('Mana', h.state.mana, h._def.mana, 'm') : ''}</div>${K.PERSIST.filter(k => h.state.st[k]).map(k => `<span class="cond">${esc(K.COND_NAMES[k])}</span>`).join(' ')}<span class="small muted">${h.state.potions.heal ? ` · ${h.state.potions.heal} healing` : ''}${h.state.potions.stamina ? ` · ${h.state.potions.stamina} stamina` : ''}</span>${h.state.potions.heal && h.state.hp < h._def.hp ? ` <button class="x" data-pot="${h.id}">Drink</button>` : ''}</div>`).join('');
  $('#app').innerHTML = `<div class="toolbar"><span class="sc" style="font-size:22px">${esc(d.name)}</span><span class="chip">Turn ${x.time}</span><span class="chip">${c.silver} silver</span><span class="chip">${x.cleared.length} of ${Object.values(d.rooms).filter(r => r.fight).length} fights won</span>
   <label class="small muted" style="margin-left:auto">Heroes played by <select id="dCtl"><option value="human" ${S.heroCtl === 'human' ? 'selected' : ''}>You</option><option value="ai" ${S.heroCtl === 'ai' ? 'selected' : ''}>The computer</option></select></label></div>
  <div class="dungeon"><div><div class="panel">${mapSvg(d, x)}<p class="small muted">Click a neighbouring room to go there. Dashed rooms are unexplored; red ones hold foes.</p></div>
    <div class="panel"><h3>The company</h3><div class="pgrid">${party}</div></div></div>
   <div><div class="panel room"><h2>${esc(room.name)}</h2><p>${esc(room.text)}</p>${room.safe ? '<p class="small ally">A quiet spot: wandering foes are less likely to find you resting here.</p>' : ''}${acts}</div>
    <div class="panel"><h3>The expedition</h3><div class="log" style="height:300px">${[...(x.log || [])].reverse().map(e => `<div><b>Turn ${e.t}.</b> ${esc(e.text)}</div>`).join('')}</div></div></div></div>`;
  bindDungeon(c);
}
function bindDungeon(c) {
  const d = dungeonOf(c), x = xp(c); const R = d.rooms; const foes = roomFoes(d, x, x.room, partySize(c)).length;
  const on = (id, f) => { const el = $(id); if (el) el.onclick = f; };
  on('#dFight', () => fightRoom(c));
  on('#dBack', () => { const p = x.prev; note(c, 'You fall back.'); x.room = p; x.prev = null; const w = passTime(c, 1); saveCampaign(c); if (w) return wanderingFight(c, w); renderDungeon(c); });
  on('#dSearch', () => search(c)); on('#dRest', () => rest(c)); on('#dTend', () => tend(c)); on('#dLeave', () => leave(c));
  $('#dCtl').onchange = e => { S.heroCtl = e.target.value; };
  document.querySelectorAll('[data-to]').forEach(el => el.onclick = () => moveTo(c, el.dataset.to));
  document.querySelectorAll('.room.adj').forEach(el => el.onclick = el.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; if (foes && el.dataset.room !== x.prev) return toast('Foes bar the way — fight, or fall back the way you came.'); if (foes) { x.room = x.prev; x.prev = null; note(c, 'You fall back.'); saveCampaign(c); return renderDungeon(c); } moveTo(c, el.dataset.room); });
  document.querySelectorAll('[data-heal]').forEach(el => el.onclick = () => { const [a, b] = el.dataset.heal.split(':'); const h = c.heroes.find(q => q.id === a), t = c.heroes.find(q => q.id === b); const r = K.castHeal(h, t); note(c, `${K.heroLabel(h)} casts Treat Lesser Wounds on ${K.heroLabel(t)}: ${r.tot} vs ${r.target}, +${r.gain} hp.`); saveCampaign(c); renderDungeon(c); });
  document.querySelectorAll('[data-pot]').forEach(el => el.onclick = () => { const h = c.heroes.find(q => q.id === el.dataset.pot); const g = K.drinkPotion(h, 'heal'); note(c, `${K.heroLabel(h)} drinks a healing potion (+${g}).`); saveCampaign(c); renderDungeon(c); });
}
export { DUNGEONS };
