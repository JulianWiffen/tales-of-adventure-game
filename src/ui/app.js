import { EFFECTS, SPELLS, ART_NAMES, SKILL_NAMES, ROSTER, TACTICS, ROSTER_TAC, SCENARIOS, MORALE } from '../rules/data.js';
import { clamp, pick, outcome, OUT_NAME, Unit, Battle, newSeed } from '../rules/engine.js';
import { AI } from '../rules/ai.js';
import { renderCampaigns } from './campaign.js';
import { customChars, syncRoster, silver, derived, openBuilder, openExport, openImport } from './builder.js';

// ===== Obscure Tales battle simulator — UI =====
export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const CELL = 40;
export const store = { get(k, d) { try { const v = localStorage.getItem('ot_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ot_' + k, JSON.stringify(v)); } catch (e) { } } };

export const S = {
  view: 'setup', scenario: store.get('scenario', 'i-goblins'), party: store.get('party', ['squire', 'reiver', 'hearthguard', 'stormpriest']),
  foes: null, foeMorale: 'default', heroCtl: store.get('heroCtl', 'human'), foeCtl: 'ai', surprise: 'none', quick: false,
  speed: store.get('speed', 350), autoSkip: store.get('autoSkip', true), battle: null, logs: [], paused: false,
  targeting: null, prompt: null, sel: null, attackMods: { wild: false, precise: false }, batch: null,
};

