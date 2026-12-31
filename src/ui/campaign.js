// ===== Campaign UI: the company, the town, and fights that leave their mark =====
import { ROSTER, SCENARIOS, SPELLS } from '../rules/data.js';
import { Unit, newSeed } from '../rules/engine.js';
import * as K from '../rules/campaign.js';
import { $, esc, S, store, startBattle, renderSetup, bar } from './app.js';
import { customChars, toDef, fromDef, costs, silver, openBuilder, showModal, toast } from './builder.js';
import { DUNGEONS, enterDungeon, renderDungeon } from './dungeon.js';

// ---------- storage ----------
const strip = (k, v) => (k === '_def' ? undefined : v);
export function campaigns() { return store.get('campaigns', []); }
function saveCampaign(c) { const L = campaigns().filter(x => x.id !== c.id); L.unshift(JSON.parse(JSON.stringify(c, strip))); store.set('campaigns', L); }
function loadCampaign(id) { const c = campaigns().find(x => x.id === id); if (c) hydrate(c); return c; }
function hydrate(c) { c.heroes.forEach(h => { h._def = toDef(h.build); }); return c; }
const alive = c => c.heroes.filter(h => h.alive);
const unspentXP = h => h.build.budget - costs(h.build).total;

// ---------- start / choose a campaign ----------
export function renderCampaigns() {
  S.view = 'campaigns';
  const L = campaigns();
  const pool = [...customChars().map(b => ({ key: 'c:' + b.id, name: b.name, blurb: b.concept || 'Your character', glyph: toDef(b).glyph })), ...ROSTER.filter(r => r.pc && r.set !== 'custom').map(r => ({ key: 'r:' + r.id, name: r.name, blurb: r.blurb, glyph: r.glyph }))];
  S.newCamp = S.newCamp || { name: '', picks: [] };
  const N = S.newCamp;
  $('#app').innerHTML = `<div class="toolbar"><button id="cBack">← Skirmishes</button><span class="sc" style="font-size:22px">Campaigns</span></div>
  <p class="intro">A campaign keeps your company between fights: wounds, injuries, spent stamina and mana, potions and arrows carry over; you rest, heal and re-equip in town, and spend the XP your victories earn.</p>
  ${L.length ? `<section class="step"><h2>Continue</h2><div class="grid">${L.map(c => `<div class="card"><div class="t">${esc(c.name)}</div><div class="s">Day ${c.day} · ${c.heroes.filter(h => h.alive).length} of ${c.heroes.length} heroes standing · ${c.silver} silver · ${c.fights} fights</div><div class="row" style="margin-top:6px"><button class="x" data-open="${c.id}">Continue</button><button class="x" data-exp="${c.id}">Export</button><button class="x" data-del="${c.id}">Delete</button></div></div>`).join('')}</div></section>` : ''}
  <section class="step"><h2>Begin a new campaign</h2>
   <label class="small muted" style="display:block;max-width:420px">Name<input id="cName" value="${esc(N.name)}" placeholder="e.g. The Croak and Dagger company" maxlength="60"></label>
   <h3 style="margin-top:12px">Choose up to six heroes <span class="muted small">(${N.picks.length}/6)</span></h3>
   <div class="grid">${pool.map(p => `<div class="card pick ${N.picks.includes(p.key) ? 'on' : ''}" data-pick="${p.key}" tabindex="0" role="button"><div class="row"><span class="seal">${esc(p.glyph)}</span><div class="t">${esc(p.name)}</div></div><div class="s">${esc(p.blurb)}</div></div>`).join('')}</div>
   <p class="small muted">Pregenerated heroes are copied into the campaign, so they can be trained without changing the originals. Each hero brings the silver left from their starting 100.</p>
   <div class="go"><button class="primary" id="cGo" ${N.picks.length ? '' : 'disabled'}>Gather at the Hall of the Warmest Hearth</button><button id="cImp">Import a campaign</button></div></section>`;
  $('#cBack').onclick = () => { S.view = 'setup'; renderSetup(); };
  $('#cName').onchange = e => N.name = e.target.value;
  document.querySelectorAll('[data-pick]').forEach(el => el.onclick = el.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; const k = el.dataset.pick; N.picks = N.picks.includes(k) ? N.picks.filter(x => x !== k) : N.picks.length < 6 ? [...N.picks, k] : N.picks; renderCampaigns(); });
  document.querySelectorAll('[data-open]').forEach(el => el.onclick = () => { const c = loadCampaign(el.dataset.open); if (c) (c.active ? renderDungeon(c) : renderTown(c)); });
  document.querySelectorAll('[data-exp]').forEach(el => el.onclick = () => exportCampaign(campaigns().find(x => x.id === el.dataset.exp)));
  document.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { if (el.dataset.sure) { store.set('campaigns', campaigns().filter(x => x.id !== el.dataset.del)); renderCampaigns(); } else { el.dataset.sure = 1; el.textContent = 'Click again to delete'; } });
  $('#cImp').onclick = importCampaign;
  $('#cGo').onclick = () => {
    const heroes = N.picks.map(k => { const [t, id] = k.split(':'); const build = t === 'c' ? JSON.parse(JSON.stringify(customChars().find(b => b.id === id))) : fromDef(ROSTER.find(r => r.id === id)); build.id = 'h' + Math.random().toString(36).slice(2, 9); const def = toDef(build); const h = K.newHero(build, def); h._def = def; return h; });
    const purse = heroes.reduce((s, h) => s + Math.max(0, 100 - silver(h.build)), 0);
    const c = K.newCampaign(N.name.trim() || 'The company', heroes, purse);
    S.newCamp = null; saveCampaign(c); renderTown(c);
  };
}
function exportCampaign(c) {
  const txt = JSON.stringify(c, strip, 2);
  showModal(`<h2>Export ${esc(c.name)}</h2><p class="small muted">The whole campaign as JSON — heroes, their builds and wounds, silver and the chronicle. Keep it in a file or import it on another browser.</p><textarea id="mTxt" rows="14" readonly class="mono">${esc(txt)}</textarea><div class="row" style="margin-top:8px"><button class="primary" id="mCopy">Copy JSON</button><span id="mMsg" class="small muted"></span></div>`, () => {
    $('#mCopy').onclick = async () => { try { await navigator.clipboard.writeText(txt); $('#mMsg').textContent = 'Copied.'; } catch (e) { $('#mTxt').select(); $('#mMsg').textContent = 'Selected — press Ctrl/Cmd+C.'; } };
  });
}
function importCampaign() {
  showModal(`<h2>Import a campaign</h2><label class="small">From a file <input type="file" id="mFile" accept=".json,application/json,text/plain"></label><textarea id="mTxt" rows="10" class="mono" placeholder="…or paste campaign JSON here"></textarea><div class="row" style="margin-top:8px"><button class="primary" id="mGo">Import</button><span id="mMsg" class="small"></span></div>`, close => {
    $('#mFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { $('#mTxt').value = rd.result; }; rd.readAsText(f); };
    $('#mGo').onclick = () => {
      try { const c = JSON.parse($('#mTxt').value); if (c.format !== 'obscure-tales-campaign' || !Array.isArray(c.heroes)) throw 0; hydrate(c); saveCampaign(c); close(); toast(`Imported ${c.name}.`); renderCampaigns(); }
      catch (e) { $('#mMsg').textContent = 'That isn’t campaign JSON from this game.'; $('#mMsg').className = 'small foe'; }
    };
  });
}

// ---------- the town ----------
const P = K.TOWN.physician;
function condRows(c, h) {
  const s = h.state; const rows = [];
  for (const k of K.PERSIST) {
    const v = s.st[k]; if (!v) continue;
    let label = K.COND_NAMES[k] + (typeof v === 'number' && v > 1 ? ' ×' + v : '');
    let act = '';
    if (s.treated && s.treated[k]) label += ` — treated, heals on day ${s.treated[k]}`;
    else if (K.TREATABLE[k]) { const [t] = K.TREATABLE[k]; const fee = t >= 16 ? P.treatSerious : P.treat; act = `<button class="x" data-treat="${h.id}:${k}">Physician (${fee}s, vs ${t + 2 * K.healCount(h)})</button>`; }
    else if (k === 'bleeding') act = `<button class="x" data-staunch="${h.id}">Staunch (${P.staunch}s, vs ${13 + 2 * K.healCount(h)})</button>`;
    else if (k === 'armourDamaged') act = `<button class="x" data-repair="${h.id}">Smith: repair (${K.TOWN.smithRepair * v}s)</button>`;
    else if (K.PERMANENT.includes(k)) label += ' — permanent';
    else if (k === 'baleful') label += ' — fades a level each week';
    rows.push(`<div class="brow"><span class="small foe">${esc(label)}</span>${act}</div>`);
  }
  if (s.shieldSplinters && h._def.sh) rows.push(`<div class="brow"><span class="small foe">Splintered shield</span><button class="x" data-shield="${h.id}">Buy a new one (${K.TOWN.shield[h._def.sh] || 10}s)</button></div>`);
  return rows.join('');
}
function heroCard(c, h) {
  const d = h._def; const s = h.state;
  if (!h.alive) return `<div class="card dead"><div class="row"><span class="seal" style="background:var(--ink2)">${esc(d.glyph)}</span><div><div class="t">${esc(d.name)}</div><div class="s">Fell in battle.</div></div></div></div>`;
  const xp = unspentXP(h);
  return `<div class="card hero-card"><div class="row"><span class="seal">${esc(d.glyph)}</span><div style="flex:1"><div class="t">${esc(d.name)}</div><div class="s">${xp > 0 ? `<b class="ally">${xp} XP to spend</b>` : 'No XP to spend'} · ${h.build.budget} XP in total</div></div></div>
   <div class="bars">${bar('HP', s.hp, d.hp, 'h')}${bar('Stamina', s.stm, d.stm, '')}${d.mana ? bar('Mana', s.mana, d.mana, 'm') : ''}</div>
   ${s.hp <= 0 ? '<div class="small foe">Too badly hurt to fight until healed.</div>' : ''}
   ${condRows(c, h)}
   <div class="small muted" style="margin:4px 0">Healing received today: ${s.healsToday}${s.st.baleful ? ` (+${s.st.baleful} baleful)` : ''} · Potions: ${s.potions.heal || 0} healing, ${s.potions.stamina || 0} stamina${Object.entries(s.ammo).map(([k, n]) => ` · ${k === 'javelin' ? 'Javelins' : 'Arrows/bolts'}: ${n}`).join('')}</div>
   <div class="row" style="gap:6px">
    <button class="x" data-bandage="${h.id}" ${s.hp >= d.hp ? 'disabled' : ''}>Physician: bandage (${P.bandage}s)</button>
    ${s.potions.heal ? `<button class="x" data-pot="${h.id}:heal">Drink healing potion</button>` : ''}${s.potions.stamina && s.stm < d.stm ? `<button class="x" data-pot="${h.id}:stamina">Drink stamina potion</button>` : ''}
    <button class="x" data-train="${h.id}" ${xp > 0 ? '' : 'disabled'}>Train</button>
    <button class="x" data-buy="${h.id}">Market</button></div></div>`;
}
export function renderTown(c) {
  S.view = 'town'; S.campaign = c;
  const A = alive(c);
  const groups = [['intro', 'Introductory skirmishes'], ['croak', 'Croak and Dagger']];
  $('#app').innerHTML = `<div class="toolbar"><button id="tBack">← Campaigns</button><span class="sc" style="font-size:22px">${esc(c.name)}</span><span class="chip">Day ${c.day}</span><span class="chip">${c.silver} silver</span><button class="x" id="tExport" style="margin-left:auto">Export</button></div>
  <div class="town"><div>
   <section class="panel"><h2>The Hall of the Warmest Hearth</h2><p class="small muted">Rest and recover, see the physician and smith, buy kit and train before setting out again. A night at the inn costs ${K.TOWN.inn} silver a head; resting restores stamina and rolls for hit points and mana (p14). Treated injuries heal after their time.</p>
    <div class="row"><button class="primary" id="tNight">Rest the night (${K.TOWN.inn * A.length}s)</button><button id="tWeek">Rest a week (${7 * K.TOWN.inn * A.length}s)</button><button id="tRecruit" ${A.length >= 6 ? 'disabled' : ''}>Recruit a hero</button></div></section>
   <section class="panel"><h2>The company</h2><div class="party">${c.heroes.map(h => heroCard(c, h)).join('')}</div></section>
   <section class="panel"><h2>Expeditions</h2><p class="small muted">Delve room by room. Wounds, spent stamina and mana come with you from fight to fight; rest, tend wounds and search as you go — but time spent draws wandering foes. Rooms you clear stay cleared if you come back.</p>
    <div class="grid">${DUNGEONS.map(d => { const x = (c.expeditions || {})[d.id]; const fights = Object.values(d.rooms).filter(r => r.fight).length; return `<div class="card"><div class="t">${esc(d.name)}</div><div class="s"><b>${esc(d.difficulty)}</b> · ${Object.keys(d.rooms).length} areas · ${esc(d.src)}</div><div class="s">${esc(d.text)}</div><div class="s">${x ? (x.complete ? '<b class="ally">Conquered.</b> ' : '') + `${x.cleared.length} of ${fights} fights won` : 'Unexplored'}</div><button class="x" data-dun="${d.id}" style="margin-top:6px" ${A.some(h => h.state.hp > 0) ? '' : 'disabled'}>${x && !x.complete ? 'Return to the expedition' : x ? 'Delve again' : 'Set out'}</button></div>`; }).join('')}</div></section>
   <section class="panel"><h2>Skirmishes</h2><p class="small muted">Or take on a single encounter with the company as it stands. Wounds and spent resources come home with you.</p>
    <label class="small muted">Heroes played by <select id="tCtl"><option value="human" ${S.heroCtl === 'human' ? 'selected' : ''}>You</option><option value="ai" ${S.heroCtl === 'ai' ? 'selected' : ''}>The computer</option></select></label>
    ${groups.map(([g, n]) => `<h3 style="margin-top:10px">${n}</h3><div class="grid">${SCENARIOS.filter(s => s.group === g && !s.maxParty).map(s => `<div class="card pick" data-go="${s.id}" tabindex="0" role="button"><div class="t">${esc(s.name)}</div><div class="s">${esc(s.text)}</div><div class="s"><b>${K.encounterXP(s, true)} XP</b> each for a victory</div></div>`).join('')}</div>`).join('')}</section>
  </div><aside><div class="panel"><h3>The chronicle</h3><div class="log" style="height:520px">${[...c.log].reverse().map(e => `<div><b>Day ${e.day}.</b> ${esc(e.text)}</div>`).join('')}</div></div></aside></div>`;
  bindTown(c);
}
function spend(c, n, what) { if (c.silver < n) { toast(`Not enough silver for ${what}.`); return false; } c.silver -= n; return true; }
function done(c) { saveCampaign(c); renderTown(c); }
function hero(c, id) { return c.heroes.find(h => h.id === id); }
function nights(c, n) {
  const A = alive(c); const cost = K.TOWN.inn * A.length * n; if (!spend(c, cost, 'the inn')) return;
  const msgs = [];
  for (let i = 0; i < n; i++) {
    c.day++;
    for (const h of A) {
      const r = K.overnight(h);
      if (r.died) { K.logEvent(c, `${K.heroLabel(h)} bleeds to death in the night.`); continue; }
      const healed = K.healInjuries(c, h); if (healed.length) K.logEvent(c, `${K.heroLabel(h)}: ${healed.join(', ')} healed.`);
      if (c.day % 7 === 0 && h.state.st.baleful) { h.state.st.baleful--; if (!h.state.st.baleful) delete h.state.st.baleful; }
      if (n === 1) { const g = [r.hp ? `+${r.hp} hp` : '', r.mana ? `+${r.mana} mana` : '', r.bled ? `bled ${r.bled}` : ''].filter(Boolean).join(', '); if (g) msgs.push(`${K.heroLabel(h)} ${g}`); }
    }
  }
  K.logEvent(c, n === 1 ? `A night at the inn — stamina restored${msgs.length ? '. ' + msgs.join('; ') : ''}.` : `${n} nights at the inn (${cost} silver).`);
  done(c);
}
function bindTown(c) {
  $('#tBack').onclick = () => renderCampaigns();
  $('#tExport').onclick = () => exportCampaign(c);
  $('#tNight').onclick = () => nights(c, 1);
  $('#tWeek').onclick = () => nights(c, 7);
  $('#tCtl').onchange = e => { S.heroCtl = e.target.value; store.set('heroCtl', S.heroCtl); };
  $('#tRecruit').onclick = () => recruit(c);
  const healer = { int: P.int, medicine: P.medicine, tools: true };
  document.querySelectorAll('[data-bandage]').forEach(el => el.onclick = () => { const h = hero(c, el.dataset.bandage); if (!spend(c, P.bandage, 'the physician')) return; const r = K.bandage(healer, h); K.logEvent(c, `The physician bandages ${K.heroLabel(h)}: ${r.tot} vs ${r.target}, +${r.gain} hp.`); done(c); });
  document.querySelectorAll('[data-staunch]').forEach(el => el.onclick = () => { const h = hero(c, el.dataset.staunch); if (!spend(c, P.staunch, 'the physician')) return; const r = K.staunch(healer, h); K.logEvent(c, `The physician tries to stop ${K.heroLabel(h)}’s bleeding: ${r.tot} vs ${r.target} — ${r.ok ? 'stopped' : 'still bleeding'}.`); done(c); });
  document.querySelectorAll('[data-treat]').forEach(el => el.onclick = () => { const [id, k] = el.dataset.treat.split(':'); const h = hero(c, id); const fee = K.TREATABLE[k][0] >= 16 ? P.treatSerious : P.treat; if (!spend(c, fee, 'the physician')) return; const r = K.treat(c, healer, h, k); K.logEvent(c, `The physician treats ${K.heroLabel(h)}’s ${K.COND_NAMES[k].toLowerCase()}: ${r.tot} vs ${r.target} — ${r.ok ? `it will heal by day ${r.healsOn}` : 'no luck; try again tomorrow'}.`); done(c); });
  document.querySelectorAll('[data-repair]').forEach(el => el.onclick = () => { const h = hero(c, el.dataset.repair); const n = h.state.st.armourDamaged; if (!spend(c, K.TOWN.smithRepair * n, 'the smith')) return; delete h.state.st.armourDamaged; K.logEvent(c, `The smith mends ${K.heroLabel(h)}’s armour.`); done(c); });
  document.querySelectorAll('[data-shield]').forEach(el => el.onclick = () => { const h = hero(c, el.dataset.shield); if (!spend(c, K.TOWN.shield[h._def.sh] || 10, 'a shield')) return; h.state.shieldSplinters = 0; K.logEvent(c, `${K.heroLabel(h)} buys a new shield.`); done(c); });
  document.querySelectorAll('[data-pot]').forEach(el => el.onclick = () => { const [id, k] = el.dataset.pot.split(':'); const h = hero(c, id); const g = K.drinkPotion(h, k); K.logEvent(c, `${K.heroLabel(h)} drinks a ${k === 'heal' ? 'healing' : 'stamina'} potion (+${g}).`); done(c); });
  document.querySelectorAll('[data-train]').forEach(el => el.onclick = () => {
    const h = hero(c, el.dataset.train); const before = h._def;
    openBuilder(null, { build: h.build, training: { locked: JSON.parse(JSON.stringify(h.build)), onCancel: () => renderTown(c), onSave: b => {
      h.build = b; h._def = toDef(b); const after = h._def;
      h.state.hp += Math.max(0, after.hp - before.hp); h.state.stm += Math.max(0, after.stm - before.stm); h.state.mana += Math.max(0, (after.mana || 0) - (before.mana || 0));
      K.logEvent(c, `${K.heroLabel(h)} trains (${costs(b).total} of ${b.budget} XP now spent).`); done(c);
    } } });
  });
  document.querySelectorAll('[data-buy]').forEach(el => el.onclick = () => market(c, hero(c, el.dataset.buy)));
  document.querySelectorAll('[data-dun]').forEach(el => el.onclick = () => enterDungeon(c, el.dataset.dun));
  document.querySelectorAll('[data-go]').forEach(el => el.onclick = el.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; setOut(c, SCENARIOS.find(s => s.id === el.dataset.go)); });
}
function market(c, h) {
  const d = h._def; const s = h.state;
  const ranged = (d.w || []).map(w => Array.isArray(w) ? w[0] : w).filter(k => ['shortbow', 'longbow', 'crossbow', 'sling'].includes(k));
  const items = [['heal', 'Hesfanor — heals 6 hp', K.TOWN.potion], ['stamina', 'Ospesmorine — restores 4 stamina', K.TOWN.potion], ['javelin', 'Javelin', K.TOWN.javelin], ...ranged.map(k => ['ammo:' + k, '20 arrows or bolts', K.TOWN.arrows])];
  showModal(`<h2>Market — ${esc(d.name)}</h2><p class="small muted">The company has ${c.silver} silver. Weapons and armour changes are coming with the full kit screen; for now, consumables.</p>
   ${items.map(([k, n, p]) => `<div class="brow"><span>${esc(n)} <span class="muted small">${p}s</span></span><button class="x" data-item="${k}">Buy</button></div>`).join('')}`, close => {
    document.querySelectorAll('[data-item]').forEach(el => el.onclick = () => {
      const k = el.dataset.item; const it = items.find(i => i[0] === k); if (!spend(c, it[2], it[1])) return;
      if (k === 'heal' || k === 'stamina') s.potions[k] = (s.potions[k] || 0) + 1;
      else if (k === 'javelin') s.ammo.javelin = (s.ammo.javelin ?? 0) + 1;
      else { const w = k.split(':')[1]; s.ammo[w] = (s.ammo[w] ?? 0) + 20; }
      K.logEvent(c, `${K.heroLabel(h)} buys ${it[1].split(' —')[0].toLowerCase()}.`); saveCampaign(c); close(); market(c, h); renderTown(c);
    });
  });
}
function recruit(c) {
  const pool = [...customChars().map(b => ({ key: 'c:' + b.id, name: b.name })), ...ROSTER.filter(r => r.pc && r.set !== 'custom').map(r => ({ key: 'r:' + r.id, name: r.name }))];
  showModal(`<h2>Recruit a hero</h2><p class="small muted">New recruits join with their starting XP and silver.</p>${pool.map(p => `<div class="brow"><span>${esc(p.name)}</span><button class="x" data-rec="${p.key}">Recruit</button></div>`).join('')}`, close => {
    document.querySelectorAll('[data-rec]').forEach(el => el.onclick = () => {
      const [t, id] = el.dataset.rec.split(':'); const build = t === 'c' ? JSON.parse(JSON.stringify(customChars().find(b => b.id === id))) : fromDef(ROSTER.find(r => r.id === id));
      build.id = 'h' + Math.random().toString(36).slice(2, 9); const def = toDef(build); const h = K.newHero(build, def); h._def = def; c.heroes.push(h);
      c.silver += Math.max(0, 100 - silver(build)); K.logEvent(c, `${def.name} joins the company.`); close(); done(c);
    });
  });
}

