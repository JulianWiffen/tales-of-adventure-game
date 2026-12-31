// ===== Dungeon expeditions: move room to room; fight, sneak, talk, search, pick locks, rest — and get out alive =====
import { ROSTER } from '../rules/data.js';
import { mulberry32 } from '../rules/engine.js';
import * as K from '../rules/campaign.js';
import * as C from '../rules/challenges.js';
import { traitName, positiveTraits } from '../rules/checks.js';
import { DUNGEONS, newExpedition, roomFoes, roomMap, wanderCheck, expandFoes } from '../rules/dungeons.js';
import { $, esc, S, bar } from './app.js';
import { renderTown, companyBattle, awardXP, endOfFight, saveCampaign, alive } from './campaign.js';
import { toast } from './builder.js';

const dungeonOf = c => DUNGEONS.find(d => d.id === c.active);
const xp = c => C.ensure(c.expeditions[c.active]);
const partySize = c => C.fit(c).length || 1;
const foeSummary = C.summarise;
function note(c, text, calc) { const x = xp(c); x.log = x.log || []; x.log.push({ t: x.time, text, calc }); if (x.log.length > 250) x.log.shift(); }
const notes = (c, lines) => lines.forEach(l => note(c, l.text, l.calc));
const actor = () => S.actor || null;