// ---------- the twisted Rackham tree (procedural ink) ----------
export function inkTree(seed = 7) {
  let s = seed; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const paths = [];
  const branch = (x, y, ang, len, w, depth) => {
    if (depth <= 0 || len < 4) return;
    const bend = (r() - .5) * 1.1; const x1 = x + Math.cos(ang) * len * .5 + Math.cos(ang + bend) * len * .2, y1 = y + Math.sin(ang) * len * .5;
    const a2 = ang + (r() - .5) * .7; const x2 = x + Math.cos(a2) * len, y2 = y + Math.sin(a2) * len;
    paths.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke-width="${w.toFixed(2)}"/>`);
    if (depth > 3 && r() < .5) paths.push(`<path d="M${(x + x2) / 2} ${(y + y2) / 2} q${(r() * 6 - 3).toFixed(1)} ${(r() * 6 - 3).toFixed(1)} ${(r() * 10 - 5).toFixed(1)} ${(r() * 8 - 4).toFixed(1)}" stroke-width=".6" opacity=".7"/>`);
    const n = depth > 6 ? 2 : (r() < .6 ? 2 : 3);
    for (let i = 0; i < n; i++) branch(x2, y2, a2 + (i - (n - 1) / 2) * (.45 + r() * .5) + (r() - .5) * .3, len * (.68 + r() * .14), w * .66, depth - 1);
  };
  branch(330, 330, -Math.PI / 2 - .08, 84, 15, 9);
  // roots
  for (let i = 0; i < 7; i++) { const a = Math.PI * (.05 + i * .13) ; paths.push(`<path d="M330 326 q${(Math.cos(a) * 40).toFixed(1)} ${(8 + r() * 10).toFixed(1)} ${(Math.cos(a) * (70 + r() * 60)).toFixed(1)} ${(6 + r() * 10).toFixed(1)}" stroke-width="${(3 + r() * 4).toFixed(1)}"/>`); }
  // hounds' eyes in the dark undergrowth
  const eyes = [[160, 300], [205, 312], [470, 305], [520, 296], [560, 314]].map(([x, y]) => `<g fill="var(--foe)"><circle cx="${x}" cy="${y}" r="2.6"/><circle cx="${x + 9}" cy="${y + 1}" r="2.6"/></g>`).join('');
  const grass = Array.from({ length: 70 }, (_, i) => { const x = 20 + i * 9 + r() * 6; return `<path d="M${x.toFixed(1)} 340 q${(r() * 6 - 3).toFixed(1)} -${(8 + r() * 14).toFixed(1)} ${(r() * 10 - 5).toFixed(1)} -${(14 + r() * 22).toFixed(1)}" stroke-width=".9"/>`; }).join('');
  return `<svg viewBox="0 0 660 350" role="img" aria-label="An ink drawing of a gnarled tree, eyes glinting in the undergrowth">
  <defs><radialGradient id="mist" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="var(--sageBg)"/><stop offset="1" stop-color="var(--bg)" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="330" cy="200" rx="330" ry="170" fill="url(#mist)"/>
  <path d="M0 340 Q160 322 330 334 T660 338 L660 350 L0 350Z" fill="var(--paper2)"/>
  <g fill="none" stroke="var(--tree)" stroke-linecap="round">${paths.join('')}${grass}</g>${eyes}</svg>`;
}

// ---------- setup ----------
export function scenario() { return SCENARIOS.find(s => s.id === S.scenario) || SCENARIOS[0]; }
export function defaultFoes() { const sc = scenario(); const p = Math.max(1, S.party.length); return sc.enemies(p).map(e => ({ id: e.id, arrive: e.arrive || 0, pos: e.pos, tac: e.tac || '' })); }
export function renderSetup() {
  if (!S.foes) S.foes = defaultFoes();
  const sc = scenario();
  const pcs = ROSTER.filter(r => r.pc);
  const sets = [['custom', 'Your characters'], ['marches', 'The Lost Marches'], ['saravar', 'Saravar, City of Paths']];
  S.party = S.party.filter(id => ROSTER.some(r => r.id === id));
  const foePick = ROSTER.filter(r => !r.pc);
  const maxP = sc.maxParty || 6;
  $('#app').innerHTML = `
  <div class="modes"><button class="sel" aria-pressed="true">Skirmishes</button><button id="toCampaign">Campaign</button><span class="small muted">Run one-off battles here, or start a campaign with a lasting company.</span></div>
  <div class="hero"><div><p class="intro">Fight out <b>Obscure Tales</b> battles on an inked map: every roll, parry, pressed attack and soak follows the v1.0.6 rules. Play the heroes yourself or let both sides fight it out, then run a hundred battles to see how an encounter really leans.</p>
  <p class="muted small">Characters, foes and encounters come from the pregenerated heroes and <i>Croak and Dagger</i>. Each foe fights to its stat block’s Tactics line, which sets its flavour.</p></div>${inkTree(11)}</div>
  <section class="step"><h2><span class="n">I.</span>Choose the encounter</h2>
   ${[['intro', 'Introductory skirmishes', 'Gentler fights for learning the rules or a first session.'], ['croak', 'Croak and Dagger', 'Encounters from the adventure — several are meant to be hard.'], ['custom', 'Your own', '']].map(([g, n, d]) => `<h3 style="margin-top:12px">${n}</h3>${d ? `<p class="small muted" style="margin:0 0 6px">${d}</p>` : ''}<div class="grid">${SCENARIOS.filter(s => s.group === g).map(s => `<div class="card pick ${s.id === S.scenario ? 'on' : ''}" data-sc="${s.id}" tabindex="0" role="button"><div class="t">${esc(s.name)}</div><div class="s">${esc(s.text)}</div>${s.group === 'croak' ? `<div class="s"><i>${esc(s.src)}</i></div>` : ''}</div>`).join('')}</div>`).join('')}</section>
  <section class="step"><h2><span class="n">II.</span>Gather the heroes <span class="muted small">(${S.party.length}/${maxP})</span></h2>
   ${sets.map(([k, n]) => `<h3>${n}</h3><div class="grid">${pcs.filter(p => p.set === k).map(p => `<div class="card pick ${S.party.includes(p.id) ? 'on' : ''}" data-pc="${p.id}" tabindex="0" role="button"><div class="row"><span class="seal">${esc(p.glyph)}</span><div class="t">${esc(p.name)}</div></div><div class="s">${esc(p.blurb)}${p.companion ? ' <b>+ bear</b>' : ''}</div>${k === 'custom' ? `<button class="x" data-edit="${p.id}" style="margin-top:6px">Edit</button>` : ''}</div>`).join('')}${k === 'custom' ? `<div class="card pick newpc" id="newPc" tabindex="0" role="button"><div class="t">+ Build a new character</div><div class="s">100 XP, 100 silver and the rules from <i>Building a Character</i>.</div></div>` : ''}</div>${k === 'custom' ? `<div class="row" style="margin-top:6px"><button class="x" id="expAll" ${pcs.some(p => p.set === 'custom') ? '' : 'disabled'}>Export all as JSON</button><button class="x" id="impAll">Import JSON</button></div>` : ''}`).join('')}
  </section>
  <section class="step"><h2><span class="n">III.</span>Muster the foes</h2>
   <div class="enemyList">${S.foes.map((f, i) => { const r = ROSTER.find(x => x.id === f.id); const rt = ROSTER_TAC[f.id] || {}; return `<div class="card onfoe"><span class="seal foe">${esc(r.glyph)}</span><div class="t">${esc(r.name)}${f.arrive ? ` <span class="small muted">arrives round ${f.arrive}</span>` : ''}<div class="s">${esc(f.tac ? TACTICS[f.tac].txt : (rt.txt || r.blurb))}</div></div>
     <select data-tac="${i}" aria-label="Tactics for ${esc(r.name)}"><option value="">As written: ${esc(TACTICS[rt.tac || 'hero'].name.split(' –')[0])}</option>${Object.entries(TACTICS).map(([k, t]) => `<option value="${k}" ${f.tac === k ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
     <button class="x" data-rm="${i}" aria-label="Remove">✕</button></div>`; }).join('') || '<p class="muted">No foes yet — add some below.</p>'}</div>
   <div class="row" style="margin-top:8px"><select id="addFoe">${foePick.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select><button id="addFoeBtn">Add foe</button><button id="resetFoes">Reset to the encounter</button></div>
   <div class="opts">
    <label>Foe morale<select id="morale"><option value="default">As the encounter sets it</option>${Object.entries(MORALE).map(([k, v]) => `<option value="${k}" ${S.foeMorale === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <label>Heroes played by<select id="heroCtl"><option value="human" ${S.heroCtl === 'human' ? 'selected' : ''}>You</option><option value="ai" ${S.heroCtl === 'ai' ? 'selected' : ''}>The computer</option></select></label>
    <label>Foes played by<select id="foeCtl"><option value="ai" ${S.foeCtl === 'ai' ? 'selected' : ''}>The computer (as GM)</option><option value="human" ${S.foeCtl === 'human' ? 'selected' : ''}>You</option></select></label>
    <label>Surprise<select id="surprise"><option value="none">Nobody is surprised</option><option value="B" ${S.surprise === 'B' ? 'selected' : ''}>Heroes ambush the foes</option><option value="A" ${S.surprise === 'A' ? 'selected' : ''}>Foes ambush the heroes</option></select></label>
    <label>Minions<select id="quick"><option value="0">Full rules for foes</option><option value="1" ${S.quick ? 'selected' : ''}>Simplified monsters (option 1, p74)</option></select></label>
   </div></section>
  <div class="go"><button class="primary" id="begin" ${S.party.length ? '' : 'disabled'}>Begin the battle</button><button id="sim100">Simulate 100 battles</button><button id="sim500">Simulate 500</button><span class="muted small">Simulations use the computer for both sides.</span></div>
  <details class="small" style="margin-top:10px"><summary>Replay a battle</summary><p class="muted">Every battle shows its seed in the chronicle. The same seed, setup and choices replay it exactly — useful for checking a rule or reporting a bug.</p><label>Seed <input id="seed" inputmode="numeric" value="${S.seed ?? ''}" placeholder="leave blank for a fresh battle" style="max-width:260px"></label></details>
  ${rulesNotes()}`;
  document.querySelectorAll('[data-sc]').forEach(el => el.onclick = el.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; S.scenario = el.dataset.sc; store.set('scenario', S.scenario); const sc = scenario(); if (sc.maxParty && S.party.length > sc.maxParty) S.party = S.party.slice(0, sc.maxParty); S.foes = null; renderSetup(); });
  document.querySelectorAll('[data-pc]').forEach(el => el.onclick = el.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; const id = el.dataset.pc; if (S.party.includes(id)) S.party = S.party.filter(x => x !== id); else if (S.party.length < maxP) S.party.push(id); else if (maxP === 1) S.party = [id]; store.set('party', S.party); if (scenario().id !== 'custom') S.foes = null; renderSetup(); });
  $('#toCampaign').onclick = () => renderCampaigns();
  document.querySelectorAll('[data-edit]').forEach(el => el.onclick = e => { e.stopPropagation(); openBuilder(el.dataset.edit); });
  $('#expAll').onclick = () => openExport(customChars(), 'Export your characters');
  $('#impAll').onclick = () => openImport(() => renderSetup());
  $('#newPc').onclick = $('#newPc').onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; openBuilder(); };
  document.querySelectorAll('[data-rm]').forEach(el => el.onclick = () => { S.foes.splice(+el.dataset.rm, 1); renderSetup(); });
  document.querySelectorAll('[data-tac]').forEach(el => el.onchange = () => { S.foes[+el.dataset.tac].tac = el.value; renderSetup(); });
  $('#addFoeBtn').onclick = () => { S.foes.push({ id: $('#addFoe').value, arrive: 0, tac: '' }); renderSetup(); };
  $('#resetFoes').onclick = () => { S.foes = null; renderSetup(); };
  $('#morale').onchange = e => S.foeMorale = e.target.value;
  $('#heroCtl').onchange = e => { S.heroCtl = e.target.value; store.set('heroCtl', S.heroCtl); };
  $('#foeCtl').onchange = e => S.foeCtl = e.target.value;
  $('#surprise').onchange = e => S.surprise = e.target.value;
  $('#quick').onchange = e => S.quick = e.target.value === '1';
  $('#seed').onchange = e => { const v = e.target.value.trim(); S.seed = /^\d+$/.test(v) ? +v : null; };
  $('#begin').onclick = () => startBattle();
  $('#sim100').onclick = () => runBatch(100);
  $('#sim500').onclick = () => runBatch(500);
}
export function rulesNotes() {
  return `<details><summary>How the simulator reads the rules</summary><div class="rules">
  <p><b>Rolls.</b> 3d6 + attribute + skill against 10 + their attribute + skill; advantage and disadvantage dice keep the best or worst three. Double sixes, double ones and six-point margins give critical results; ties and mixed results are <i>in the balance</i>.</p>
  <p><b>Turns.</b> Two actions, a third for 2 stamina; held actions carry one over. Move is 5 + athletics metres on 1-metre squares; mud and shallow water cost double.</p>
  <p><b>Attacks.</b> After the roll the defender may parry, block or dodge (and allies with Bodyguard or ward spells may help); then the attacker may press once; then the defender may answer again. Shield, weapon parry and dodge can be combined in any mix (shield and dodge against missiles); one shield raise or parry per turn is free, further ones cost 2 stamina. Berserk can be started at any moment, even mid-attack, by spending the stamina. On a hit, the attacker may strike with all their might or skill.</p>
  <p><b>Damage.</b> Soak is 3d6 + might + armour (+ helm, tough, hide). Shortfall is spent on up to two Damage Effects choices, the rest on hit points. NPCs’ choices are made GM-style at random; you choose for heroes you control.</p>
  <p><b>Side effects.</b> Benefits and drawbacks use the combat lists on p8, and none can be repeated until two others have been chosen.</p>
  <p><b>Tactics.</b> How each foe spends stamina follows its stat block (parries, presses, extra attacks, all its might, soaking), so fights feel the way the GM intends rather than optimised. Change any foe’s tactics above.</p>
  <p><b>Morale.</b> NPC groups use the shaky / average / loyal / self-centred / determined / fanatic / mindless settings from p145; a side whose last fighters flee has lost.</p>
  <p><b>Simplifications.</b> The sheet stats are used for hp, stamina and mana; derived scores follow v1.0.6 (some pregen sheets predate it). Distraction for backstab: a foe caught by surprise (or asleep), or already fighting someone else on the far side of it from the attacker. Not yet modelled: mounts, grapples, shield bashes, faith and favour, nudges and re-rolls, line of sight.</p></div></details>`;
}

// ---------- building a battle ----------
export function makeUnits() {
  const sc = scenario(); const units = []; const count = {};
  const party = sc.maxParty ? S.party.slice(0, sc.maxParty) : S.party;
  party.filter(id => ROSTER.some(r => r.id === id)).forEach(id => { const d = ROSTER.find(r => r.id === id); units.push(new Unit(d, 'A')); if (d.companion) { const c = ROSTER.find(r => r.id === d.companion); units.push(new Unit(c, 'A', { morale: 'none', name: 'Bear (companion)' })); } });
  (S.foes || defaultFoes()).forEach(f => count[f.id] = (count[f.id] || 0) + 1);
  const seen = {};
  (S.foes || defaultFoes()).forEach(f => {
    const d = ROSTER.find(r => r.id === f.id); seen[f.id] = (seen[f.id] || 0) + 1;
    const name = count[f.id] > 1 ? `${d.name} ${seen[f.id]}` : d.name;
    const morale = S.foeMorale !== 'default' ? S.foeMorale : (sc.morale || undefined);
    const u = new Unit(d, 'B', { arrive: f.arrive, morale, name, quick: S.quick, tac: f.tac || undefined });
    if (f.pos) u.placePref = f.pos; units.push(u);
  });
  units.forEach(u => { if (u.side === 'A') u.morale = 'none'; });
  return units;
}
export const Human = { decide(b, u, req) { return new Promise(res => openPrompt(b, u, req, res)); } };

// opts (campaign): { sc, units, onEnd(battle) } — otherwise a skirmish from the muster screen
function finishCampaignBattle() { const c = S.campaignCtx; if (!c || c.done) return; c.done = true; c.onEnd(S.battle); }
export async function startBattle(opts = {}) {
  S.view = 'battle'; S.logs = []; S.herald = []; S.targeting = null; S.prompt = null; S.sel = null;
  const sc = opts.sc || scenario(); const units = opts.units || makeUnits();
  S.curSc = sc; S.campaignCtx = opts.onEnd ? { onEnd: opts.onEnd, done: false } : null;
  const ctrl = { A: S.heroCtl === 'human' ? Human : AI, B: S.foeCtl === 'human' ? Human : AI };
  let b = null;
  b = new Battle({ map: sc.map, units, ctrl, opts: { seed: opts.sc ? undefined : (S.seed ?? undefined), trapped: sc.trapped, surprise: opts.sc ? (opts.surprise || null) : (S.surprise === 'none' ? null : S.surprise), uiHook: (ev, x) => S.battle === b ? uiHook(ev, x) : null }, logger: l => { if (S.battle === b) { S.logs.push(l); if (l.detail) herald(l.detail); queueRender(); } } });
  S.battle = b; renderBattleShell();
  setTimeout(() => { const t = $('#seedTag'); if (t && b.seed != null) t.textContent = 'Seed ' + b.seed; }, 50);
  const res = await b.run();
  S.prompt = null; S.targeting = null; renderAll();
  return res;
}
export let rq = 0; function queueRender() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; renderAll(); }); }
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export function herald(d) {
  if (d.h) { S.herald = (S.herald || []).concat([{ ...d, t: Date.now() }]).slice(-5); renderHerald(); }
  if (d.uid && d.float) floatAt(d.uid, d.float, d.bad);
}
export function renderHerald() {
  const el = $('#herald'); if (!el) return;
  const H = S.herald || []; const n = H.length;
  el.innerHTML = H.map((x, i) => { const age = n - 1 - i; const tone = x.tag === 'Miss' || x.tag === 'Resisted' || x.tag === 'Soaked' ? 'neutral' : (x.side === 'A') === !!x.bad ? 'ill' : 'well';
    return `<div class="hl ${tone} ${age === 0 ? 'new' : ''}" style="opacity:${[1, .8, .6, .45, .3][age]}"><span class="tag">${esc(x.tag || '')}</span>${esc(x.h)}</div>`; }).join('');
}
export function floatAt(uid, text, bad) {
  const b = S.battle; const u = b && b.units.find(x => x.uid === uid); const g = document.getElementById('floats'); if (!u || !g) return;
  const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  const X = u.pos.x * CELL + CELL / 2, Y = u.pos.y * CELL - 2;
  t.setAttribute('x', X); t.setAttribute('y', Y); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'float ' + (bad ? (u.side === 'A' ? 'ill' : 'well') : 'neutral'));
  t.textContent = text; g.appendChild(t); setTimeout(() => t.remove(), 2200);
}
export async function uiHook(ev, u) {
  if (ev === 'beat') { if (S.speed) { renderAll(); await sleep(Math.max(450, S.speed * 1.6)); while (S.paused) await sleep(100); } return; }
  renderAll();
  const aiSide = u && S.battle.ctrl[u.side] === AI;
  if ((ev === 'turn' && aiSide) || ev === 'move') { while (S.paused) await sleep(100); if (S.speed) await sleep(S.speed); }
  if (ev === 'round' && S.speed) await sleep(S.speed / 2);
}

// ---------- battle rendering ----------
export function renderBattleShell() {
  const camp = !!S.campaignCtx;
  $('#app').innerHTML = `<div class="toolbar"><button id="back">${camp ? '← Retreat to town' : '← Back to the muster'}</button>${camp ? '' : '<button id="again">Fight again</button>'}
   <label class="small muted">Computer speed <select id="speed">${[[900, 'Slow'], [350, 'Steady'], [80, 'Brisk'], [0, 'Instant']].map(([v, n]) => `<option value="${v}" ${S.speed == v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
   <button id="pause">${S.paused ? 'Resume' : 'Pause'}</button>
   <label class="small muted"><input type="checkbox" id="autoskip" ${S.autoSkip ? 'checked' : ''}> Skip prompts where nothing can change</label>
   <span class="small muted" id="seedTag"></span><span class="sc" style="margin-left:auto;font-size:20px">${esc((S.curSc || scenario()).name)}</span></div>
  <div class="battle"><div><div class="order" id="order"></div><div class="mapbox"><svg id="map"></svg><div class="tip" id="tip"></div></div><div id="herald" aria-live="polite"></div><div id="legend" class="small muted" style="margin-top:6px"></div></div>
  <div class="side"><div id="result"></div><div class="panel" id="unitPanel"></div><div id="promptBox"></div><div class="panel"><h3>The chronicle</h3><div class="log" id="log" aria-live="polite"></div></div></div></div>`;
  $('#back').onclick = () => { if (S.campaignCtx) { const b = S.battle; if (!b.over) b.retreated = true; abortBattle(); return finishCampaignBattle(); } abortBattle(); S.view = 'setup'; renderSetup(); };
  if ($('#again')) $('#again').onclick = () => { abortBattle(); startBattle(); };
  $('#speed').onchange = e => { S.speed = +e.target.value; store.set('speed', S.speed); };
  $('#pause').onclick = e => { S.paused = !S.paused; e.target.textContent = S.paused ? 'Resume' : 'Pause'; };
  $('#autoskip').onchange = e => { S.autoSkip = e.target.checked; store.set('autoSkip', S.autoSkip); };
  $('#legend').innerHTML = 'Map key: trees, rocks and huts block movement · ≈ shallow water and mud cost double · dark pool: eels (16 damage a turn) · webs entangle. Click a token for its full stat block.';
  drawMapStatic(); renderAll();
}
export function abortBattle() { const b = S.battle; if (!b) return; b.over = b.over || { winner: null, reason: 'Abandoned' }; b.ctrl = { A: AI, B: AI }; if (S.prompt) { const r = S.prompt.res; S.prompt = null; r(null); } S.targeting = null; S.paused = false; }

export function terrSvg(t, x, y, seed) {
  const X = x * CELL, Y = y * CELL, c = CELL / 2; let r = seed;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  switch (t) {
    case 'T': { let p = `<path d="M${X + c - 3} ${Y + CELL - 4} q2 -12 ${(-1 + rnd() * 2).toFixed(1)} -20" stroke="var(--tree)" stroke-width="4" fill="none" stroke-linecap="round"/>`; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * .55 + (rnd() - .5) * .3; p += `<path d="M${X + c - 2} ${Y + 14} q${(Math.cos(a) * 8).toFixed(1)} ${(Math.sin(a) * 6).toFixed(1)} ${(Math.cos(a) * 15).toFixed(1)} ${(Math.sin(a) * 12 - 2).toFixed(1)}" stroke="var(--tree)" stroke-width="${(1.2 + rnd()).toFixed(1)}" fill="none" stroke-linecap="round"/>`; } return `<g>${p}<circle cx="${X + c}" cy="${Y + 12}" r="13" fill="var(--sage)" opacity=".16"/></g>`; }
    case 'R': return `<path d="M${X + 6} ${Y + CELL - 8} q2 -18 14 -22 q12 -3 15 10 q3 10 -4 12z" fill="var(--paper2)" stroke="var(--ink2)" stroke-width="1.4"/><path d="M${X + 14} ${Y + 20} q6 2 9 9" stroke="var(--ink2)" fill="none"/>`;
    case 'H': return `<rect x="${X + 1}" y="${Y + 1}" width="${CELL - 2}" height="${CELL - 2}" fill="var(--mud)" stroke="var(--ink2)"/><path d="M${X + 1} ${Y + 12} L${X + CELL - 1} ${Y + 12} M${X + 1} ${Y + 24} L${X + CELL - 1} ${Y + 24}" stroke="var(--ink2)" stroke-width=".8" stroke-dasharray="3 2"/>`;
    case '~': return `<rect x="${X}" y="${Y}" width="${CELL}" height="${CELL}" fill="var(--water)"/><path d="M${X + 5} ${Y + 14} q5 -4 10 0 t10 0 M${X + 14} ${Y + 29} q5 -4 10 0 t10 0" stroke="var(--water2)" fill="none" stroke-width="1.2"/>`;
    case 'M': return `<rect x="${X}" y="${Y}" width="${CELL}" height="${CELL}" fill="var(--mud)" opacity=".75"/>${Array.from({ length: 6 }, () => `<circle cx="${(X + 4 + rnd() * 32).toFixed(1)}" cy="${(Y + 4 + rnd() * 32).toFixed(1)}" r="1.1" fill="var(--ink2)"/>`).join('')}<path d="M${X + 8} ${Y + 34} l2 -10 M${X + 12} ${Y + 34} l-1 -12" stroke="var(--sage)" stroke-width="1"/>`;
    case 'P': return `<rect x="${X}" y="${Y}" width="${CELL}" height="${CELL}" fill="var(--pool)"/><path d="M${X + 8} ${Y + 18} q4 -5 8 0 t8 0" stroke="var(--water)" fill="none" opacity=".7"/>`;
    case 'W': case 'w': { const o = t === 'W' ? .8 : .35; let p = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; p += `M${X + c} ${Y + c} L${(X + c + Math.cos(a) * 19).toFixed(1)} ${(Y + c + Math.sin(a) * 19).toFixed(1)} `; } return `<g opacity="${o}" stroke="var(--ink2)" fill="none" stroke-width=".7"><path d="${p}"/><circle cx="${X + c}" cy="${Y + c}" r="6"/><circle cx="${X + c}" cy="${Y + c}" r="12"/><circle cx="${X + c}" cy="${Y + c}" r="18"/></g>`; }
  }
  return '';
}
export function drawMapStatic() {
  const b = S.battle; const svg = $('#map');
  svg.setAttribute('viewBox', `0 0 ${b.W * CELL} ${b.H * CELL}`);
  let g = `<defs><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .25  0 0 0 0 .15  0 0 0 .09 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
  <rect width="100%" height="100%" fill="var(--paper)"/><rect width="100%" height="100%" filter="url(#grain)"/>`;
  for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) g += terrSvg(b.terr(x, y), x, y, x * 31 + y * 17 + 5);
  g += `<g stroke="var(--rule)" stroke-width=".5" opacity=".55">${Array.from({ length: b.W + 1 }, (_, i) => `<line x1="${i * CELL}" y1="0" x2="${i * CELL}" y2="${b.H * CELL}"/>`).join('')}${Array.from({ length: b.H + 1 }, (_, i) => `<line x1="0" y1="${i * CELL}" x2="${b.W * CELL}" y2="${i * CELL}"/>`).join('')}</g>
  <rect x="1" y="1" width="${b.W * CELL - 2}" height="${b.H * CELL - 2}" fill="none" stroke="var(--ink)" stroke-width="2"/>
  <g id="hl"></g><g id="toks"></g><g id="floats"></g>`;
  svg.innerHTML = g;
  svg.onclick = onMapClick; svg.onmousemove = onMapHover; svg.onmouseleave = () => { $('#tip').style.display = 'none'; };
}
export function cellFromEvent(e) { const svg = $('#map'); const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.getScreenCTM().inverse()); return { x: Math.floor(p.x / CELL), y: Math.floor(p.y / CELL) }; }
export function renderAll() {
  if (S.view !== 'battle' || !S.battle || !$('#map')) return;
  const b = S.battle;
  // highlights
  let hl = '';
  if (S.targeting && S.targeting.cells) for (const c of S.targeting.cells) hl += `<rect class="cell reach" x="${c.x * CELL}" y="${c.y * CELL}" width="${CELL}" height="${CELL}"/>`;
  $('#hl').innerHTML = hl;
  const tset = new Set(S.targeting && S.targeting.units ? S.targeting.units.map(u => u.uid) : []);
  const cur = b.turnUnit;
  $('#toks').innerHTML = b.units.filter(u => u.placed && u.out !== 'fled').map(u => {
    const X = u.pos.x * CELL + CELL / 2, Y = u.pos.y * CELL + CELL / 2, R = 15;
    const col = u.side === 'A' ? 'var(--sage)' : 'var(--foe)';
    const hpf = clamp(u.hp / u.hpMax, 0, 1); const ang = hpf * 2 * Math.PI;
    const arc = hpf >= 1 ? `<circle cx="${X}" cy="${Y}" r="${R + 3}" fill="none" stroke="${col}" stroke-width="2" opacity=".55"/>` : hpf > 0 ? `<path d="M${X} ${Y - R - 3} A${R + 3} ${R + 3} 0 ${ang > Math.PI ? 1 : 0} 1 ${(X + Math.sin(ang) * (R + 3)).toFixed(1)} ${(Y - Math.cos(ang) * (R + 3)).toFixed(1)}" fill="none" stroke="${col}" stroke-width="2.4"/>` : '';
    const marks = [u.st.prone && '↧', (u.st.entangled || u.st.heavyEntangled || u.st.earthbound) && '⌘', u.fear() && '!', u.st.asleep && 'z', u.st.berserk && '✶', u.morState === 'fleeing' && '⇢', u.st.stunned && '✷'].filter(Boolean).join('');
    if (u.out) return `<g class="tok" data-uid="${u.uid}" opacity=".55"><circle cx="${X}" cy="${Y}" r="${R - 2}" fill="var(--paper2)" stroke="${col}" stroke-dasharray="3 2"/><path d="M${X - 8} ${Y - 8} L${X + 8} ${Y + 8} M${X + 8} ${Y - 8} L${X - 8} ${Y + 8}" stroke="var(--ink2)" stroke-width="2"/></g>`;
    return `<g class="tok ${tset.has(u.uid) ? 'tgt' : ''} ${cur === u ? 'cur' : ''}" data-uid="${u.uid}"><circle class="halo" cx="${X}" cy="${Y}" r="${R + 6}"/>${arc}<circle class="ring" cx="${X}" cy="${Y}" r="${R}" fill="${u.side === 'A' ? 'var(--sageBg)' : 'var(--foeBg)'}" stroke="${col}" ${u.st.prone ? `transform="rotate(25 ${X} ${Y})"` : ''}/>
      <text x="${X}" y="${Y + 5}" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="${u.glyph.length > 2 ? 11 : 15}" fill="var(--ink)">${esc(u.glyph)}</text>${marks ? `<text x="${X + R - 2}" y="${Y - R + 4}" font-size="12" fill="var(--gold)" font-weight="700">${marks}</text>` : ''}</g>`;
  }).join('');
  // initiative order
  $('#order').innerHTML = b.order.map(u => `<span class="chip ${u.side === 'A' ? 'a' : 'b'} ${cur === u ? 'now' : ''} ${u.out ? 'out' : ''}">${esc(u.name.replace(/^The /, ''))}</span>`).join('') + (b.round ? `<span class="chip">Round ${b.round}</span>` : '');
  // unit panel
  const show = S.sel ? b.units.find(x => x.uid === S.sel) : cur || b.units[0];
  $('#unitPanel').innerHTML = show ? unitCard(show, b) : '';
  // log
  const lg = $('#log'); const atBottom = lg.scrollTop + lg.clientHeight >= lg.scrollHeight - 30;
  lg.innerHTML = S.logs.slice(-400).map(l => `<div class="${l.cls}">${esc(l.msg)}</div>`).join('');
  if (atBottom) lg.scrollTop = lg.scrollHeight;
  // result
  if (b.over) {
    const win = b.over.winner === 'A';
    const sum = b.units.map(u => `${u.name}: ${u.out ? { ko: 'knocked out', unconscious: 'unconscious', dead: 'slain', fled: 'fled' }[u.out] : u.morState === 'fleeing' ? 'fleeing' : `${u.hp}/${u.hpMax} hp`}`).join(' · ');
    $('#result').innerHTML = `<div class="banner ${win ? '' : 'lose'}"><div class="big">${b.over.winner ? (win ? 'The heroes prevail' : 'The heroes are defeated') : esc(b.over.reason)}</div><div class="small">${esc(sum)}</div>${S.campaignCtx ? '<button class="primary" id="toTown" style="margin-top:10px">Count the cost and return to town</button>' : ''}</div>`;
    if ($('#toTown')) $('#toTown').onclick = () => finishCampaignBattle();
  } else $('#result').innerHTML = '';
  renderPrompt();
}
export function bar(label, v, m, cls) { return `<span>${label}</span><span class="bar ${cls}"><i style="width:${m ? clamp(v / m * 100, 0, 100) : 0}%"></i></span><span>${v}/${m}</span>`; }
export function condList(u) {
  const C = []; const st = u.st;
  const add = (t, g) => C.push(`<span class="cond ${g ? 'g' : ''}">${esc(t)}</span>`);
  if (u.out) add({ ko: 'Knocked out', unconscious: 'Unconscious', dead: 'Slain', fled: 'Fled' }[u.out]);
  if (u.morState !== 'ok') add(u.morState === 'fleeing' ? 'Fleeing' : 'Half-hearted');
  if (st.prone) add('Prone'); if (st.stunned) add('Stunned ×' + st.stunned); if (st.disarmed) add('Disarmed'); if (st.bleeding) add('Bleeding');
  if (st.entangled) add('Entangled'); if (st.heavyEntangled) add('Heavily entangled'); if (st.earthbound) add('Earthbound'); if (st.trapped) add('In a man-trap');
  if (st.onEdge) add('On edge −1'); if (st.afraid) add('Afraid −2'); if (st.frightened) add('Frightened −3'); if (st.asleep) add('Asleep'); if (st.paralysed) add('Paralysed'); if (st.dazzled) add('Dazzled');
  ['concussed', 'armWound', 'legWound', 'armBroken', 'legBroken', 'armSevered', 'legSevered', 'scar', 'oneEye', 'bothEyes', 'tempBlind', 'throat', 'throatSerious', 'kitTangled', 'poison'].forEach(k => { if (st[k]) add(EFFECTS.find(e => e.id === k) ? EFFECTS.find(e => e.id === k).name.split(' (')[0] : k === 'poison' ? 'Poisoned' : k); });
  if (st.sprain) add('Sprain ×' + st.sprain); if (st.torn) add('Torn muscles ×' + st.torn); if (st.armourDamaged) add('Armour −' + 2 * st.armourDamaged); if (st.baleful) add('Baleful ×' + st.baleful);
  if (st.berserk) add('Berserk', 1); if (st.inspired) add('Inspired +' + st.inspired.val, 1); if (st.prepParry) add('Ready to parry', 1); if (st.prepDodge) add('Ready to dodge', 1); if (st.held) add('Held action', 1);
  (u.advNext || []).forEach(a => add(`+${a.dice} adv (${a.kind === 'ranged' ? 'aimed' : 'manoeuvre'})`, 1)); (u.defMan || []).forEach(a => add(`Defensive −${a.dice}`, 1));
  u.fx.forEach(f => add(f.name + (f.val ? ` ${f.kind === 'tremours' || f.kind === 'weakness' ? '−' : '+'}${f.val}` : ''), !f.hostile));
  if (u.channel) add(`Channelling ${SPELLS[u.channel.spell].name} ${u.channel.done}/${u.channel.cost}`, 1);
  return C.join('');
}
export function unitCard(u, b) {
  const ws = u.weapons.map((w, i) => { const sk = w.natural ? u.skill('brawl') : u.skill(w.skill); const dmg = w.base + (w.mm === 0 ? 0 : u.might * (w.mm || 1)); return `${i === u.ready ? '<b>' : ''}${esc(w.name)} +${u.agi + sk + (w.hitBonus || 0)} / ${dmg}${w.range ? ` (${w.range[0]}/${w.range[1]}m${w.ammo < 50 ? ', ' + w.ammo + ' left' : ''})` : ''}${w.offhand ? ' off-hand' : ''}${i === u.ready ? '</b>' : ''}`; }).join(' · ');
  const sk = Object.entries(u.sk).filter(([k, v]) => v).map(([k, v]) => `${SKILL_NAMES[k] || ART_NAMES[k] || k} ${v}`).join(', ');
  return `<div class="ucard"><div class="hd"><span class="seal ${u.side === 'B' ? 'foe' : ''}">${esc(u.glyph)}</span><div><div class="sc" style="font-size:20px;color:var(--ink)">${esc(u.name)}</div><div class="small muted">${u.side === 'A' ? 'Hero' : 'Foe'} · ${b.ctrl[u.side] === AI ? 'computer' : 'you'}${u.side === 'B' ? ' · morale ' + u.morale : ''}${b.turnUnit === u ? ` · <b>${u.acts} action${u.acts === 1 ? '' : 's'} left</b>` : ''}</div></div></div>
  <div class="bars">${bar('HP', u.hp, u.hpMax, 'h')}${bar('Stamina', u.stm, u.stmMax, '')}${u.manaMax ? bar('Mana', u.mana, u.manaMax, 'm') : ''}</div>
  <div class="stats">Might ${u.might} · Agility ${u.agi} · Int ${u.int} · Presence ${u.pres}<br>Defence: melee ${u.meleeDef(b)} · missile ${u.missileDef(b)} · magic ${u.magicDef()} · Soak +${u.soakMod(true, false)} <span class="small">(${u.soakParts(true, false).filter(p => p[1]).map(([k, v]) => k + ' ' + (v > 0 ? '+' : '') + v).join(', ')})</span> · Move ${u.moveDist()}m<br>${ws || 'No weapons'}${u.shield ? ` · ${esc(u.shield.name)}${u.shield.splinters ? ' (splintered)' : ''}` : ''}<br><span class="small">${esc(sk)}</span>${u.spells.length ? `<br><span class="small">Spells: ${u.spells.map(s => esc(SPELLS[s].name)).join(', ')}</span>` : ''}${u.side === 'B' ? `<br><span class="small"><i>Tactics: ${esc(u.tac.bookTxt || u.tac.txt)}</i></span>` : ''}</div>
  <div class="conds">${condList(u)}</div></div>`;
}
export function onMapHover(e) {
  const b = S.battle; if (!b) return; const c = cellFromEvent(e); const u = b.units.find(x => x.placed && x.pos.x === c.x && x.pos.y === c.y && x.out !== 'fled');
  const tip = $('#tip'); if (!u) { tip.style.display = 'none'; return; }
  const box = $('.mapbox').getBoundingClientRect();
  tip.innerHTML = `<b>${esc(u.name)}</b><br>HP ${u.hp}/${u.hpMax} · Stm ${u.stm}/${u.stmMax}${u.manaMax ? ` · Mana ${u.mana}/${u.manaMax}` : ''}<br>Def ${u.meleeDef(b)}/${u.missileDef(b)}/${u.magicDef()} · Soak +${u.soakMod(true, false)}${b.turnUnit && b.turnUnit !== u ? `<br>${b.dist(b.turnUnit, u)}m from ${esc(b.turnUnit.name)}` : ''}<div class="conds">${condList(u)}</div>`;
  tip.style.display = 'block'; tip.style.left = Math.min(e.clientX - box.left + 14, box.width - 310) + 'px'; tip.style.top = (e.clientY - box.top + 14) + 'px';
}
export function onMapClick(e) {
  const b = S.battle; const c = cellFromEvent(e);
  const u = b.units.find(x => x.placed && x.pos.x === c.x && x.pos.y === c.y && x.out !== 'fled');
  const T = S.targeting;
  if (T) {
    if (T.units && u && T.units.includes(u)) { const f = T.onUnit; S.targeting = null; f(u); return; }
    if (T.cells && T.cells.some(k => k.x === c.x && k.y === c.y)) { const f = T.onCell; S.targeting = null; f(c); return; }
  }
  if (u) { S.sel = u.uid; renderAll(); }
}

// ---------- prompts (human decisions) ----------
export function openPrompt(b, u, req, res) {
  // auto-resolve trivial prompts
  if (req.type === 'defend' && S.autoSkip && !(u.ab.berserk && !u.st.berserk)) { const cur = outcome(req.total, req.def, req.kept); const all = req.options.reduce((s, o) => s + o.add, 0); if (outcome(req.total, req.def + all, req.kept) === cur) return res([]); }
  if (req.type === 'press' && S.autoSkip && req.after === req.outcome) return res(false);
  if (req.type === 'strike' && !req.mightAdd && !req.skillAdd) return res({});
  if ((req.type === 'benefit' || req.type === 'drawback') && req.list.length === 1) return res(req.list[0].id);
  S.prompt = { b, u, req, res };
  if (req.type === 'turn') { S.sel = null; S.spellForm = null; }
  renderAll();
  const pb = $('#promptBox'); if (pb && req.type !== 'turn') pb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
export function answer(v) { const p = S.prompt; if (!p) return; S.prompt = null; S.targeting = null; p.res(v); renderAll(); }
export function renderPrompt() {
  const box = $('#promptBox'); if (!box) return;
  const p = S.prompt; if (!p || S.battle.over) { box.innerHTML = ''; return; }
  const { b, u, req } = p;
  const H = (title, body) => `<div class="panel prompt"><h3>${title}</h3>${body}</div>`;
  const O = (o) => `<span class="pred">${OUT_NAME[o]}</span>`;
  let html = '';
  switch (req.type) {
    case 'turn': html = turnPanel(b, u); break;
    case 'defend': {
      const D = S.defSel && S.defSel.req === req ? S.defSel : (S.defSel = { req, ids: new Set() });
      const chosen = req.options.filter(o => D.ids.has(o.id));
      const def = req.def + chosen.reduce((s, o) => s + o.add, 0);
      const spend = {}; chosen.forEach(o => { spend[o.who.uid] = (spend[o.who.uid] || 0) + o.cost; });
      const now = outcome(req.total, def, req.kept);
      const canAdd = o => { if (o.mana) return o.who.mana >= o.mana; return (spend[o.who.uid] || 0) + o.cost <= o.who.stm; };
      html = H(`${esc(req.attacker.name)} ${req.mode === 'melee' ? 'attacks' : 'shoots at'} ${esc(u.name)}`, `<div class="big">${req.total} vs ${def}</div><div class="small muted">Dice ${req.kept.join(', ')} · ${chosen.length ? 'with these defences' : 'as it stands'}: <b>${OUT_NAME[now]}</b>. Combine any defences you like.</div>
        ${u.ab.berserk && !u.st.berserk && u.stm >= 1 ? `<div class="toggles"><button data-bz="1">Go berserk now (+${u.ab.berserk} might to soak, free)</button></div>` : ''}
        <div class="choices">${req.options.map(o => { const on = D.ids.has(o.id); return `<button data-def="${o.id}" class="${on ? 'sel' : ''}" ${on || canAdd(o) ? '' : 'disabled'} aria-pressed="${on}">${on ? '✓ ' : ''}${esc(o.label)} <span class="pred">+${o.add}</span></button>`; }).join('')}
        <button data-defgo="1" class="primary">${chosen.length ? 'Defend' : 'Take it'} — ${OUT_NAME[now]}</button></div>`); break;
    }
    case 'press': { const c = req.mana ? 'mana' : 'stamina'; html = H(`Press the ${req.mana ? 'spell' : 'attack'} on ${esc(req.target.name)}?`, `<div class="big">${req.total} vs ${req.def}</div><div class="small muted">2 ${c} adds +${req.add} (you have ${req.mana ? u.mana : u.stm}): ${OUT_NAME[req.outcome]} → <b>${OUT_NAME[req.after]}</b></div><div class="choices"><button data-v="1">Press (+${req.add}, 2 ${c})</button><button data-v="0">Let it stand</button></div>`); break; }
    case 'strike': html = H(`A hit on ${esc(req.target.name)} — ${req.dmg} damage`, `<div class="small muted">Spend stamina to hit harder (2 each, you have ${u.stm}).</div>${u.ab.berserk && !u.st.berserk && u.stm >= 1 ? `<div class="toggles"><button data-bz="1">Go berserk now (+${u.ab.berserk * ((req.weapon && req.weapon.mm) || 1)} damage, free)</button></div>` : ''}<div class="choices">${req.mightAdd ? `<button data-k="might">Strike with all your might (+${req.mightAdd})</button>` : ''}${req.skillAdd ? `<button data-k="skill">Strike with all your skill (+${req.skillAdd})</button>` : ''}${req.mightAdd && req.skillAdd && u.stm >= 4 ? `<button data-k="both">Both (+${req.mightAdd + req.skillAdd}, 4 stamina)</button>` : ''}<button data-k="none">Just the blow</button></div>`); break;
    case 'balance': html = H(`In the balance against ${esc(req.target.name)}`, `<div class="choices"><button data-v="success">Succeed, but suffer a drawback</button><button data-v="fail">Fail, but gain a benefit</button></div>`); break;
    case 'benefit': html = H('Choose a benefit', `<div class="choices">${req.list.map(x => `<button data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>`); break;
    case 'drawback': html = H('Choose a drawback', `<div class="small muted">Agreed with the referee — pick the one that fits.</div><div class="choices">${req.list.map(x => `<button data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>`); break;
    case 'magicParry': html = H(`Magical parry?`, `<div class="small muted">${esc(req.helper.name)} can spend 1 mana to add +${req.add} to ${req.soak ? 'the soak' : 'magic defence'} (${req.soak ? `${req.total} vs ${req.dmg}` : `${req.total} vs ${req.def}`}).</div><div class="choices"><button data-v="1">Parry the spell</button><button data-v="0">Don’t</button></div>`); break;
    case 'boostHeal': html = H('Pour in more mana?', `<div class="small muted">Rolled ${req.total} vs ${req.dc}. 2 mana adds +${req.add}.</div><div class="choices"><button data-v="1">Yes</button><button data-v="0">No</button></div>`); break;
    case 'allocate': html = allocPanel(req); break;
  }
  box.innerHTML = html;
  box.querySelectorAll('[data-v]').forEach(el => el.onclick = () => { const v = el.dataset.v; answer(['1', '0'].includes(v) && ['press', 'magicParry', 'boostHeal'].includes(req.type) ? v === '1' : v); });
  box.querySelectorAll('[data-k]').forEach(el => el.onclick = () => { const k = el.dataset.k; answer({ might: k === 'might' || k === 'both', skill: k === 'skill' || k === 'both' }); });
  box.querySelectorAll('[data-def]').forEach(el => el.onclick = () => { const D = S.defSel; if (D.ids.has(el.dataset.def)) D.ids.delete(el.dataset.def); else D.ids.add(el.dataset.def); renderPrompt(); });
  box.querySelectorAll('[data-defgo]').forEach(el => el.onclick = () => { const ids = [...S.defSel.ids]; S.defSel = null; answer(ids); });
  box.querySelectorAll('[data-bz]').forEach(el => el.onclick = () => { b.goBerserk(u); if (req.type === 'strike') { const w = req.weapon; req.dmg += u.ab.berserk * ((w && w.mm) || 1); req.mightAdd = req.mightAdd ? u.might * ((w && w.mm) || 1) : 0; } renderAll(); });
  if (req.type === 'turn') bindTurn(b, u);
  if (req.type === 'allocate') bindAlloc(req);
}
// allocation
export function allocPanel(req) {
  const A = S.alloc || (S.alloc = { req, picks: {} });
  if (A.req !== req) { S.alloc = { req, picks: {} }; return allocPanel(req); }
  const used = Object.entries(A.picks).reduce((s, [id, n]) => s + EFFECTS.find(e => e.id === id).cost * n, 0);
  const rest = req.short - used; const nChoices = Object.keys(A.picks).length;
  const rows = req.options.map(e => { const n = A.picks[e.id] || 0; const can = (n > 0 || nChoices < 2) && rest >= e.cost && n < (e.stack || 1); return `<div class="row" style="justify-content:space-between;gap:6px"><span class="small">${esc(e.name)} <span class="muted">(${e.cost})</span></span><span class="row" style="gap:4px">${n ? `<button class="x" data-dec="${e.id}">−</button><b>${n}</b>` : ''}<button class="x" data-inc="${e.id}" ${can ? '' : 'disabled'}>+</button></span></div>`; }).join('');
  return `<div class="panel prompt"><h3>${esc(req.victim.name)} must absorb ${req.short}</h3><div class="small muted">${req.byAttacker ? 'You choose how your foe takes it. ' : ''}Up to two choices from the Damage Effects table; the rest comes off hit points (${req.victim.hp} left).</div>
  <div class="big">${rest} → hit points${rest >= req.victim.hp ? (rest > req.victim.hp ? ' — fatal!' : ' — unconscious') : ''}</div>
  <div style="max-height:260px;overflow:auto;margin:6px 0">${rows}</div><div class="choices"><button data-done="1" class="primary">Accept</button><button data-gm="1">Let the dice decide (GM style)</button></div></div>`;
}
export function bindAlloc(req) {
  const A = S.alloc;
  document.querySelectorAll('[data-inc]').forEach(el => el.onclick = () => { A.picks[el.dataset.inc] = (A.picks[el.dataset.inc] || 0) + 1; renderPrompt(); });
  document.querySelectorAll('[data-dec]').forEach(el => el.onclick = () => { const k = el.dataset.dec; A.picks[k]--; if (!A.picks[k]) delete A.picks[k]; renderPrompt(); });
  const done = document.querySelector('[data-done]'); if (done) done.onclick = () => { const out = Object.entries(A.picks).map(([id, n]) => ({ id, n })); S.alloc = null; answer(out); };
  const gm = document.querySelector('[data-gm]'); if (gm) gm.onclick = () => { S.alloc = null; answer(AI.allocate(S.battle, req.victim, Object.assign({}, req, { victim: Object.assign(Object.create(Object.getPrototypeOf(req.victim)), req.victim, { pc: false }) }))); };
}
// the turn panel
export function targetsFor(b, u, a) {
  const enemies = b.enemies(u);
  switch (a.act) {
    case 'charge': { const res = [...b.reach(u, u.moveDist()).values()]; return enemies.filter(e => b.dist(u, e) > 1 && res.some(v => !v.occupied && b.dist(v, e) === 1)); }
    case 'attack': { const w = u.weapon; const rng = w && w.range ? w.range[1] : 1; return enemies.filter(e => b.dist(u, e) <= rng); }
    case 'offhand': case 'manOff': return b.adjacentEnemies(u);
    case 'intimidate': return enemies.filter(e => b.dist(u, e) <= 15);
    case 'cast': { if (u.channel && u.channel.spell === a.spell) return null; const sp = SPELLS[a.spell]; if (sp.self || sp.kind === 'area') return null; const rng = Math.max(1.5, sp.range(u.artRank(sp.art)) + (a.spell === 'javelinOfFire' ? 10 : 0)); const pool = sp.ally ? [u, ...b.allies(u)] : enemies; return pool.filter(x => b.dist(u, x) <= rng); }
    default: return null;
  }
}
export function turnPanel(b, u) {
  const L = b.available(u);
  const groups = { Fight: ['attack', 'offhand', 'charge', 'manOff', 'manDef', 'aim', 'intimidate', 'doom'], Move: ['move', 'stand', 'prone', 'climb', 'breakFree', 'breakEarth', 'untangle'], Magic: ['cast', 'dispel'], Prepare: ['prepParry', 'prepDodge', 'ready', 'reload', 'recover', 'potion', 'inspire', 'wake'], Turn: ['extra', 'hold', 'end'] };
  const w = u.weapon;
  let html = `<div class="panel prompt"><h3>${esc(u.name)} — ${u.acts} action${u.acts === 1 ? '' : 's'}</h3>`;
  if (S.targeting) html += `<p class="small"><b>${esc(S.targeting.label)}</b></p><div class="choices">${S.targeting.any ? `<button id="anyT">${esc(S.targeting.any)}</button>` : ''}<button id="cancelT">Cancel</button></div>`;
  else if (S.spellForm) html += spellForm(b, u);
  else {
    if (u.ab.berserk && !u.st.berserk && u.stm >= 1) html += `<div class="toggles"><button data-bz="1">Go berserk — free, 1 stamina a round, +${u.ab.berserk} might</button></div>`;
    else if (u.st.berserk) html += `<p class="small"><b>Berserk</b> — +${u.ab.berserk} might, 1 stamina a round until the battle ends.</p>`;
    if (w && !w.range) html += `<div class="toggles"><button id="tWild" class="${S.attackMods.wild ? 'sel' : ''}">Wild swing (−1d, +3 dmg)</button><button id="tPrec" class="${S.attackMods.precise ? 'sel' : ''}">Precise (+1d, −3 dmg)</button></div>`;
    html += `<div class="acts">`;
    for (const [g, acts] of Object.entries(groups)) { const items = L.map((a, i) => ({ a, i })).filter(x => acts.includes(x.a.act)); if (!items.length) continue; html += `<div class="grp">${g}</div>` + items.map(x => { const t = targetsFor(b, u, x.a); const none = t && !t.length; return `<button data-i="${x.i}" ${none ? 'disabled title="No target in reach"' : ''}>${esc(x.a.label)}${none ? ' <span class="muted small">— none in reach</span>' : ''}</button>`; }).join(''); }
    html += `</div>`;
  }
  return html + '</div>';
}
export function bindTurn(b, u) {
  const L = b.available(u);
  const go = a => { S.attackMods = S.attackMods || {}; answer(Object.assign({}, a)); };
  const tw = $('#tWild'); if (tw) tw.onclick = () => { S.attackMods.wild = !S.attackMods.wild; if (S.attackMods.wild) S.attackMods.precise = false; renderPrompt(); };
  const tp = $('#tPrec'); if (tp) tp.onclick = () => { S.attackMods.precise = !S.attackMods.precise; if (S.attackMods.precise) S.attackMods.wild = false; renderPrompt(); };
  const c = $('#cancelT'); if (c) c.onclick = () => { S.targeting = null; renderAll(); };
  const an = $('#anyT'); if (an) an.onclick = () => { const f = S.targeting.onAny; S.targeting = null; f(); };
  if (S.spellForm) bindSpellForm(b, u);
  document.querySelectorAll('.acts [data-i]').forEach(el => el.onclick = () => {
    const a = L[+el.dataset.i];
    const enemies = b.enemies(u);
    const pickUnit = (label, units, fn, any) => { S.targeting = { label, units, onUnit: fn, any: any && any.label, onAny: any && any.fn }; renderAll(); };
    switch (a.act) {
      case 'move': { const res = b.reach(u, u.moveDist()); const cells = [...res.values()].filter(v => !v.occupied && !(v.x === u.pos.x && v.y === u.pos.y)); S.targeting = { label: 'Click a highlighted square to move there.', cells, onCell: c => go({ act: 'move', x: c.x, y: c.y }) }; renderAll(); return; }
      case 'charge': { const t = targetsFor(b, u, a); pickUnit('Choose a foe to charge.', t, t => go({ act: 'charge', tid: t.uid })); return; }
      case 'attack': { const w = u.weapon; const t = targetsFor(b, u, a); pickUnit(`Choose a target for ${w.name}${w.range ? ` (short ${w.range[0]}m / long ${w.range[1]}m)` : ''}.`, t, t => { const m = S.attackMods; S.attackMods = { wild: false, precise: false }; go({ act: 'attack', tid: t.uid, wild: m.wild, precise: m.precise }); }); return; }
      case 'offhand': pickUnit('Choose a foe for the free attack.', b.adjacentEnemies(u), t => go({ act: 'offhand', tid: t.uid, free: true })); return;
      case 'manOff': pickUnit('Manoeuvre against whom?', b.adjacentEnemies(u), t => go({ act: 'manOff', tid: t.uid })); return;
      case 'manDef': pickUnit('Guard against which foe?', b.adjacentEnemies(u), t => go({ act: 'manDef', tid: t.uid }), { label: 'Against the next attack from anyone', fn: () => go({ act: 'manDef', tid: null }) }); return;
      case 'intimidate': pickUnit('Intimidate whom? (within 15m)', enemies.filter(e => b.dist(u, e) <= 15), t => go({ act: 'intimidate', tid: t.uid })); return;
      case 'dispel': pickUnit('Dispel a spell on whom?', b.units.filter(x => !x.out && x.placed && x.fx.some(f => f.caster && f.caster.side !== u.side)), t => go({ act: 'dispel', tid: t.uid })); return;
      case 'cast': if (u.channel && u.channel.spell === a.spell) return go({ act: 'cast', spell: a.spell }); S.spellForm = { spell: a.spell, opts: {} }; renderAll(); return;
      default: go(a);
    }
  });
}
export function spellForm(b, u) {
  const F = S.spellForm; const sp = SPELLS[F.spell]; const art = u.artRank(sp.art); const rate = u.channelRate(sp.art);
  let cost = sp.cost; (sp.opts || []).forEach(o => cost += (F.opts[o.id] || 0) * o.cost);
  const acts = Math.ceil(cost / Math.max(1, rate));
  return `<div class="big">${esc(sp.name)}</div><p class="small">${esc(sp.desc)}</p>
  <div class="small muted">${ART_NAMES[sp.art]} ${art} · channel ${rate}/action · cost <b>${cost}</b> mana (you have ${u.mana}) · ${acts} action${acts > 1 ? 's' : ''} to cast · range ${sp.self ? 'self' : Math.max(1, sp.range(art)) + 'm'}</div>
  ${(sp.opts || []).map(o => `<div class="row" style="justify-content:space-between"><span class="small">${esc(o.name)} (${o.cost} mana)</span><span class="row" style="gap:4px"><button class="x" data-od="${o.id}">−</button><b>${F.opts[o.id] || 0}</b><button class="x" data-oi="${o.id}" ${(F.opts[o.id] || 0) >= o.max || cost + o.cost > u.mana ? 'disabled' : ''}>+</button></span></div>`).join('')}
  <div class="choices"><button class="primary" id="castGo" ${cost > u.mana ? 'disabled' : ''}>${sp.self ? 'Cast' : 'Choose target'}</button><button id="castCancel">Back</button></div>`;
}
export function bindSpellForm(b, u) {
  const F = S.spellForm; const sp = SPELLS[F.spell];
  document.querySelectorAll('[data-oi]').forEach(el => el.onclick = () => { F.opts[el.dataset.oi] = (F.opts[el.dataset.oi] || 0) + 1; renderPrompt(); });
  document.querySelectorAll('[data-od]').forEach(el => el.onclick = () => { F.opts[el.dataset.od] = Math.max(0, (F.opts[el.dataset.od] || 0) - 1); renderPrompt(); });
  $('#castCancel').onclick = () => { S.spellForm = null; renderAll(); };
  $('#castGo').onclick = () => {
    const opts = Object.assign({}, F.opts); S.spellForm = null;
    const send = x => answer(Object.assign({ act: 'cast', spell: F.spell, opts }, x));
    if (sp.self) return send({ tid: u.uid });
    const art = u.artRank(sp.art); const rng = Math.max(1.5, sp.range(art) + 5 * (opts.range || 0));
    if (sp.kind === 'area') { const cells = []; for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) if (b.dist(u, { x, y }) <= rng) cells.push({ x, y }); S.targeting = { label: `Choose the centre (radius ${sp.radius(art)}m — allies are caught too).`, cells, onCell: c => send({ point: c }) }; renderAll(); return; }
    const pool = sp.ally ? [u, ...b.allies(u)] : b.enemies(u); const t = pool.filter(x => b.dist(u, x) <= rng);
    const n = 1 + (opts.extra || 0); const tids = [];
    const next = () => { S.targeting = { label: n > 1 ? `Choose target ${tids.length + 1} of ${n}.` : `Choose a target for ${sp.name}.`, units: t, onUnit: x => { tids.push(x.uid); if (tids.length < n) next(); else send({ tid: tids[0], tids }); } }; renderAll(); };
    next();
  };
}

// ---------- batch simulation ----------
export async function runBatch(N) {
  S.view = 'batch'; const sc = scenario();
  $('#app').innerHTML = `<div class="toolbar"><button id="back">← Back to the muster</button><span class="sc" style="font-size:22px">${esc(sc.name)} — ${N} battles</span></div><div class="panel"><div class="progress"><i id="prog"></i></div><p class="small muted" id="progTxt">Fighting…</p><div id="batchOut"></div></div>`;
  let stop = false; $('#back').onclick = () => { stop = true; S.view = 'setup'; renderSetup(); };
  const agg = { A: 0, B: 0, D: 0, rounds: 0, units: {} };
  const t0 = performance.now(); const base = S.seed ?? newSeed();
  for (let i = 0; i < N && !stop; i++) {
    const units = makeUnits();
    const b = new Battle({ map: sc.map, units, ctrl: { A: AI, B: AI }, opts: { seed: (base + i) >>> 0, trapped: sc.trapped, surprise: S.surprise === 'none' ? null : S.surprise } });
    const r = await b.run();
    agg[r.winner || 'D']++; agg.rounds += b.round;
    units.forEach(u => { const k = u.side + '|' + u.name; const a = agg.units[k] || (agg.units[k] = { name: u.name, side: u.side, n: 0, down: 0, dead: 0, fled: 0, dealt: 0, taken: 0, hp: 0, present: 0 }); a.n++; if (!u.placed) return; a.present++; if (u.out === 'dead') a.dead++; if (u.out && u.out !== 'fled') a.down++; if (u.out === 'fled' || u.morState === 'fleeing') a.fled++; a.dealt += u.stats.dealt; a.taken += u.stats.taken; a.hp += Math.max(0, u.hp) / u.hpMax; });
    if (i % 5 === 4 || i === N - 1) { $('#prog').style.width = ((i + 1) / N * 100) + '%'; $('#progTxt').textContent = `${i + 1} of ${N} battles fought`; renderBatch(agg, i + 1); await sleep(0); }
  }
  if (!stop) $('#progTxt').textContent = `${N} battles in ${((performance.now() - t0) / 1000).toFixed(1)}s, both sides played by the computer using each foe’s tactics. Seeds ${base}–${(base + N - 1) >>> 0}.`;
}
export function renderBatch(a, n) {
  const pct = x => Math.round(x / n * 100) + '%';
  const rows = Object.values(a.units).sort((x, y) => x.side.localeCompare(y.side));
  $('#batchOut').innerHTML = `<div class="res"><div class="card"><div class="s">Heroes win</div><div class="big ally">${pct(a.A)}</div></div><div class="card"><div class="s">Foes win</div><div class="big foe">${pct(a.B)}</div></div><div class="card"><div class="s">Stalemate</div><div class="big">${pct(a.D)}</div></div><div class="card"><div class="s">Average length</div><div class="big">${(a.rounds / n).toFixed(1)}</div><div class="s">rounds</div></div></div>
  <div style="overflow-x:auto"><table class="stack"><thead><tr><th>Combatant</th><th class="n">Taken down</th><th></th><th class="n">Slain</th><th class="n">Fled</th><th class="n">Damage dealt*</th><th class="n">Damage taken*</th><th class="n">HP left</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td class="${r.side === 'A' ? 'ally' : 'foe'}">${esc(r.name)}</td><td class="n">${Math.round(r.down / Math.max(1, r.present) * 100)}%</td><td><div class="hbar"><i style="width:${r.down / Math.max(1, r.present) * 100}%"></i></div></td><td class="n">${Math.round(r.dead / Math.max(1, r.present) * 100)}%</td><td class="n">${Math.round(r.fled / Math.max(1, r.present) * 100)}%</td><td class="n">${(r.dealt / n).toFixed(1)}</td><td class="n">${(r.taken / Math.max(1, r.present)).toFixed(1)}</td><td class="n">${Math.round(r.hp / Math.max(1, r.present) * 100)}%</td></tr>`).join('')}</tbody></table></div>
  <p class="small muted">*Per battle: points that got past soak (spent on effects or hit points). Rates for reinforcements count only battles they reached.</p>`;
}