// ---------- fighting with the company ----------
// cfg: { name, map, foes:[{id, arrive, tac, pos}], morale, trapped, onDone(result, battle) }
export function companyBattle(c, cfg) {
  const fit = alive(c).filter(h => h.state.hp > 0);
  if (!fit.length) { toast('Nobody is fit to fight — rest and heal first.'); return false; }
  const units = []; const pairs = [];
  for (const h of fit) {
    const u = K.applyToUnit(h, new Unit(h._def, 'A')); units.push(u); pairs.push([h, u]);
    if (h.companion && h.companion.alive) { const cd = ROSTER.find(r => r.id === h.companion.id); const cu = new Unit(cd, 'A', { morale: 'none', name: `${cd.name} (companion)` }); if (h.companion.hp != null) cu.hp = Math.min(h.companion.hp, cu.hpMax); units.push(cu); h._compUnit = cu; }
  }
  const count = {}, seen = {};
  cfg.foes.forEach(f => count[f.id] = (count[f.id] || 0) + 1);
  cfg.foes.forEach(f => { const d = ROSTER.find(r => r.id === f.id); seen[f.id] = (seen[f.id] || 0) + 1; const u = new Unit(d, 'B', { arrive: f.arrive, morale: cfg.morale, name: count[f.id] > 1 ? `${d.name} ${seen[f.id]}` : d.name, tac: f.tac }); if (f.pos) u.placePref = f.pos; units.push(u); });
  units.forEach(u => { if (u.side === 'A') u.morale = 'none'; });
  saveCampaign(c);
  startBattle({ sc: { id: 'campaign', name: cfg.name, map: cfg.map, trapped: cfg.trapped }, surprise: cfg.surprise || null, units, onEnd: b => cfg.onDone(settle(c, b, pairs), b) });
  return true;
}
// write the battle's results back into the company
function settle(c, b, pairs) {
  const won = !!(b.over && b.over.winner === 'A' && !b.retreated);
  const lines = [];
  for (const [h, u] of pairs) {
    const r = K.captureFromUnit(h, u, { won });
    if (r.dead) lines.push(`${K.heroLabel(h)} is slain.`);
    if (h._compUnit) { h.companion.hp = Math.max(0, h._compUnit.hp); if (h._compUnit.out === 'dead') { h.companion.alive = false; lines.push(`${K.heroLabel(h)}’s ${h._compUnit.def.name.toLowerCase()} is killed.`); } delete h._compUnit; }
  }
  const foes = b.units.filter(u => u.side === 'B' && u.placed);
  const beaten = foes.filter(u => u.out || u.morState === 'fleeing').length;
  const fled = foes.filter(u => !u.out && u.morState === 'fleeing').map(u => u.def.id);
  const standing = foes.filter(u => !u.out && u.morState !== 'fleeing').map(u => u.def.id);
  const awaiting = b.units.filter(u => u.side === 'B' && !u.placed).map(u => u.def.id);
  return { won, retreated: !!b.retreated, beaten, fled, standing: standing.concat(awaiting), rounds: b.round, lines };
}
export function awardXP(c, xp) { for (const h of alive(c)) { h.build.budget += xp; h.xpAwarded += xp; } }
function setOut(c, sc) {
  const fit = alive(c).filter(h => h.state.hp > 0).length;
  K.logEvent(c, `The company sets out: ${sc.name}.`);
  companyBattle(c, { name: sc.name, map: sc.map, foes: sc.enemies(fit), morale: sc.morale, trapped: sc.trapped, onDone: res => {
    const xp = res.retreated ? 0 : K.encounterXP(sc, res.won);
    const silverWon = res.won ? K.encounterSilver(res.beaten) : 0;
    if (xp) awardXP(c, xp); c.silver += silverWon; c.fights++;
    K.logEvent(c, `${sc.name}: ${res.retreated ? 'the company retreats' : res.won ? 'victory' : 'defeat — the survivors drag themselves home'}.${xp ? ` ${xp} XP each.` : ''}${silverWon ? ` ${silverWon} silver taken from the fallen.` : ''} ${res.lines.join(' ')}`.trim());
    endOfFight(c); renderTown(c);
  } });
}
export function endOfFight(c) { saveCampaign(c); hydrate(c); if (!alive(c).length) { K.logEvent(c, 'The company is no more.'); saveCampaign(c); } }
export { saveCampaign, hydrate, alive };