export function enterDungeon(c, id) {
  c.expeditions = c.expeditions || {};
  const d = DUNGEONS.find(x => x.id === id);
  if (!c.expeditions[id] || c.expeditions[id].complete) c.expeditions[id] = Object.assign(newExpedition(d), { seed: (Math.random() * 4294967296) >>> 0, log: [] });
  const x = C.ensure(c.expeditions[id]);
  c.active = id; x.room = d.start; x.prev = null; delete x.stuck;
  if (!x.lead || !C.fit(c).some(h => h.id === x.lead)) x.lead = (C.fit(c)[0] || {}).id;
  K.logEvent(c, `The company enters ${d.name}.`); note(c, `You stand at ${d.rooms[d.start].name.toLowerCase()}.`);
  if (d.rooms[d.start].trap && !x.traps[d.start]) x.threshold = true;
  saveCampaign(c); renderDungeon(c);
}
function leave(c) {
  const d = dungeonOf(c); c.active = null; c.day++;
  K.logEvent(c, `The company leaves ${d.name} and returns to the Hall (day ${c.day}).`);
  saveCampaign(c); renderTown(c);
}
// ----- time and wandering monsters -----
function passTime(c, turns, noisy) {
  const d = dungeonOf(c), x = xp(c); const rnd = mulberry32((x.seed + x.time * 7919 + (noisy ? 17 : 0)) >>> 0);
  const safe = d.rooms[x.room].safe;
  for (let i = 0; i < turns; i++) {
    x.time++;
    const w = wanderCheck(d, rnd) || (noisy && i === 0 ? wanderCheck(d, rnd) : null);
    if (w && !(safe && !noisy && rnd() < 0.5)) return w;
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
// after any action: time passes (noise draws attention), then redraw or fight
function after(c, { turns = 1, noise = false, fight = null } = {}) {
  const d = dungeonOf(c), x = xp(c);
  if (noise) { const roused = C.makeNoise(d, x, x.room); note(c, `The noise echoes away${roused.length ? ` — in ${roused.map(r => d.rooms[r].name.toLowerCase()).join(' and ')}, something is listening` : ''}.`); }
  if (fight) { saveCampaign(c); return fightRoom(c, fight.surprise); }
  const w = passTime(c, turns, noise); saveCampaign(c);
  if (w) return wanderingFight(c, w);
  renderDungeon(c);
}
// ----- moving -----
async function moveTo(c, to, { sneaking = false } = {}) {
  const d = dungeonOf(c), x = xp(c); const tr = d.rooms[x.room].trap;
  if (x.stuck) return toast(`${K.heroLabel(c.heroes.find(h => h.id === x.stuck.hero))} is still caught fast.`);
  if (C.doorLocked(d, x, x.room, to)) return toast('That way is shut fast.');
  if (tr && tr.blocks && x.traps[x.room] === 'spotted' && to !== x.prev) return toast(`${tr.name} bars the way — disarm it or brave it.`);
  const careful = !!x.careful;
  x.prev = x.room; x.room = to; const first = !x.visited.includes(to); if (first) x.visited.push(to);
  note(c, `${sneaking ? 'You slip through' : careful ? 'You advance slowly' : 'You go'} to ${d.rooms[to].name.toLowerCase()}.`);
  if (first || !x.traps[to]) { const r = await C.enterRoom(c, d, x, to, careful); notes(c, r.lines); if (r.sprung) endOfFight(c); if (!alive(c).length) { c.active = null; saveCampaign(c); return renderTown(c); } }
  after(c, { turns: careful ? 2 : 1 });
}
// ----- fights in rooms -----
function fightRoom(c, surprise) {
  const d = dungeonOf(c), x = xp(c), room = d.rooms[x.room];
  const foes = roomFoes(d, x, x.room, partySize(c));
  x.trapFought = x.trapFought || [];
  const trapped = room.fight && room.fight.trapped && !x.cleared.includes(x.room) && !x.trapFought.includes(x.room) && (!room.trap || x.traps[x.room] !== 'spotted');
  if (room.fight && room.fight.trapped) x.trapFought.push(x.room);
  companyBattle(c, { name: room.name, map: roomMap(d, x.room, room, x.seed), foes, morale: room.fight ? room.fight.morale : undefined, trapped, surprise, onDone: res => afterFight(c, x.room, res) });
}
function checkGoal(c) {
  const d = dungeonOf(c), x = xp(c);
  const goal = Object.entries(d.rooms).find(([, r]) => r.goal);
  if (goal && x.cleared.includes(goal[0]) && !x.complete) { x.complete = true; awardXP(c, d.completeXP || 0); note(c, `The heart of ${d.name} is won (+${d.completeXP} XP each).`); K.logEvent(c, `${d.name} is conquered! ${d.completeXP} XP each.`); }
}
function afterFight(c, roomId, res) {
  const d = dungeonOf(c), x = xp(c); const room = roomId ? d.rooms[roomId] : null;
  c.fights++;
  const parts = [];
  if (res.won) {
    const gain = room ? (room.fight ? (x.cleared.includes(roomId) ? 1 : room.fight.xp || 3) : 2) : 2;
    if (room && room.fight && !x.cleared.includes(roomId)) x.cleared.push(roomId);
    if (roomId) { delete x.adds[roomId]; delete x.aware[roomId]; }
    awardXP(c, gain); parts.push(`Victory — ${gain} XP each.`);
    const s = K.encounterSilver(res.beaten); if (s) { c.silver += s; parts.push(`${s} silver from the fallen.`); }
  } else if (res.retreated) {
    parts.push('The company falls back.');
    if (roomId) {
      const own = room.fight && !x.cleared.includes(roomId) ? expandFoes(room.fight.foes, partySize(c)).length : 0;
      const left = res.standing.slice(own); if (left.length) x.adds[roomId] = left.map(id => ({ id })); else delete x.adds[roomId];
      x.aware[roomId] = true;
      if (x.prev) { x.room = x.prev; x.prev = null; }
    }
  } else parts.push('Defeat.');
  if (res.fled.length && room) {
    const to = room.fallback || room.exits.find(e => !x.cleared.includes(e) && e !== x.prev) || null;
    if (to && to !== roomId) { x.adds[to] = (x.adds[to] || []).concat(res.fled.map(id => ({ id }))); x.aware[to] = true; parts.push(`${res.fled.length} fled towards ${d.rooms[to].name.toLowerCase()}.`); }
  }
  if (room && room.alarm && !x.alarms.includes(roomId) && (res.rounds > room.alarm.afterRounds || res.fled.length)) {
    x.alarms.push(roomId); const a = room.alarm;
    x.adds[a.to] = (x.adds[a.to] || []).concat(expandFoes(a.foes, partySize(c)).map(f => ({ id: f.id }))); x.aware[a.to] = true;
    if (x.cleared.includes(a.to)) x.cleared = x.cleared.filter(r => r !== a.to);
    parts.push(a.text);
  }
  parts.push(...res.lines);
  note(c, parts.join(' ')); K.logEvent(c, `${d.name} — ${room ? room.name : 'wandering foes'}: ${parts.join(' ')}`);
  checkGoal(c);
  endOfFight(c);
  if (!alive(c).length) { c.active = null; saveCampaign(c); return renderTown(c); }
  if (!res.won && !res.retreated) { c.active = null; c.day++; K.logEvent(c, `The survivors stagger out of ${d.name} and limp back to the Hall.`); saveCampaign(c); return renderTown(c); }
  if (x.stuck && !c.heroes.find(h => h.id === x.stuck.hero && h.alive)) delete x.stuck;
  saveCampaign(c); renderDungeon(c);
}
// ----- resting and healing -----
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
  note(c, `${K.heroLabel(healer.h)} binds wounds (no surgeon’s tools: a disadvantage die).`, [...msgs, ...st].join('; '));
  after(c);
}
// ----- parley -----
function speak(c, approach, bribe) {
  const d = dungeonOf(c), x = xp(c);
  const r = C.talk(c, d, x, approach, actor(), bribe); notes(c, r.lines);
  if (r.won) { const w = C.applyParleyWin(c, d, x, r.effect); notes(c, w.lines); if (w.xp) { awardXP(c, w.xp); note(c, `${w.xp} XP each for getting past without bloodshed.`); } checkGoal(c); K.logEvent(c, `${d.name} — ${d.rooms[x.room].name}: talked our way through.`); return after(c); }
  if (r.lost) { const l = C.applyParleyLoss(c, d, x, r.effect); notes(c, l.lines); if (l.fight) return after(c, { fight: {} }); }
  after(c);
}

// ----- drawing -----
function mapSvg(d, x) {
  const R = d.rooms; const ex = id => C.knownExits(d, x, id);
  const vis = id => x.visited.includes(id) || x.scouted.includes(id) || x.visited.some(v => ex(v).includes(id));
  const P = id => [70 + R[id].pos[0] * 150, 40 + R[id].pos[1] * 92];
  const shown = Object.keys(R).filter(vis).map(P);
  const x0 = Math.min(...shown.map(p => p[0])) - 80, x1 = Math.max(...shown.map(p => p[0])) + 80, y0 = Math.min(...shown.map(p => p[1])) - 40, y1 = Math.max(...shown.map(p => p[1])) + 40;
  const Wd = Math.max(x1 - x0, 420), Ht = y1 - y0; const vx = x0 - (Wd - (x1 - x0)) / 2;
  let edges = '', nodes = ''; const seen = new Set();
  for (const id of Object.keys(R)) for (const e of ex(id)) {
    const k = [id, e].sort().join(); if (seen.has(k) || !vis(id) || !vis(e) || !(x.visited.includes(id) || x.visited.includes(e))) continue; seen.add(k);
    const [a, b] = [P(id), P(e)]; const locked = C.doorLocked(d, x, id, e);
    edges += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${locked ? 'var(--foe)' : 'var(--ink2)'}" stroke-width="2" ${x.visited.includes(id) && x.visited.includes(e) ? '' : 'stroke-dasharray="5 4"'}/>`;
    if (locked) edges += `<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 + 4}" text-anchor="middle" font-size="13" fill="var(--foe)">🔒</text>`;
  }
  for (const [id, r] of Object.entries(R)) {
    if (!vis(id)) continue; const [cx, cy] = P(id); const known = x.visited.includes(id); const seenIn = known || x.scouted.includes(id);
    const here = x.room === id; const foes = seenIn && roomFoes(d, x, id, 1).length; const adj = ex(x.room).includes(id);
    const fill = here ? 'var(--hl)' : !seenIn ? 'var(--paper2)' : foes ? 'var(--foeBg)' : 'var(--sageBg)';
    const stroke = here ? 'var(--gold)' : foes ? 'var(--foe)' : seenIn ? 'var(--sage)' : 'var(--rule)';
    const tag = !seenIn ? 'unexplored' : foes ? (x.aware[id] ? 'foes (watchful)' : 'foes') : x.peace.includes(id) ? 'at peace' : r.goal ? (x.complete ? 'won' : 'the goal') : !known ? 'scouted' : x.looted.includes(id) ? 'searched' : x.searched && x.searched.includes(id) ? 'searched' : 'clear';
    nodes += `<g class="room ${adj ? 'adj' : ''}" data-room="${id}" tabindex="${adj ? 0 : -1}" role="${adj ? 'button' : 'img'}" aria-label="${esc(seenIn ? r.name : 'Unexplored')}"><rect x="${cx - 62}" y="${cy - 26}" width="124" height="52" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${here ? 4 : 2}" ${known ? '' : 'stroke-dasharray="4 3"'}/>
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="13" fill="var(--ink)">${esc(seenIn ? (r.name.length > 20 ? r.name.slice(0, 19) + '…' : r.name) : '?')}</text>
      <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" fill="var(--ink2)">${tag}</text></g>`;
  }
  return `<svg viewBox="${vx} ${y0} ${Wd} ${Ht}" class="dmap" role="img" aria-label="Map of ${esc(d.name)}">${edges}${nodes}</svg>`;
}
function parleyPanel(c, d, x, room) {
  const p = room.parley; if (!p) return '';
  const st = C.talkState(x, x.room); if (st.over) return '';
  const foes = roomFoes(d, x, x.room, partySize(c)).length;
  if (room.fight && !foes) return '';
  const who = actor() ? C.fit(c).filter(h => h.id === actor()) : C.fit(c);
  const traits = [...new Set(who.flatMap(h => positiveTraits(h._def)))];
  const opts = [`<option value="persuade:none">Persuade — plain speaking</option>`, ...traits.map(t => `<option value="persuade:${t}">Persuade — a ${t} approach</option>`)];
  if (p.deceive !== false) opts.push('<option value="deceive">Deceive them</option>');
  if (p.intimidate !== false && foes) opts.push('<option value="intimidate">Intimidate them</option>');
  const read = st.read && !st.read.none ? `<p class="small"><b>Your read:</b> ${esc(C.describeRead(st.read))}</p>` : '';
  return `<div class="parley"><h3>Talk to ${esc(p.who)}</h3><p class="small">${esc(p.text || '')}</p>${read}${st.fails ? `<p class="small foe">${st.fails} failed ${st.fails > 1 ? 'attempts' : 'attempt'}: each adds a disadvantage die.</p>` : ''}
    <div class="row"><select id="pApproach" aria-label="Approach">${opts.join('')}</select>${p.bribe ? `<label class="small"><input type="checkbox" id="pBribe" ${c.silver < p.bribe ? 'disabled' : ''}> offer ${p.bribe} silver</label>` : ''}<button class="primary" id="pSpeak">Speak</button>${p.read && !st.read ? '<button id="pRead">Read them (empathy)</button>' : ''}</div></div>`;
}
export function renderDungeon(c) {
  S.view = 'dungeon'; S.campaign = c;
  const d = dungeonOf(c), x = xp(c), room = d.rooms[x.room];
  const foes = roomFoes(d, x, x.room, partySize(c));
  const exits = C.knownExits(d, x, x.room);
  const canLeave = d.exits.includes(x.room) && !foes.length;
  const healer = K.fieldHealer(alive(c));
  const heal = alive(c).filter(K.canHealSpell);
  const tr = room.trap; const trapState = x.traps[x.room];
  const stuckHero = x.stuck ? c.heroes.find(h => h.id === x.stuck.hero) : null;
  const canSneak = foes.length && !x.aware[x.room] && !(room.fight && room.fight.alert && !x.cleared.includes(x.room) && !(tr && trapState === 'spotted'));
  let acts = '';
  if (x.threshold) {
    acts = `<p>How do you go in?</p><div class="row"><button class="primary" data-approach="1">Slowly, searching every step</button><button data-approach="0">Press on — time matters</button></div>`;
    return paint(c, d, x, room, acts);
  }
  if (stuckHero) acts += `<div class="row"><button class="primary" id="dFree">Free ${esc(K.heroLabel(stuckHero))} from the trap</button></div>`;
  if (foes.length) {
    acts += `<p><b class="foe">Foes:</b> ${esc(foeSummary(foes))}${x.aware[x.room] ? ' — <i>watchful</i>' : ''}</p>${room.fight && room.fight.text && !x.cleared.includes(x.room) ? `<p class="small">${esc(room.fight.text)}</p>` : ''}
      <div class="row"><button class="primary" id="dFight">Fight</button>${canSneak && !stuckHero ? '<button id="dAmbush">Sneak up and ambush</button>' : ''}${x.prev ? `<button id="dBack">Fall back to ${esc(d.rooms[x.prev].name.toLowerCase())}</button>` : ''}${d.exits.includes(x.room) ? '<button id="dLeave">Turn back to town</button>' : ''}</div>`;
    const past = exits.filter(e => e !== x.prev && !C.doorLocked(d, x, x.room, e));
    if (canSneak && past.length && !stuckHero) acts += `<div class="row small" style="margin-top:6px"><span class="muted">Creep past to:</span>${past.map(e => `<button class="x" data-creep="${e}">${x.visited.includes(e) || x.scouted.includes(e) ? esc(d.rooms[e].name) : 'the way on'}</button>`).join('')}</div>`;
    if (!canSneak) acts += `<p class="small muted">${room.fight && room.fight.alert && !x.aware[x.room] ? 'They are lying in wait — there is no sneaking past.' : 'They are watchful — there is no sneaking past now.'}</p>`;
  }
  acts += parleyPanel(c, d, x, room);
  if (!foes.length) {
    const ts = C.treasureState(d, x, x.room);
    acts += `<div class="row">${'<button class="primary" id="dSearch">Search the room</button>'}<button id="dRest">Rest half an hour</button>${healer && alive(c).some(h => h.state.hp < h._def.hp || h.state.st.bleeding) ? `<button id="dTend">${esc(K.heroLabel(healer.h))} tends wounds</button>` : ''}${canLeave ? '<button id="dLeave">Leave the dungeon</button>' : ''}</div>`;
    if (ts === 'locked') { const key = 'treasure:' + x.room; const li = C.lockInfo(d, x, key); acts += lockRow(x, key, li); }
    if (tr && trapState === 'spotted' && tr.blocks) acts += `<div class="row"><b class="foe small">${esc(tr.name)}</b><button data-disarm="1">Disarm it (skulduggery)</button><button data-brave="1">Brave it</button></div>`;
    acts += `<h3 style="margin-top:12px">Onward</h3><div class="row">${exits.map(e => { const locked = C.doorLocked(d, x, x.room, e); const known = x.visited.includes(e) || x.scouted.includes(e); return `<button data-to="${e}" ${locked ? 'disabled' : ''}>${known ? esc(d.rooms[e].name) : 'An unexplored way'}${known && roomFoes(d, x, e, partySize(c)).length ? ' (foes)' : ''}${locked ? ' 🔒' : ''}</button>${!x.visited.includes(e) && !locked && !x.scouted.includes(e) ? `<button class="x" data-scout="${e}" title="Send someone ahead to look">Scout</button>` : ''}`; }).join('')}</div>`;
    for (const e of exits) if (C.doorLocked(d, x, x.room, e)) { const key = 'door:' + [x.room, e].sort().join('|'); acts += lockRow(x, key, C.lockInfo(d, x, key), x.visited.includes(e) || x.scouted.includes(e) ? d.rooms[e].name : 'the way on'); }
  }
  acts += `<label class="small"><input type="checkbox" id="dCareful" ${x.careful ? 'checked' : ''}> Move carefully — search for traps as you go (slower)</label>`;
  return paint(c, d, x, room, acts);
}
function paint(c, d, x, room, acts) {
  const heal = alive(c).filter(K.canHealSpell);
  if (heal.length && !x.threshold) acts += `<div class="row small" style="margin-top:8px">${heal.map(h => alive(c).filter(t => t.state.hp < t._def.hp).map(t => `<button class="x" data-heal="${h.id}:${t.id}">${esc(K.heroLabel(h))}: Treat Lesser Wounds on ${esc(K.heroLabel(t))} (2 mana)</button>`).join('')).join('')}</div>`;
  const party = c.heroes.filter(h => h.alive).map(h => `<div class="pmini"><b>${esc(h._def.name)}</b>${h.id === x.lead ? ' <span class="chip small">leading</span>' : ''}<div class="bars">${bar('HP', h.state.hp, h._def.hp, 'h')}${bar('Stm', h.state.stm, h._def.stm, '')}${h._def.mana ? bar('Mana', h.state.mana, h._def.mana, 'm') : ''}</div>${K.PERSIST.filter(k => h.state.st[k]).map(k => `<span class="cond">${esc(K.COND_NAMES[k])}</span>`).join(' ')}<span class="small muted">${h.state.potions.heal ? ` · ${h.state.potions.heal} healing` : ''}${h.state.potions.stamina ? ` · ${h.state.potions.stamina} stamina` : ''}</span>${h.state.potions.heal && h.state.hp < h._def.hp ? ` <button class="x" data-pot="${h.id}">Drink</button>` : ''}</div>`).join('');
  const fitH = C.fit(c);
  const total = Object.values(d.rooms).filter(r => r.fight).length;
  $('#app').innerHTML = `<div class="toolbar"><span class="sc" style="font-size:22px">${esc(d.name)}</span><span class="chip">Turn ${x.time}</span><span class="chip">${c.silver} silver</span><span class="chip">${x.cleared.filter(r => d.rooms[r].fight).length} of ${total} encounters overcome</span>
   <span style="margin-left:auto" class="row small"><label class="muted">Leading <select id="dLead">${fitH.map(h => `<option value="${h.id}" ${h.id === x.lead ? 'selected' : ''}>${esc(K.heroLabel(h))}</option>`).join('')}</select></label>
   <label class="muted">Who acts <select id="dActor"><option value="">Best for each job</option>${fitH.map(h => `<option value="${h.id}" ${h.id === S.actor ? 'selected' : ''}>${esc(K.heroLabel(h))}</option>`).join('')}</select></label>
   <label class="muted">In battle <select id="dCtl"><option value="human" ${S.heroCtl === 'human' ? 'selected' : ''}>You</option><option value="ai" ${S.heroCtl === 'ai' ? 'selected' : ''}>The computer</option></select></label></span></div>
  <div class="dungeon"><div><div class="panel">${mapSvg(d, x)}<p class="small muted">Click a neighbouring room to go there. Dashed rooms are unexplored; red ones hold foes; 🔒 marks a shut door.</p></div>
    <div class="panel"><h3>The company</h3><div class="pgrid">${party}</div></div></div>
   <div><div class="panel room"><h2>${esc(room.name)}</h2><p>${esc(room.text)}</p>${room.safe ? '<p class="small ally">A quiet spot: wandering foes are less likely to find you resting here.</p>' : ''}${acts}</div>
    <div class="panel"><h3>The expedition</h3><div class="log xlog" style="height:320px">${[...(x.log || [])].reverse().map(e => `<div><b>Turn ${e.t}.</b> ${esc(e.text)}${e.calc ? `<div class="calc">${esc(e.calc)}</div>` : ''}</div>`).join('')}</div></div></div></div>`;
  bindDungeon(c);
}
function lockRow(x, key, li, toLabel) {
  const jam = x.jammed.includes(key);
  return `<div class="row lockrow"><b class="small">${esc(li.label)}${toLabel ? ` (to ${esc(toLabel)})` : ''}</b>${li.lock.pick === false || jam ? '' : `<button data-pick="${key}">Pick the lock (skulduggery, ${li.lock.target})</button>`}<button data-force="${key}">Force it (might + athletics) — noisy</button>${jam ? '<span class="small foe">jammed</span>' : ''}</div>`;
}
function bindDungeon(c) {
  const d = dungeonOf(c), x = xp(c); const foes = roomFoes(d, x, x.room, partySize(c)).length;
  const on = (id, f) => { const el = $(id); if (el) el.onclick = f; };
  on('#dFight', () => fightRoom(c, null));
  on('#dAmbush', () => { const r = C.sneak(c, d, x, 'ambush'); notes(c, r.lines); after(c, { fight: { surprise: r.surprise } }); });
  on('#dBack', () => { const p = x.prev; note(c, 'You fall back.'); x.room = p; x.prev = null; after(c); });
  on('#dSearch', () => { const r = C.searchRoom(c, d, x, actor()); notes(c, r.lines); after(c); });
  on('#dRest', () => rest(c)); on('#dTend', () => tend(c)); on('#dLeave', () => leave(c));
  on('#dFree', async () => { const r = await C.freeStuck(c, x, actor()); notes(c, r.lines); endOfFight(c); after(c); });
  on('#pSpeak', () => speak(c, $('#pApproach').value, $('#pBribe') && $('#pBribe').checked));
  on('#pRead', () => { const r = C.readThem(c, d, x, actor()); notes(c, r.lines); after(c); });
  const careful = $('#dCareful'); if (careful) careful.onchange = e => { x.careful = e.target.checked; saveCampaign(c); };
  $('#dCtl').onchange = e => { S.heroCtl = e.target.value; };
  $('#dLead').onchange = e => { x.lead = e.target.value; saveCampaign(c); renderDungeon(c); };
  $('#dActor').onchange = e => { S.actor = e.target.value || null; renderDungeon(c); };
  document.querySelectorAll('[data-approach]').forEach(el => el.onclick = async () => { const careful = el.dataset.approach === '1'; x.careful = careful; delete x.threshold; const r = await C.enterRoom(c, d, x, x.room, careful); notes(c, r.lines); if (r.sprung) endOfFight(c); after(c, { turns: careful ? 2 : 1 }); });
  document.querySelectorAll('[data-to]').forEach(el => el.onclick = () => moveTo(c, el.dataset.to));
  document.querySelectorAll('[data-creep]').forEach(el => el.onclick = () => { const r = C.sneak(c, d, x, 'creep'); notes(c, r.lines); if (r.passed) { saveCampaign(c); return moveTo(c, el.dataset.creep, { sneaking: true }); } after(c, { fight: { surprise: r.surprise } }); });
  document.querySelectorAll('[data-scout]').forEach(el => el.onclick = () => { const r = C.scout(c, d, x, el.dataset.scout, actor()); notes(c, r.lines); after(c); });
  document.querySelectorAll('[data-pick]').forEach(el => el.onclick = () => { const r = C.pickLock(c, d, x, el.dataset.pick, actor()); notes(c, r.lines); after(c, { noise: !!r.noise }); });
  document.querySelectorAll('[data-force]').forEach(el => el.onclick = () => { const r = C.forceLock(c, d, x, el.dataset.force, actor()); notes(c, r.lines); after(c, { noise: r.noise }); });
  document.querySelectorAll('[data-disarm]').forEach(el => el.onclick = async () => { const r = await C.disarmTrap(c, d, x, actor()); notes(c, r.lines); endOfFight(c); after(c); });
  document.querySelectorAll('[data-brave]').forEach(el => el.onclick = async () => { const tr = d.rooms[x.room].trap; x.traps[x.room] = 'sprung'; const r = await C.springTrap(c, x, x.room, tr, C.leader(c, x)); notes(c, r.lines); endOfFight(c); after(c); });
  document.querySelectorAll('.room.adj').forEach(el => el.onclick = el.onkeydown = e => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    if (foes && el.dataset.room !== x.prev) return toast('Foes bar the way — fight, sneak past, talk, or fall back the way you came.');
    if (foes) { x.room = x.prev; x.prev = null; note(c, 'You fall back.'); return after(c); }
    moveTo(c, el.dataset.room);
  });
  document.querySelectorAll('[data-heal]').forEach(el => el.onclick = () => { const [a, b] = el.dataset.heal.split(':'); const h = c.heroes.find(q => q.id === a), t = c.heroes.find(q => q.id === b); const r = K.castHeal(h, t); note(c, `${K.heroLabel(h)} casts Treat Lesser Wounds on ${K.heroLabel(t)}.`, `${r.tot} vs ${r.target}, +${r.gain} hp`); saveCampaign(c); renderDungeon(c); });
  document.querySelectorAll('[data-pot]').forEach(el => el.onclick = () => { const h = c.heroes.find(q => q.id === el.dataset.pot); const g = K.drinkPotion(h, 'heal'); note(c, `${K.heroLabel(h)} drinks a healing potion (+${g}).`); saveCampaign(c); renderDungeon(c); });
}
export { DUNGEONS, ROSTER, traitName };
