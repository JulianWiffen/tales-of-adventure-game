import { WEAPONS, WEAPON_GROUPS, SHIELDS, EFFECTS, BENEFITS, DRAWBACKS, SPELLS, TACTICS, ROSTER_TAC } from './data.js';

// ===== Obscure Tales battle simulator — RULES ENGINE =====
// Pure logic: no DOM. Controllers answer decision requests (human UI or AI).
// All randomness flows through RNG.f, so a battle can be replayed exactly from its seed.
export const RNG = { f: Math.random, seed: null };
export function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function seedRNG(seed) { RNG.seed = seed >>> 0; RNG.f = mulberry32(RNG.seed); return RNG.seed; }
export const newSeed = () => (Math.random() * 4294967296) >>> 0;
export const d6 = () => 1 + Math.floor(RNG.f() * 6);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pick = a => a[Math.floor(RNG.f() * a.length)];
export const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RNG.f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 3d6 with net advantage (+) / disadvantage (−) dice: keep best/worst three.
export function roll3(net = 0) {
  const n = 3 + Math.abs(net);
  const all = Array.from({ length: n }, d6);
  const sorted = [...all].sort((a, b) => net >= 0 ? b - a : a - b);
  const kept = sorted.slice(0, 3);
  return { all, kept, sum: kept.reduce((s, x) => s + x, 0), net };
}
export function rekeep(r) { const s = [...r.all].sort((a, b) => r.net >= 0 ? b - a : a - b); r.kept = s.slice(0, 3); r.sum = r.kept.reduce((x, y) => x + y, 0); return r; }
// re-roll one kept die (the highest or the lowest), returning [old, new]
export function rerollDie(r, which) { const v = which === 'high' ? Math.max(...r.kept) : Math.min(...r.kept); const i = r.all.indexOf(v); const n = d6(); r.all[i] = n; rekeep(r); return [v, n]; }
export function addDisDie(r) { r.all.push(d6()); r.net -= 1; rekeep(r); }
// Opposed / simple roll outcome (p6 table)
export function outcome(total, target, kept) {
  const d1 = kept.filter(x => x === 1).length >= 2, d6s = kept.filter(x => x === 6).length >= 2;
  if (total < target) {
    if (d1 || target - total >= 6) return 'fumble';
    if (d6s) return 'balance';
    return 'fail';
  }
  if (total === target) return 'balance';
  if (d1 && total - target < 6) return 'balance';
  if (d6s || total - target >= 6) return 'crit';
  return 'success';
}
export const OUT_NAME = { fumble: 'Unfortunate failure', fail: 'Fail', balance: 'In the balance', success: 'Success', crit: 'Critical success' };
export const isHit = o => o === 'success' || o === 'crit';
export const diceStr = r => { const k = [...r.kept]; const drop = [...r.all]; k.forEach(x => drop.splice(drop.indexOf(x), 1)); return `[${r.kept.join(',')}${drop.length ? ' ~' + drop.join(',') : ''}]`; };

// ---------- Units ----------
export let UID = 1;
export class Unit {
  constructor(def, side, extra = {}) {
    this.uid = UID++;
    this.def = def; this.side = side; this.pc = !!def.pc;
    this.name = extra.name || def.name; this.glyph = def.glyph;
    [this.bm, this.ba, this.bi, this.bp] = def.a;
    this.sk = Object.assign({}, def.sk); this.ab = Object.assign({}, def.ab || {}); this.t = Object.assign({}, def.t || {});
    this.armBase = def.arm || 0; this.helm = def.helm || 0;
    this.shield = def.sh ? Object.assign({ splinters: 0 }, SHIELDS[def.sh]) : null;
    this.hpMax = def.hp; this.stmMax = def.stm; this.manaMax = def.mana || 0;
    this.quick = !!extra.quick;
    if (this.quick) { this.hpMax += Math.floor(this.stmMax / 2); }
    this.hp = this.hpMax; this.stm = this.quick ? 0 : this.stmMax; this.mana = this.manaMax;
    if (this.ab.construct) this.stm = 0;
    this.spells = (def.spells || []).filter(s => SPELLS[s]);
    this.potions = Object.assign({}, def.potions || {});
    this.morale = extra.morale || def.morale || (def.pc ? 'none' : 'average');
    this.ai = extra.ai || def.ai || 'balanced';
    const rt = (typeof ROSTER_TAC !== 'undefined' && ROSTER_TAC[def.id]) || {};
    const preset = extra.tac || rt.tac || 'hero';
    this.tac = Object.assign({}, TACTICS[preset], extra.tac ? {} : rt, { preset, opener: rt.opener, doom: rt.doom, bookTxt: extra.tac ? null : rt.txt });
    if (extra.tac) this.tac.txt = TACTICS[preset].txt;
    this.weapons = (def.w || []).map(w => {
      const [key, ov] = Array.isArray(w) ? w : [w, {}];
      const o = Object.assign({ key }, WEAPONS[key], ov); if (ov.skill) o.skillSet = true;
      if (o.thrownOnly) o.range = ov.range || o.thrownOnly;
      if (o.ranged) o.range = o.ranged;
      if (o.ammo === undefined && (o.range)) o.ammo = 99;
      return o;
    });
    // grip for hand-and-a-half weapons
    const hasOff = this.weapons.some(w => w.offhand);
    this.weapons.forEach(w => {
      if (w.hh) {
        const auto = !w.grip && !this.shield && !hasOff && (this.sk.h2 || 0) > (this.sk.h1 || 0);
        if (w.grip === '2h' || auto) { w.grip = '2h'; w.mm = 2; w.base += 1; if (!w.skillSet) w.skill = 'h2'; }
      }
      if (w.claws) w.pair = true;
    });
    const firstMelee = this.weapons.findIndex(w => !w.offhand && !w.thrownOnly && !w.ranged);
    const firstAny = this.weapons.findIndex(w => !w.offhand);
    this.ready = (extra.readyRanged || ['archer','skirmisher'].includes(extra.ai || def.ai) || ['javelins','rocks'].includes(((typeof ROSTER_TAC !== 'undefined' && ROSTER_TAC[def.id]) || {}).opener)) && this.weapons.some(w => w.range && !w.offhand) ? this.weapons.findIndex(w => (w.ranged || w.thrownOnly)) : (firstMelee >= 0 ? firstMelee : firstAny);
    if (this.ready < 0) this.ready = -1;
    this.offhand = this.weapons.findIndex(w => w.offhand);
    this.loaded = true;
    this.pos = { x: 0, y: 0 };
    this.st = {}; // conditions: key -> value / object
    this.out = null; // 'ko' | 'unconscious' | 'dead' | 'fled'
    this.morState = 'ok';
    this.fx = []; // timed spell effects
    this.benHist = []; this.drawHist = [];
    this.healsToday = 0; this.intimidatedBy = {}; this.inspireCount = 0;
    this.focus = null; this.arrive = extra.arrive || 0;
    this.stats = { dealt: 0, taken: 0, hits: 0, attacks: 0, kills: 0 };
    this.overrideDef = def.def || null;
    this.initBonus = def.init || 0;
    if (def.size) this.size = def.size;
  }
  // ----- effective stats -----
  get might() { return this.bm + (this.st.berserk ? this.ab.berserk : 0) - (this.st.torn || 0) - this.fxVal('weakness') + (this.st.mightPotion ? 1 : 0); }
  get agi() { return this.ba - (this.st.sprain || 0) - this.fxVal('tremours'); }
  get int() { return this.bi; }
  get pres() { return this.bp; }
  trait(n) { const opp = { cautious: 'bold', sceptical: 'mystic', relaxed: 'energetic', forgiving: 'vengeful', methodical: 'spontaneous', deceitful: 'honest' }; if (opp[n]) return -(this.t[opp[n]] || 0); return this.t[n] || 0; }
  skill(k) { return this.sk[k] || 0; }
  fxVal(k) { const f = this.fx.find(f => f.kind === k); return f ? f.val || 0 : 0; }
  hasFx(k) { return this.fx.some(f => f.kind === k); }
  get active() { return !this.out; }
  get canAct() { return !this.out && !this.st.asleep && !this.st.paralysed; }
  get weapon() { return this.ready >= 0 ? this.weapons[this.ready] : null; }
  get armour() { return Math.max(0, Math.max(this.armBase, this.ab.hide || 0) - 2 * (this.st.armourDamaged || 0)); }
  get metalArmour() { return this.armBase >= 3; }
  meleeWeaponReady() { const w = this.weapon; return w && !w.thrownOnly && !w.ranged && !this.st.disarmed ? w : null; }
  parrySkill() { const w = this.meleeWeaponReady(); if (!w) return null; const s = w.natural ? this.skill('brawl') : this.skill(w.skill); return s + (w.parryBonus || 0); }
  shieldUsable() { return this.shield && this.shield.splinters < 1 && !this.st.shieldTangled; }
  shieldVal(b) { let s = this.skill('shield'); if (this.ab.shieldWall && b && b.adjacentAllies(this).some(a => a.shieldUsable())) s += this.ab.shieldWall; return s + this.shield.mod; }
  meleeDef(b) {
    if (this.st.paralysed || this.st.asleep) return 0;
    let base;
    if (this.overrideDef && this.overrideDef.melee) base = this.overrideDef.melee - this.ba + this.agi;
    else { const opts = [this.skill('dodge')]; const ps = this.parrySkill(); if (ps !== null) opts.push(ps); if (this.shieldUsable()) opts.push(this.shieldVal(b)); base = 10 + this.agi + Math.max(...opts); }
    return base - (this.st.kitTangled ? 1 : 0) + this.fxVal('flicker');
  }
  missileDef(b) {
    if (this.st.paralysed || this.st.asleep) return 0;
    let v = 10 + this.agi + this.skill('dodge');
    if (this.ab.readyForMissiles && this.shieldUsable()) v = Math.max(v, 10 + this.agi + this.shieldVal(b));
    return v - (this.st.kitTangled ? 1 : 0) + this.fxVal('flicker');
  }
  magicDef() { return 10 + this.pres + this.trait('sceptical') + this.skill('shielding'); }
  soakParts(armourApplies, magical) {
    const P = [['might', this.bm]];
    if (this.st.berserk) P.push(['berserk', this.ab.berserk]);
    if (this.st.torn) P.push(['torn muscles', -this.st.torn]);
    if (this.fxVal('weakness')) P.push(['weakness', -this.fxVal('weakness')]);
    if (this.ab.tough) P.push(['tough', this.ab.tough]);
    if (armourApplies) {
      const base = Math.max(this.armBase, this.ab.hide || 0);
      if (base) P.push([this.ab.hide > this.armBase ? 'hide' : 'armour', base]);
      if (this.st.armourDamaged && base) P.push(['armour damaged', -Math.min(base, 2 * this.st.armourDamaged)]);
      if (this.helm) P.push(['helm', this.helm]);
    } else if (this.armBase || this.ab.hide) P.push(['armour ignored', 0]);
    if (magical && this.skill('shielding')) P.push(['arcane shielding', this.skill('shielding')]);
    return P;
  }
  soakMod(armourApplies, magical) {
    let s = this.might + (this.ab.tough || 0);
    if (armourApplies) s += this.armour + this.helm;
    if (magical) s += this.skill('shielding');
    return s;
  }
  moveDist() {
    let m = 5 + this.skill('athletics');
    if (this.def.move) m = this.def.move;
    if (this.hasFx('fleet')) m *= 2;
    if (this.st.legBroken || this.st.legSevered) m = Math.floor(m / 3);
    else if (this.st.legWound) m = Math.floor(m * 2 / 3);
    if (this.st.heavyEntangled) m = Math.floor(m / 4); else if (this.st.entangled) m = Math.floor(m / 2);
    return Math.max(1, m);
  }
  fear() { return this.st.frightened ? 3 : this.st.afraid ? 2 : this.st.onEdge ? 1 : 0; }
  // flat modifier to all active skill rolls
  skillFlat() { return -this.fear() - (this.st.kitTangled ? 1 : 0) + (this.st.inspired ? this.st.inspired.val : 0); }
  // disadvantage dice from injuries on physical actions
  injuryDice(kind) { // kind: 'attack'|'cast'|'move'
    let d = 0;
    if (kind !== 'move') { if (this.st.armBroken || this.st.armSevered) d += 2; else if (this.st.armWound || this.st.illusoryArm) d += 1; }
    if (kind === 'move') { if (this.st.legBroken || this.st.legSevered) d += 2; else if (this.st.legWound) d += 1; }
    if (this.st.heavyEntangled) d += 2; else if (this.st.entangled) d += 1;
    return d;
  }
  canCast() { return this.canAct && !this.st.berserk && !this.st.throatSerious && this.spells.length > 0; }
  artRank(art) { if (art === 'shielding') return this.skill('shielding'); return this.skill(art); }
  channelRate(art) { return this.artRank(art) + (this.ab.focus || 0); }
  reserve() { const k = this.tac.keep; if (k >= 99) return Infinity; return k || 0; }
  offenceStm(n) { // may this unit spend n stamina on offence?
    if (this.morState === 'halfHearted' || this.quick || this.ab.construct) return false; return this.stm - n >= Math.min(this.reserve(), 99); }
}

// ---------- Battle ----------
export const BLOCK = { T: 1, R: 1, H: 1 };
export class Battle {
  constructor({ map, units, ctrl, opts = {}, logger }) {
    this.map = map.map(r => r.split(''));
    this.H = this.map.length; this.W = this.map[0].length;
    this.units = units; this.ctrl = ctrl; this.opts = opts;
    this.round = 0; this.order = []; this.turnUnit = null; this.over = null;
    this.logger = logger || (() => { });
    this.dropped = [];
    this.sides = { A: units.filter(u => u.side === 'A').length, B: units.filter(u => u.side === 'B').length };
    this.uiHook = opts.uiHook || null;
  }
  log(msg, cls = '', detail = null) {
    if (!detail && this._fxT && (cls === 'warn' || cls === 'dmg' || cls === 'out')) detail = { uid: this._fxT.uid, side: this._fxT.side, tag: 'Spell', h: msg.trim(), bad: true };
    if (!detail && cls === 'out') { const u = this.units.find(x => msg.trim().startsWith(x.name + ' ')); if (u) detail = { uid: u.uid, side: u.side, tag: 'Down', h: msg.trim(), float: u.out === 'dead' ? 'Slain' : 'Down', bad: true }; }
    if (!detail && cls === 'flee') detail = { tag: 'Morale', h: msg.trim() };
    this.logger({ msg, cls, detail, round: this.round });
  }
  async beat() { if (this.uiHook) await this.uiHook('beat'); }
  terr(x, y) { return (this.map[y] && this.map[y][x]) || 'R'; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  unitAt(x, y) { return this.units.find(u => !u.out && u.placed && u.pos.x === x && u.pos.y === y); }
  dist(a, b) { const p = a.pos || a, q = b.pos || b; return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)); }
  enemies(u) { return this.units.filter(e => e.side !== u.side && !e.out && e.placed); }
  allies(u) { return this.units.filter(e => e.side === u.side && e !== u && !e.out && e.placed); }
  adjacentEnemies(u) { return this.enemies(u).filter(e => this.dist(u, e) <= 1); }
  adjacentAllies(u) { return this.allies(u).filter(e => this.dist(u, e) <= 1); }
  inWater(u) { const t = this.terr(u.pos.x, u.pos.y); return t === '~' || t === 'P'; }
  ctl(u) { return this.ctrl[u.side]; }
  async ask(u, req) { req.unit = u; return this.ctl(u).decide(this, u, req); }

  // ----- placement -----
  place(u, prefer) {
    const yr = u.side === 'A' ? [this.H - 1, this.H - 2, this.H - 3, this.H - 4, this.H - 5] : [0, 1, 2, 3, 4];
    const spots = [];
    for (const y of yr) for (let x = 0; x < this.W; x++) {
      const t = this.terr(x, y); if (BLOCK[t] || t === 'P' || t === 'W') continue;
      if (this.unitAt(x, y)) continue;
      if (prefer === 'water' && t !== '~') continue;
      if (prefer !== 'water' && u.side === 'B' && t === '~' && !u.ab.aquatic) continue;
      spots.push({ x, y, s: Math.abs(x - this.W / 2) + (yr.indexOf(y)) * 3 });
    }
    if (prefer === 'water') { for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.terr(x, y) === '~' && !this.unitAt(x, y)) spots.push({ x, y, s: Math.abs(y - 6) * 2 + Math.abs(x - this.W / 2) }); }
    spots.sort((a, b) => a.s - b.s + (RNG.f() - .5) * 4);
    const s = spots[0] || { x: 0, y: u.side === 'A' ? this.H - 1 : 0 };
    u.pos = { x: s.x, y: s.y }; u.placed = true;
  }
  rollInit(u) {
    const r = roll3(u.hasFx('rash') ? 1 : 0);
    u.init = r.sum + u.agi + u.trait('bold') + (u.ab.quick || 0) + u.initBonus + RNG.f() * .1;
    return r;
  }
  sortOrder() { this.order.sort((a, b) => b.init - a.init); }

  async run() {
    this.seed = seedRNG(this.opts.seed != null ? this.opts.seed : newSeed());
    this.log(`Battle seed ${this.seed} — enter it under “Replay a battle” to fight this exact battle again.`, 'sys');
    this.units.forEach(u => { if (!u.arrive) this.place(u, u.placePref); });
    this.units.filter(u => u.placed).forEach(u => this.rollInit(u));
    this.order = this.units.filter(u => u.placed); this.sortOrder();
    this.log('Initiative: ' + this.order.map(u => `${u.name} ${Math.floor(u.init)}`).join(', '), 'sys');
    if (this.opts.trapped) {
      const lead = this.units.find(u => u.side === 'A' && u.placed);
      if (lead) { lead.st.entangled = true; lead.st.trapped = true; this.log(`${lead.name} has stepped in a spiked man-trap — stuck fast (entangled, can’t move).`, 'warn'); await this.soakHit(lead, 22, { armour: true, legOnly: true, label: 'Man-trap' }); }
    }
    const maxR = this.opts.maxRounds || 30;
    while (!this.over && this.round < maxR) {
      this.round++;
      await this.startRound();
      for (const u of [...this.order]) {
        if (this.over) break;
        if (u.out || !u.placed) continue;
        if (this.opts.surprise && this.round === 1 && u.side === this.opts.surprise) { this.log(`${u.name} is caught by surprise and loses the round.`, 'sys'); continue; }
        await this.takeTurn(u);
        this.checkVictory();
      }
    }
    if (!this.over) { this.over = { winner: null, reason: 'Stalemate after ' + maxR + ' rounds' }; }
    this.log(this.over.winner ? `Battle over — ${this.over.winner === 'A' ? 'the heroes' : 'their foes'} win. ${this.over.reason || ''}` : this.over.reason, 'end');
    return this.over;
  }
  async startRound() {
    this.log(`— Round ${this.round} —`, 'round');
    const arrivals = this.units.filter(u => u.arrive && u.arrive === this.round && !u.placed);
    for (const u of arrivals) { this.place(u); this.rollInit(u); this.order.push(u); this.log(`${u.name} arrives on the field.`, 'sys'); }
    if (arrivals.length) this.sortOrder();
    for (const u of this.units) { u.st.nimbleUsed = 0; }
    if (this.uiHook) await this.uiHook('round');
  }
  checkVictory() {
    const alive = s => this.units.some(u => u.side === s && (!u.out) && (u.placed || u.arrive > this.round) && u.morState !== 'fleeing');
    const a = alive('A'), b = alive('B');
    if (!a && !b) this.over = { winner: null, reason: 'Both sides are down.' };
    else if (!a) this.over = { winner: 'B', reason: '' };
    else if (!b) this.over = { winner: 'A', reason: '' };
  }

  // ----- turn -----
  async takeTurn(u) {
    this.turnUnit = u;
    await this.startTurn(u);
    if (u.out) { this.turnUnit = null; return; }
    let acts = 2;
    if (u.st.concussed || u.hasFx('bewildered')) acts -= 1;
    if (u.stm <= 0 && !u.ab.construct && !u.quick) acts = Math.min(acts, 1);
    if (u.st.held) { acts += 1; u.st.held = false; }
    if (u.st.momentumBank) { acts += u.st.momentumBank; u.st.momentumBank = 0; }
    if (!u.canAct) acts = 0;
    if (u.st.stunned && acts > 0) { const lose = Math.min(u.st.stunned, acts); acts -= lose; u.st.stunned -= lose; this.log(`${u.name} is stunned and loses ${lose} action${lose > 1 ? 's' : ''}.`, 'warn'); }
    u.acts = acts; u.boughtExtra = false; u.offhandUsed = false; u.attackedThisTurn = false; u.didAction = false;
    if (acts <= 0 && u.canAct) this.log(`${u.name} can take no actions this turn.`, 'sys');
    let guard = 0;
    while ((u.acts > 0 || this.canExtra(u)) && !u.out && !this.over && guard++ < 20) {
      if (this.uiHook) await this.uiHook('turn', u);
      const a = await this.ask(u, { type: 'turn', acts: u.acts });
      if (!a || a.act === 'end') break;
      const ok = await this.doAction(u, a);
      if (ok === false) { if (guard > 8) break; continue; }
      this.checkVictory();
      // free actions do not reduce the count
    }
    this.endTurn(u);
    this.turnUnit = null;
    if (this.uiHook) await this.uiHook('endturn', u);
  }
  async startTurn(u) {
    // expire timed effects
    u.fx = u.fx.filter(f => { if (f.until && this.round >= f.until) { this.log(`${f.name} on ${u.name} fades.`, 'sys'); if (f.kind === 'acidWhip') { const i = u.weapons.findIndex(w => w.key === 'acidwhip'); if (i >= 0) { u.weapons.splice(i, 1); if (u.ready >= u.weapons.length || u.ready === i) u.ready = u.weapons.findIndex(w => !w.offhand && !w.ranged && !w.thrownOnly); } } return false; } return true; });
    ['onEdge', 'afraid', 'frightened', 'inspired', 'dazzled'].forEach(k => { if (u.st[k] && u.st[k].until && this.round >= u.st[k].until) { delete u.st[k]; } });
    if (u.st.chargedUntil && this.round >= u.st.chargedUntil) delete u.st.chargedUntil;
    if (u.st.doom) delete u.st.doom;
    u.st.shieldFreeUsed = false; // one free shield raise/parry per turn
    u.advNext = (u.advNext || []).filter(a => !a.untilTurn);
    u.defMan = (u.defMan || []).filter(a => !a.untilTurn);
    if (u.st.paralysed && u.st.paralysed.until && this.round >= u.st.paralysed.until) { delete u.st.paralysed; this.log(`${u.name} can move again.`, 'sys'); }
    if (u.st.berserk) { if (u.stm >= 1) { u.stm -= 1; } else { delete u.st.berserk; this.log(`${u.name}’s rage gutters out.`, 'sys'); } }
    if (u.st.bleeding && !u.ab.undead && !u.ab.construct) { this.log(`${u.name} bleeds (−1 hp).`, 'dmg'); await this.loseHp(u, 1, null); if (u.out) return; }
    if (u.st.poison) {
      const p = u.st.poison; const r = roll3(0); const tot = r.sum + u.might + u.skill('endurance');
      const o = outcome(tot, p.dc, r.kept);
      if (tot >= p.dc) { delete u.st.poison; this.log(`${u.name} shakes off the venom (${tot} vs ${p.dc}).`, 'good'); }
      else { this.log(`${u.name} suffers from venom (${tot} vs ${p.dc}): −1 hp.`, 'dmg'); if (p.paralyse && o === 'fumble') { u.st.paralysed = { until: this.round + 3 }; this.log(`${u.name} is paralysed by the poison!`, 'warn'); } await this.loseHp(u, 1, null); if (u.out) return; }
    }
    if (this.terr(u.pos.x, u.pos.y) === 'P' && !u.ab.aquatic) { this.log(`Eels swarm ${u.name} in the pool.`, 'warn'); await this.soakHit(u, 16, { armour: true, label: 'Eels' }); }
  }
  endTurn(u) {
    if (u.acts > 0 && u.st.holdRequested) { u.st.held = true; }
    u.st.holdRequested = false;
    u.st.prepParry = u.st.prepParry; // persists until used
  }
  spend(u, n) { u.acts -= n; u.didAction = true; if (u.st.hindered && n > 0) { /* consumed when rolling */ } }

  // ----- action catalogue (for UI and AI) -----
  canExtra(u) { return u.canAct && !u.boughtExtra && u.stm >= 2 && u.morState !== 'halfHearted' && !u.ab.construct && !u.quick && u.morState !== 'fleeing' && this.turnUnit === u; }
  available(u) {
    const L = []; const add = (act, label, o = {}) => L.push(Object.assign({ act, label }, o));
    if (!u.canAct) return [add('end', 'End turn')];
    if (u.acts <= 0) { if (this.canExtra(u)) add('extra', 'Spend 2 stamina for a third action', { free: true }); add('end', 'End turn', { free: true }); if (u.ab.berserk && !u.st.berserk && u.stm >= 1) add('berserk', 'Go berserk (free)', { free: true }); return L; }
    const fleeing = u.morState === 'fleeing';
    const enemies = this.enemies(u), adj = this.adjacentEnemies(u);
    const w = u.weapon;
    if (u.st.prone) add('stand', 'Stand up');
    else if (!u.st.earthbound && !u.st.trapped && !u.st.heavyEntangledFixed) add('move', `Move (${u.moveDist()}m)`, { target: 'cell' });
    if (!u.st.prone && !u.st.earthbound && !u.st.trapped && !fleeing && !u.st.frightened) add('charge', 'Charge', { target: 'enemy' });
    if (!fleeing && !u.st.frightened) {
      if (w && !u.st.disarmed && (w.range ? (w.ammo > 0 && (!w.reload || u.loaded) && !(w.bow && u.st.prone)) : true)) add('attack', `Attack: ${w.name}`, { target: 'enemy' });
      if (u.offhand >= 0 && u.attackedThisTurn && !u.offhandUsed && !u.st.disarmed && adj.length) add('offhand', `Off-hand attack: ${u.weapons[u.offhand].name} (free)`, { target: 'enemy', free: true });
      if (w && w.pair && u.attackedThisTurn && !u.offhandUsed && adj.length) add('offhand', `Extra ${w.name} attack (free)`, { target: 'enemy', free: true });
      if (adj.length) { add('manOff', 'Manoeuvre for offence', { target: 'enemy' }); }
      if (w && w.range) add('aim', 'Aim');
    }
    if (adj.length || enemies.length) add('manDef', 'Manoeuvre for defence', { target: 'enemyOrAny' });
    if (w && w.reload && !u.loaded) add('reload', 'Reload crossbow');
    u.weapons.forEach((x, i) => { if (i !== u.ready && !x.offhand && (!x.range || x.ammo > 0)) add('ready', `Ready ${x.name}`, { idx: i }); });
    if (u.st.disarmed) add('recover', 'Recover dropped weapon');
    if (!u.st.prepParry && (u.parrySkill() !== null || u.shieldUsable())) add('prepParry', 'Prepare to parry');
    if (!u.st.prepDodge) add('prepDodge', 'Prepare to dodge');
    if (!u.st.prone) add('prone', 'Drop prone');
    if (u.canCast() && !fleeing) u.spells.forEach(s => { const sp = SPELLS[s]; if (sp.kind === 'react') return; if (u.mana >= sp.cost || (u.channel && u.channel.spell === s)) add('cast', (u.channel && u.channel.spell === s ? 'Continue channelling ' : 'Cast ') + sp.name, { spell: s }); });
    if (u.skill('dispelling') && u.mana > 0) { const tg = this.units.filter(x => !x.out && x.placed && x.fx.some(f => f.hostile && f.caster && f.caster.side !== u.side)); if (tg.length) add('dispel', 'Dispel a spell', { target: 'dispel' }); }
    if (u.skill('intimidate') || u.ab.fearfulPresence) add('intimidate', 'Intimidate', { target: 'enemy' });
    if (u.ab.inspirational && this.allies(u).length) add('inspire', 'Inspire allies');
    if (u.potions.heal > 0) add('potion', 'Drink healing potion', { kind: 'heal' });
    if (u.potions.stamina > 0) add('potion', 'Drink stamina potion', { kind: 'stamina' });
    if (u.ab.berserk && !u.st.berserk && u.stm >= 1) add('berserk', `Go berserk (+${u.ab.berserk} might, free)`, { free: true });
    if (u.ab.whirlingDoom && w && w.twoH && !w.range) add('doom', 'Whirling doom');
    if (u.st.earthbound) add('breakEarth', 'Break free of earthbind (2 stamina)');
    if (u.st.entangled || u.st.heavyEntangled) add('breakFree', u.st.trapped ? 'Free your leg from the trap' : 'Struggle free');
    if (u.st.kitTangled) add('untangle', 'Sort out tangled kit');
    if (this.terr(u.pos.x, u.pos.y) === 'P') add('climb', 'Climb out of the pool');
    this.adjacentAllies(u).filter(a => a.st.asleep).forEach(a => add('wake', `Shake ${a.name} awake`, { tid: a.uid }));

    if (u.acts > 0 && !u.st.held) add('hold', 'Hold an action for next turn');
    add('end', 'End turn', { free: true });
    return L;
  }

  // ----- movement -----
  stepCost(u, x, y) {
    const t = this.terr(x, y);
    if (BLOCK[t]) return Infinity;
    if ((t === '~' || t === 'M') && !u.ab.aquatic) return 2;
    return 1;
  }
  reach(u, budget) { // Dijkstra over 8-neighbours; returns Map key->{cost,prev}
    const key = (x, y) => x + ',' + y; const res = new Map(); res.set(key(u.pos.x, u.pos.y), { x: u.pos.x, y: u.pos.y, c: 0, prev: null });
    const q = [{ x: u.pos.x, y: u.pos.y, c: 0 }];
    while (q.length) {
      q.sort((a, b) => a.c - b.c); const n = q.shift();
      if (n.stop) continue;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue; const x = n.x + dx, y = n.y + dy; if (!this.inBounds(x, y)) continue;
        const c = n.c + this.stepCost(u, x, y); if (c > budget) continue;
        const occ = this.unitAt(x, y); if (occ && occ.side !== u.side && occ !== u) continue;
        const k = key(x, y); if (res.has(k) && res.get(k).c <= c) continue;
        const t = this.terr(x, y); const stop = (t === 'W' || t === 'w' || t === 'P') && !u.ab.webwalker && !(t === 'P' && u.ab.aquatic);
        res.set(k, { x, y, c, prev: key(n.x, n.y), stop }); q.push({ x, y, c, stop });
      }
    }
    for (const [k, v] of res) { if (this.unitAt(v.x, v.y) && !(v.x === u.pos.x && v.y === u.pos.y)) v.occupied = true; }
    return res;
  }
  path(res, x, y) { const out = []; let k = x + ',' + y; while (k) { const n = res.get(k); if (!n) break; out.unshift({ x: n.x, y: n.y }); k = n.prev; } return out; }
  async moveTo(u, x, y, { budget } = {}) {
    const res = this.reach(u, budget || u.moveDist()); const n = res.get(x + ',' + y);
    if (!n || n.occupied) return false;
    // fear: afraid units may not approach the source
    if (u.st.afraid && u.st.afraid.src && !u.st.afraid.src.out) { if (this.dist({ pos: { x, y } }, u.st.afraid.src) < this.dist(u, u.st.afraid.src)) { this.log(`${u.name} is too afraid to move closer to ${u.st.afraid.src.name}.`, 'warn'); return false; } }
    if (u.hasFx('slippery') || u.hasFx('icy')) { const f = u.fx.find(f => f.kind === 'slippery' || f.kind === 'icy'); const { r, tot } = this.athCheck(u, u.agi, f.dc + 1, 'balance check'); if (tot <= f.dc) { this.log(`${u.name} slips and falls (${tot} vs ${f.dc}).`, 'warn'); u.st.prone = true; await this.moraleHit(u); return true; } }
    const p = this.path(res, x, y);
    const from = { ...u.pos };
    for (const step of p.slice(1)) {
      u.pos = { x: step.x, y: step.y };
      const t = this.terr(step.x, step.y);
      if ((t === 'W' || t === 'w') && !u.ab.webwalker) { await this.webCheck(u, t); if (u.st.entangled || u.st.heavyEntangled) break; }
      if (t === 'P' && !u.ab.aquatic) { this.log(`${u.name} wades into the eel pool!`, 'warn'); break; }
    }
    if (this.uiHook) await this.uiHook('move', u, from);
    // fled off the field
    if (u.morState === 'fleeing' && (u.side === 'A' ? u.pos.y >= this.H - 1 : u.pos.y <= 0)) { u.out = 'fled'; this.log(`${u.name} flees the field.`, 'sys'); }
    return true;
  }
  async webCheck(u, t) {
    if (t === 'W') { const r = roll3(0); const tot = r.sum + u.agi + u.skill('dodge'); if (tot < 16) { u.st.heavyEntangled = { dc: 16 }; this.log(`${u.name} blunders into thick webbing (${tot} vs 16) — heavily entangled!`, 'warn'); await this.moraleHit(u); } else this.log(`${u.name} picks a way through the thick webs (${tot}).`, 'sys'); }
    else { const spot = roll3(0).sum + 5; const obs = 10 + u.int + u.trait('cautious') + u.skill('perception') - (u.helm ? 1 : 0); if (spot > obs) { u.st.entangled = { dc: 16 }; this.log(`${u.name} walks straight into unseen webbing — entangled!`, 'warn'); } else { const r = roll3(0); const tot = r.sum + u.agi + u.skill('dodge'); if (tot < 13) { u.st.entangled = { dc: 16 }; this.log(`${u.name} spots light webbing but is caught anyway (${tot} vs 13).`, 'warn'); } } }
  }

  // ----- actions -----
  async doAction(u, a) {
    const T = a.tid ? this.units.find(x => x.uid === a.tid) : null;
    const cost = a.free ? 0 : 1;
    switch (a.act) {
      case 'move': {
        if (u.st.prone || u.st.earthbound) return false;
        if (u.hasFx('slippery') || u.hasFx('icy')) { /* checked in moveTo */ }
        const ok = await this.moveTo(u, a.x, a.y); if (!ok) return false; this.spend(u, 1); this.log(`${u.name} moves.`, 'move'); return true;
      }
      case 'charge': {
        if (!T) return false;
        const res = this.reach(u, u.moveDist()); let best = null;
        for (const v of res.values()) { if (v.occupied) continue; if (this.dist(v, T) === 1 && (!best || v.c < best.c)) best = v; }
        if (!best) return false;
        if (!(best.x === u.pos.x && best.y === u.pos.y)) { const ok = await this.moveTo(u, best.x, best.y); if (!ok) return false; }
        if (this.dist(u, T) > 1) { this.spend(u, 1); return true; }
        u.advNext = u.advNext || []; u.advNext.push({ vs: T.uid, dice: 1, kind: 'melee' });
        u.st.chargedUntil = this.round + 1;
        this.spend(u, 1); this.log(`${u.name} charges ${T.name}! (advantage on the next attack; foes gain advantage against them until next round)`, 'act'); return true;
      }
      case 'attack': { if (!T) return false; const w = u.weapon; if (!w) return false; const r = await this.attack(u, T, w, { wild: a.wild, precise: a.precise }); if (r === false) return false; this.spend(u, 1); u.attackedThisTurn = true; return true; }
      case 'offhand': { if (!T || !u.weapon) return false; const w = u.offhand >= 0 && !u.weapon.pair ? u.weapons[u.offhand] : u.weapon; if (this.dist(u, T) > 1) return false; u.offhandUsed = true; await this.attack(u, T, w, { wild: a.wild, precise: a.precise, offhand: true }); return true; }
      case 'manOff': { if (!T || this.dist(u, T) > 1) return false; if (await this.slipCheck(u)) { this.spend(u, 1); return true; } const n = u.ab.stylish ? 2 : 1; u.advNext = (u.advNext || []).filter(x => x.vs !== T.uid); u.advNext.push({ vs: T.uid, dice: n, kind: 'melee', untilTurn: !!u.ab.maintain }); this.spend(u, 1); this.log(`${u.name} manoeuvres for a better angle on ${T.name} (+${n} advantage).`, 'act'); return true; }
      case 'manDef': { if (await this.slipCheck(u)) { this.spend(u, 1); return true; } const n = u.ab.stylish ? 2 : 1; u.defMan = u.defMan || []; u.defMan.push({ vs: T ? T.uid : null, dice: n }); this.spend(u, 1); this.log(`${u.name} manoeuvres defensively${T ? ' against ' + T.name : ''} (−${n} for the next attack).`, 'act'); return true; }
      case 'aim': { u.advNext = u.advNext || []; u.advNext.push({ vs: null, dice: 1, kind: 'ranged' }); this.spend(u, 1); this.log(`${u.name} takes aim.`, 'act'); return true; }
      case 'prepParry': u.st.prepParry = true; this.spend(u, 1); this.log(`${u.name} readies a parry.`, 'act'); return true;
      case 'prepDodge': u.st.prepDodge = true; this.spend(u, 1); this.log(`${u.name} is poised to dodge.`, 'act'); return true;
      case 'prone': u.st.prone = true; this.spend(u, 1); this.log(`${u.name} drops prone.`, 'act'); return true;
      case 'stand': {
        this.spend(u, 1);
        const icy = u.fx.find(f => f.kind === 'icy');
        if (icy) { const r = roll3(0); const tot = r.sum + u.agi + u.skill('athletics'); if (tot <= icy.dc) { this.log(`${u.name} tries to stand but slips on the ice again (${tot} vs ${icy.dc}).`, 'warn'); return true; } }
        u.st.prone = false; this.log(`${u.name} stands up.`, 'act'); return true;
      }
      case 'ready': { u.ready = a.idx; u.loaded = !u.weapons[a.idx].reload || u.loaded; this.spend(u, 1); this.log(`${u.name} readies ${u.weapons[a.idx].name}.`, 'act'); return true; }
      case 'reload': u.loaded = true; this.spend(u, 1); this.log(`${u.name} reloads.`, 'act'); return true;
      case 'recover': { const d = this.dropped.find(x => x.u === u); if (d && this.dist(u, d) > 1) { this.log(`${u.name} is too far from the dropped weapon.`, 'warn'); return false; } delete u.st.disarmed; this.dropped = this.dropped.filter(x => x.u !== u); this.spend(u, 1); this.log(`${u.name} snatches up their weapon.`, 'act'); return true; }
      case 'hold': u.st.holdRequested = true; this.spend(u, u.acts); this.log(`${u.name} holds an action.`, 'act'); u.st.held = true; return true;
      case 'extra': if (!this.canExtra(u)) return false; u.stm -= 2; u.boughtExtra = true; u.acts += 1; this.log(`${u.name} spends 2 stamina for a third action.`, 'act'); return true;
      case 'berserk': return this.goBerserk(u);
      case 'doom': u.st.doom = true; this.spend(u, 1); this.log(`${u.name} whirls their weapon in a wide circle of doom.`, 'act'); return true;
      case 'potion': {
        if (a.kind === 'heal') { u.potions.heal--; const h = Math.min(6, u.hpMax - u.hp); u.hp += h; u.healsToday++; this.log(`${u.name} drinks a Hesfanor potion (+${h} hp).`, 'good'); }
        else { u.potions.stamina--; const s = Math.min(4, u.stmMax - u.stm); u.stm += s; this.log(`${u.name} drinks Ospesmorine (+${s} stamina).`, 'good'); }
        this.spend(u, 1); return true;
      }
      case 'breakEarth': { if (u.stm < 2) return false; u.stm -= 2; this.spend(u, 1); const e = u.st.earthbound; const r = roll3(0); const tot = r.sum + u.might; if (tot >= e.dc) { delete u.st.earthbound; u.fx = u.fx.filter(f => f.kind !== 'earthbound'); this.log(`${u.name} tears their feet free (${tot} vs ${e.dc}).`, 'good'); } else this.log(`${u.name} strains against the earth (${tot} vs ${e.dc}).`, 'act'); return true; }
      case 'breakFree': {
        this.spend(u, 1);
        const heavy = !!u.st.heavyEntangled; const e = u.st.heavyEntangled || u.st.entangled; const dc = e.dc || 14;
        const r = roll3(-(heavy ? 2 : 1) + (u.st.trapped ? -1 : 0) + 0); let tot = r.sum + u.might + u.skill('athletics');
        { const need = u.st.trapped ? 12 : dc, cost = u.ab.longWinded ? 1 : 2, add = u.might + u.skill('athletics'); if (tot < need && tot + add >= need && add > 0 && u.stm >= cost && u.morState !== 'halfHearted' && !u.quick) { u.stm -= cost; tot += add; this.log(`  ${u.name} spends ${cost} stamina to heave harder (+${add}).`, 'act'); } }
        if (u.st.trapped) tot = r.sum + Math.max(u.might + u.skill('athletics'), u.agi + u.skill('skulduggery'));
        const o = outcome(tot, u.st.trapped ? 12 : dc, r.kept);
        if (tot >= (u.st.trapped ? 12 : dc)) {
          if (u.st.trapped) { delete u.st.trapped; delete u.st.entangled; this.log(`${u.name} prises the trap open (${tot}).`, 'good'); }
          else if (heavy) { delete u.st.heavyEntangled; if (o === 'crit') { this.log(`${u.name} rips completely free (${tot}).`, 'good'); } else { u.st.entangled = { dc }; this.log(`${u.name} partly frees themselves (${tot} vs ${dc}).`, 'good'); } }
          else { delete u.st.entangled; this.log(`${u.name} struggles free (${tot} vs ${dc}).`, 'good'); }
          u.fx = u.fx.filter(f => f.kind !== 'shadow' || u.st.heavyEntangled || u.st.entangled);
        } else { this.log(`${u.name} struggles but stays caught (${tot} vs ${u.st.trapped ? 12 : dc}).`, 'act'); if (u.st.trapped && o === 'fumble') { this.log('The trap snaps back!', 'warn'); await this.soakHit(u, 22, { armour: true, legOnly: true, label: 'Man-trap' }); } }
        return true;
      }
      case 'untangle': { this.spend(u, 1); u.st.kitTangledWork = (u.st.kitTangledWork || 0) + 1; if (u.st.kitTangledWork >= 4) { delete u.st.kitTangled; delete u.st.kitTangledWork; this.log(`${u.name} gets their kit sorted out.`, 'good'); } else this.log(`${u.name} works at tangled straps (${u.st.kitTangledWork}/4).`, 'act'); return true; }
      case 'climb': { this.spend(u, 1); const { r, tot } = this.athCheck(u, u.agi, 13, 'climb'); const o = outcome(tot, 13, r.kept); if (tot >= 13) { const c = this.freeNeighbour(u, v => this.terr(v.x, v.y) !== 'P'); if (c) { u.pos = c; this.log(`${u.name} hauls themselves out of the pool (${tot}).`, 'good'); } } else { this.log(`${u.name} slithers back into the pool (${tot} vs 13).`, 'warn'); if (o === 'fumble') await this.soakHit(u, 16, { armour: true, label: 'Eels' }); } return true; }
      case 'wake': { if (!T) return false; delete T.st.asleep; this.spend(u, 1); this.log(`${u.name} shakes ${T.name} awake.`, 'good'); return true; }
      case 'intimidate': return this.intimidate(u, T);
      case 'inspire': return this.inspire(u);
      case 'cast': return this.cast(u, a);
      case 'dispel': return this.dispel(u, a);
      case 'end': return true;
    }
    return false;
  }
  // Berserk is free: start any time (even mid-attack) by spending the stamina. 1 now, then 1 a round; can't end until the battle does.
  goBerserk(u) {
    if (!u.ab.berserk || u.st.berserk || u.stm < 1 || u.out) return false;
    u.stm -= 1; u.st.berserk = true; u.channel = null;
    if (u.morState !== 'ok') u.morState = 'ok';
    this.log(`${u.name} goes berserk! (+${u.ab.berserk} might to damage and soak; can’t retreat, surrender or cast)`, 'act');
    return true;
  }
  freeNeighbour(u, pred) { const c = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const x = u.pos.x + dx, y = u.pos.y + dy; if ((dx || dy) && this.inBounds(x, y) && !BLOCK[this.terr(x, y)] && !this.unitAt(x, y) && (!pred || pred({ x, y }))) c.push({ x, y }); } return pick(c); }
  // physical check with the option to boost by spending stamina after the roll (athletics: 2, or 1 with Long Winded)
  athCheck(u, attrV, dc, label) {
    const r = roll3(0); let tot = r.sum + attrV + u.skill('athletics');
    const cost = u.ab.longWinded ? 1 : 2; const add = attrV + u.skill('athletics');
    if (tot < dc && tot + add >= dc && u.stm - cost >= 0 && add > 0 && u.morState !== 'halfHearted' && !u.quick) { u.stm -= cost; tot += add; this.log(`  ${u.name} spends ${cost} stamina to push the ${label} (+${add}).`, 'act'); }
    return { r, tot };
  }
  async slipCheck(u) { const f = u.fx.find(f => f.kind === 'slippery'); if (!f) return false; const { r, tot } = this.athCheck(u, u.agi, f.dc + 1, 'balance check'); if (tot <= f.dc) { u.st.prone = true; this.log(`${u.name} slips on slimy feet and falls (${tot} vs ${f.dc}).`, 'warn'); return true; } return false; }

  // distracted: unaware, dazzled, rash (vs non-focus), or busy fighting someone else
  // Distracted (backstab, +1 advantage): caught by surprise / unaware, or already fighting someone else
  // who stands on the other side of it from the attacker. (Fools Rush In: distracted from anything not in front.)
  distracted(t, att) {
    if (t.st.asleep || t.st.paralysed) return true;
    if (this.opts.surprise === t.side && this.round === 1) return true;
    const f = t.focus && this.units.find(x => x.uid === t.focus);
    if (t.hasFx('rash') && (!f || f !== att)) return true;
    if (f && f !== att && !f.out && f.side !== t.side && this.dist(t, f) <= 1) {
      const fx = f.pos.x - t.pos.x, fy = f.pos.y - t.pos.y, ax = att.pos.x - t.pos.x, ay = att.pos.y - t.pos.y;
      if (fx * ax + fy * ay < 0) return true; // attacker is behind it, opposite the foe it faces
    }
    return false;
  }

  // ----- the attack sequence -----
  async attack(u, T, w, o = {}) {
    if (T.out) return false;
    const ranged = !!w.range && !(w.thrown && !w.thrownOnly && this.dist(u, T) <= 1);
    const mode = w.spell ? 'spell' : ranged ? (w.skill === 'thrown' || w.thrownOnly || w.thrown ? 'thrown' : 'shot') : 'melee';
    const d = this.dist(u, T);
    if (mode === 'melee' && d > 1) return false;
    let longRange = false;
    if (mode !== 'melee') {
      const range = w.spell ? w.rangeM : (w.range || w.thrown);
      let [s, l] = Array.isArray(range) ? range : [range, range];
      const rx = (!w.spell && ((mode === 'shot' && u.ab.longShot) || (mode === 'thrown' && u.ab.distanceThrower))) ? 2 : 1; s *= rx; l *= rx;
      if (d > l) { this.log(`${T.name} is out of range.`, 'warn'); return false; }
      longRange = d > s;
      if (!w.spell) { if (w.ammo !== undefined) w.ammo--; if (w.reload) u.loaded = false; }
    }
    u.stats.attacks++;
    u.focus = T.uid; if (mode === 'melee' && !T.focus) T.focus = u.uid;
    let adv = 0; const notes = []; let flat = 0;
    const A = (n, why) => { adv += n; notes.push((n > 0 ? '+' : '') + n + 'd ' + why); };
    if (o.wild) A(-1, 'wild swing'); if (o.precise) A(1, 'precise');
    const kind = mode === 'melee' ? 'melee' : 'ranged';
    const an = (u.advNext || []).find(x => (x.vs === null || x.vs === T.uid) && x.kind === kind);
    if (an) { A(an.dice, kind === 'melee' ? 'manoeuvre' : 'aimed'); if (!an.untilTurn) u.advNext.splice(u.advNext.indexOf(an), 1); }
    if (mode === 'melee') {
      const dm = (T.defMan || []).find(x => x.vs === null || x.vs === u.uid);
      if (dm) { A(-dm.dice, 'their defensive manoeuvre'); if (!dm.untilTurn) T.defMan.splice(T.defMan.indexOf(dm), 1); }
      if (T.st.prone) A(1, 'target prone'); if (u.st.prone && !T.st.prone) A(-1, 'you are prone');
      if (T.st.chargedUntil) A(1, 'target charged');
      if (T.ab.trollHair && !w.natural) A(-1, 'troll hair');
      if (u.ab.webwalker && (T.st.entangled || T.st.heavyEntangled)) A(1, 'web-bound prey');
    } else {
      if (T.st.prone) A(-1, 'target prone');
      if (longRange) A(-1, 'long range');
      if (this.adjacentAllies(T).length === 0 && this.allies(u).some(a => this.dist(a, T) <= 1)) A(-1, 'firing into melee');
      if (u.st.dazzled || u.st.oneEye) A(-2, 'vision obscured');
    }
    if (u.ab.aquatic && this.inWater(T)) A(1, 'prey in the water');
    if (T.ab.aquatic && this.inWater(u)) A(-1, 'you are in its water');
    if (T.st.opening) { A(1, 'opening'); delete T.st.opening; }
    if (T.st.goodPos) { A(1, 'good position'); delete T.st.goodPos; }
    if (u.st.hindered) { A(-1, 'hindered'); delete u.st.hindered; }
    const distracted = this.distracted(T, u);
    if (distracted) A(1, 'target distracted');
    if (u.st.dazzled && mode === 'melee') A(-1, 'dazzled');
    if (T.st.dazzled) A(1, 'target dazzled');
    if (T.st.bothEyes || T.st.tempBlind) A(2, 'target blind');
    if (u.st.bothEyes || u.st.tempBlind) { if (mode !== 'melee') { this.log(`${u.name} can’t see to aim.`, 'warn'); return false; } A(-2, 'blind'); }
    const inj = u.injuryDice('attack'); if (inj) A(-inj, 'injuries/entangled');
    if (u.ab.encumbered) A(-u.ab.encumbered, 'armour too heavy');
    if (u.st.allyWay) { A(-1, 'an ally in the way'); delete u.st.allyWay; }
    if (u.shield && u.shield.large && !u.ab.largeShield && mode === 'melee') flat -= 1;
    if (T.st.doom && mode === 'melee') flat -= 1;
    if (mode === 'melee' && u.ab.formation && this.adjacentAllies(u).some(a => a.ab.formation && a.meleeWeaponReady())) { flat += u.ab.formation; notes.push('+' + u.ab.formation + ' formation'); }
    flat += u.skillFlat();
    const r = roll3(adv);
    const skillV = w.spell ? w.artV : (w.natural ? u.skill('brawl') : u.skill(w.skill));
    const bonus = (w.spell ? u.agi : u.agi) + skillV + (w.hitBonus || 0) + flat;
    let extraAdd = 0; let total = r.sum + bonus; const retotal = () => { total = r.sum + bonus + extraAdd; };
    let mpUsed = false;
    // defence base
    let def = mode === 'melee' ? T.meleeDef(this) : T.missileDef(this);
    const used = new Set(); let pressed = false; const defNotes = [];
    const feinted = (u.st.feint === T.uid);
    if (feinted) { delete u.st.feint; }
    const ctx = { u, T, w, mode, r, get total() { return total; }, get def() { return def; }, used, notes, adv, feinted };
    this.log(`${u.name} ${mode === 'melee' ? 'attacks' : mode === 'spell' ? 'hurls ' + w.name + ' at' : (mode === 'thrown' ? 'throws ' + w.name + ' at' : 'shoots at')} ${T.name}${mode === 'melee' ? ' with ' + w.name : ''}: ${diceStr(r)}+${bonus} = ${total} vs ${def}${notes.length ? ' (' + notes.join(', ') + ')' : ''}`, 'roll');
    // ---- reaction loop ----
    const defend = async () => { // one chance to defend before the press, one after it
      let g = 0;
      while (g++ < 1) {
        const opts = this.defenceOptions(u, T, w, mode, used, feinted);
        if (!opts.length) return;
        const cur = outcome(total, def, r.kept);
        const ch = await this.ask(T, { type: 'defend', attacker: u, mode, total, def, kept: r.kept, outcome: cur, options: opts, weapon: w });
        const picks = Array.isArray(ch) ? ch : (ch && ch !== 'none' ? [ch] : []);
        if (!picks.length) return;
        let any = false;
        for (const id of picks) {
          const op = opts.find(x => x.id === id); if (!op) continue;
          if (op.cost && op.who.stm < op.cost) continue; if (op.mana && op.who.mana < op.mana) continue;
          if (used.has(op.key)) continue;
          await this.applyDefence(op, T); used.add(op.key); any = true;
          def += op.add; defNotes.push(op.label.split(' (')[0]);
          if (op.dirt) { T.st.prone = true; addDisDie(r); retotal(); this.log(`  ${T.name} hits the dirt — prone, and the attack takes a disadvantage die: ${diceStr(r)} → ${total}`, 'def'); }
          if ((op.kind === 'parry' || op.kind === 'shield') && op.who.ab.masterfulParries && !mpUsed) { mpUsed = true; const [o, n] = rerollDie(r, 'high'); retotal(); this.log(`  Masterful parry: ${op.who.name} makes ${u.name} re-roll a ${o} — it comes up ${n} → ${total}`, 'def'); }
          this.log(`  ${op.who.name} ${op.verb} (+${op.add}) → defence ${def}`, 'def');
        }
        if (!any) return;
      }
    };
    await defend();
    // attacker presses: 2 stamina for a weapon, 2 mana for a spell — adds the roll's attribute + skill/art again
    const canPress = w.spell ? u.mana >= 2 : (u.stm >= 2 && u.morState !== 'halfHearted' && !u.quick && !u.ab.construct);
    if (canPress) {
      const cur = outcome(total, def, r.kept);
      const pressAdd = u.agi + skillV;
      if (cur !== 'crit') {
        const ans = await this.ask(u, { type: 'press', target: T, total, def, kept: r.kept, outcome: cur, add: pressAdd, after: outcome(total + pressAdd, def, r.kept), mana: !!w.spell });
        if (ans) { if (w.spell) u.mana -= 2; else u.stm -= 2; extraAdd += pressAdd; retotal(); pressed = true; if (!w.spell && u.ab.masterfulStrikes && Math.min(...r.kept) <= 3) { const [o, n] = rerollDie(r, 'low'); retotal(); this.log(`  Masterful strike: ${u.name} re-rolls a ${o} — it comes up ${n}`, 'roll'); } this.log(`  ${u.name} presses the ${w.spell ? 'spell with 2 more mana' : 'attack'} (+${pressAdd}) → ${total}`, 'roll'); await defend(); }
      }
    }
    let res = outcome(total, def, r.kept);
    let hit = isHit(res); const fx = { dmg: 0, bypass: false, choose: false, glancing: false };
    const extraBen = [];
    if (u.ab.tripper) extraBen.push({ id: 'tripProne', name: 'Knock them prone' });
    if (w.crIgnoreArmour) extraBen.push({ id: 'bypassArmour', name: 'Find a gap in their armour' });
    if (w.javelin && T.shieldUsable()) extraBen.push({ id: 'javShield', name: 'Javelin fouls their shield (3 actions to remove)' });
    { const hitV = isHit(res); const verb = res === 'crit' ? 'lands a critical on' : hitV ? 'hits' : res === 'balance' ? 'is in the balance against' : res === 'fumble' ? 'badly misses' : 'misses';
      this.log(`  → ${OUT_NAME[res]} (${total} vs ${def})`, hitV ? 'hit' : res === 'balance' ? 'bal' : 'miss', { uid: T.uid, side: T.side, tag: hitV ? (res === 'crit' ? 'Critical' : 'Hit') : res === 'balance' ? 'Balance' : 'Miss', h: `${u.name} ${verb} ${T.name}${w.spell ? ' with ' + w.name : ''} — ${total} vs ${def}`, float: hitV ? null : res === 'balance' ? 'Balance' : 'Miss', bad: hitV });
      await this.beat(); }
    if (res === 'balance') {
      const c = await this.ask(u, { type: 'balance', target: T });
      if (c === 'success') { hit = true; await this.drawback(u, T, { balanceHit: true, mode, fx }); }
      else { hit = false; await this.benefit(u, T, { hit: false, mode, fx, extra: extraBen }); }
    } else if (res === 'crit') { await this.benefit(u, T, { hit: true, mode, fx, extra: extraBen }); }
    else if (res === 'fumble') {
      await this.drawback(u, T, { mode, fx });
      if (T.st.doom && mode === 'melee' && !o.free) { this.log(`  ${T.name}’s whirling doom catches ${u.name} off guard!`, 'warn'); await this.freeAttack(T, u); }
    }
    if (!hit) { if (T.ab.trollHair && mode === 'melee' && res === 'fumble' && !w.natural) { u.st.entangled = { dc: 14 }; this.log(`  ${u.name}’s weapon is snarled in the troll’s hair — entangled!`, 'warn'); } return true; }
    u.stats.hits++;
    // ---- damage ----
    const mightUse = w.mm === 0 ? 0 : u.might * (w.mm || 1);
    let dmg = w.spell ? w.dmgV : w.base + mightUse;
    const dn = w.spell ? [`${w.name} ${w.dmgV}`] : [`${w.name} ${w.base}`, ...(mightUse ? [`might ${u.might}${(w.mm || 1) > 1 ? ' ×' + w.mm : ''} = +${mightUse}`] : [])];
    if (w.spell) { /* fixed */ } else {
      if (o.wild) { dmg += 3; dn.push('+3 wild'); }
      if (o.precise) { dmg -= 3; dn.push('−3 precise'); }
      const sharp = u.fx.find(f => f.kind === 'sharp' && f.widx === u.weapons.indexOf(w)); if (sharp) { dmg += sharp.val; dn.push('+' + sharp.val + ' sharpblade'); }
      const flame = u.fx.find(f => f.kind === 'flame' && f.widx === u.weapons.indexOf(w)); if (flame) { dmg += flame.val; dn.push('+' + flame.val + ' flameblade'); }
      if (u.hasFx('dull') && w.metal) { dmg -= 2; dn.push('−2 dullblade'); }
      if ((w.grip === '2h' || (w.twoH && !w.range)) && u.ab.powerfulBlows) { dmg += u.ab.powerfulBlows; dn.push('+' + u.ab.powerfulBlows + ' powerful blows'); }
      if (mode === 'thrown' && u.ab.mightyThrower) { dmg += u.ab.mightyThrower; dn.push('+' + u.ab.mightyThrower + ' mighty thrower'); }
      if (w.bow && u.ab.powerfulDraw) { dmg += u.ab.powerfulDraw; dn.push('+' + u.ab.powerfulDraw + ' powerful draw'); }
      if (w.grip === '2h' || w.twoH) { /* powerful blows handled below */ }
      if (u.ab.backstab && distracted) { const b = u.ab.backstab * (w.light ? 2 : 1); dmg += b; dn.push('+' + b + ' backstab'); }
      if (res === 'crit' && u.ab.deadly) { const k = Object.keys(u.ab.deadly).find(k => w.key === k || (WEAPON_GROUPS[k] || []).includes(w.key)); if (k) { dmg += u.ab.deadly[k]; dn.push('+' + u.ab.deadly[k] + ' deadly'); } }
    }
    if (fx.dmg) { dmg += fx.dmg; dn.push((fx.dmg > 0 ? '+' : '') + fx.dmg + ' side effect'); }
    if (!w.spell && u.stm >= 2 && u.morState !== 'halfHearted' && !u.quick && !u.ab.construct) {
      const canMight = !(w.mm === 0) && u.might > 0; const mAdd = u.might * (w.mm || 1);
      const sAdd = skillV;
      const m0 = u.might;
      const ch = await this.ask(u, { type: 'strike', target: T, dmg, mightAdd: canMight ? mAdd : 0, skillAdd: sAdd, stm: u.stm, weapon: w });
      if (u.might !== m0 && w.mm !== 0) { const dd = (u.might - m0) * (w.mm || 1); dmg += dd; dn.push(`+${dd} berserk`); }
      if (ch && ch.might && w.mm !== 0 && u.might > 0 && u.stm >= 2) { const ma = u.might * (w.mm || 1); u.stm -= 2; dmg += ma; dn.push(`+${ma} all your might`); }
      if (ch && ch.skill && u.stm >= 2 && sAdd > 0) { u.stm -= 2; dmg += sAdd; dn.push(`+${sAdd} all your skill`); }
    }
    this.log(`  Damage ${dmg} = ${dn.join(', ')}`, 'dmgline');
    const before = T.hp;
    await this.soakHit(T, dmg, { armour: w.spell ? w.armour : !(w.noArmour) && !fx.bypass, magical: !!(w.spell || w.magic), fire: w.fire, lightning: w.lightning, type: w.type, attacker: u, chooser: fx.choose ? u : null, chill: w.chill, natural: w.natural, spell: !!w.spell, poisonBite: u.ab.poisonBite, paralyse: u.ab.paralyse, poisonBlade: u.ab.poisonBlade, baleful: u.ab.balefulTouch });
    if (T.out && T.out !== 'fled') { u.stats.kills++; }
    return true;
  }
  defenceOptions(u, T, w, mode, used, feinted) {
    const O = []; const metal = w.metal || w.key === 'rock' || w.key === 'stone';
    const who = [T, ...this.adjacentAllies(T)];
    const half = x => x.morState === 'halfHearted';
    if (!T.canAct && !(mode !== 'melee')) { }
    if (T.canAct && !T.quick) {
      if (mode === 'melee' && !feinted && !used.has('parry:' + T.uid)) { const ps = T.parrySkill(); if (ps !== null) { let c = T.st.prepParry ? 0 : (T.ab.graceful ? 1 : 2); if (u.ab.ringingBlows) c++; if (T.stm >= c) O.push({ id: 'parry', key: 'parry:' + T.uid, who: T, verb: 'parries', label: `Parry with ${T.weapon.name} (+${T.agi + ps}, ${c} stamina)`, add: T.agi + ps, cost: c, kind: 'parry' }); } }
      if ((mode !== 'spell' || w.shieldOk) && !(mode === 'melee' && feinted) && T.shieldUsable() && !used.has('shield:' + T.uid)) { let c = (!T.st.shieldFreeUsed || T.st.prepParry) ? 0 : (T.ab.readyToParry ? 1 : 2); if (u.ab.ringingBlows && mode === 'melee') c++; if (T.stm >= c) O.push({ id: 'shield', key: 'shield:' + T.uid, who: T, verb: mode === 'melee' ? 'blocks with the shield' : 'ducks behind the shield', label: `${mode === 'melee' ? 'Shield parry' : 'Duck behind shield'} (+${T.agi + T.shieldVal(this)}, ${c ? c + ' stamina' : 'free'})`, add: T.agi + T.shieldVal(this), cost: c, kind: 'shield' }); }
      if (!used.has('dodge:' + T.uid) && !T.st.heavyEntangled && !T.st.earthbound) { const free = T.st.prepDodge || (T.ab.nimble && (T.st.nimbleUsed || 0) < 1); const c = free ? 0 : (T.ab.quickFeet ? 2 : 3); if (T.stm >= c) O.push({ id: 'dodge', key: 'dodge:' + T.uid, who: T, verb: 'dodges', label: `Dodge (+${T.agi + T.skill('dodge')}, ${c ? c + ' stamina' : 'free'})`, add: T.agi + T.skill('dodge'), cost: c, kind: 'dodge' }); if (mode !== 'melee' && T.ab.hitTheDirt && !T.st.prone && T.stm >= c) O.push({ id: 'dirt', key: 'dodge:' + T.uid, who: T, verb: 'dives for the dirt', label: `Hit the dirt: dodge and drop prone (+${T.agi + T.skill('dodge')}, attack gets a disadvantage die, ${c ? c + ' stamina' : 'free'})`, add: T.agi + T.skill('dodge'), cost: c, kind: 'dodge', dirt: true }); }
    }
    // allies
    for (const a of who) {
      if (!a.canAct || half(a)) continue;
      if (a !== T && a.ab.bodyguard && mode === 'melee' && !feinted && !used.has('bg:' + a.uid) && !a.quick) {
        const ps = a.parrySkill(); const sv = a.shieldUsable() ? a.shieldVal(this) : -1; const best = Math.max(ps === null ? -1 : ps, sv);
        if (best >= 0) { const useShield = sv >= (ps === null ? -1 : ps); const c = useShield && !a.st.shieldFreeUsed ? 0 : 2; if (a.stm >= c) O.push({ id: 'bg' + a.uid, key: 'bg:' + a.uid, who: a, verb: 'interposes a parry for ' + T.name, label: `${a.name} parries for them (+${a.agi + best}, ${c ? c + ' stamina' : 'free'})`, add: a.agi + best, cost: c, kind: useShield ? 'shield' : 'parry' }); }
      }
      if (metal && mode !== 'spell' && a.spells.includes('weaponWard') && a.mana >= 1 && a.canCast() && this.dist(a, T) <= 5 * a.skill('geomancy') && !used.has('ww:' + a.uid)) O.push({ id: 'ww' + a.uid, key: 'ww:' + a.uid, who: a, verb: 'casts Weapon Ward', label: `${a === T ? '' : a.name + ': '}Weapon Ward (+${a.int + a.skill('geomancy')}, 1 mana)`, add: a.int + a.skill('geomancy'), mana: 1, kind: 'spell' });
      if (mode !== 'melee' && mode !== 'spell' && a.spells.includes('arrowWard') && a.mana >= 1 && a.canCast() && this.dist(a, T) <= 5 * a.skill('aeromancy') && !used.has('aw:' + a.uid)) O.push({ id: 'aw' + a.uid, key: 'aw:' + a.uid, who: a, verb: 'casts Arrow Ward', label: `${a === T ? '' : a.name + ': '}Arrow Ward (+${a.int + a.skill('aeromancy')}, 1 mana)`, add: a.int + a.skill('aeromancy'), mana: 1, kind: 'spell' });
    }
    return O;
  }
  async applyDefence(op, T) {
    const a = op.who;
    if (op.mana) a.mana -= op.mana;
    if (op.cost) a.stm -= op.cost;
    if (op.kind === 'shield') { if (!a.st.shieldFreeUsed) a.st.shieldFreeUsed = true; }
    if (op.kind === 'parry' || op.kind === 'shield') { if (a.st.prepParry) delete a.st.prepParry; }
    if (op.kind === 'dodge') { if (a.st.prepDodge) delete a.st.prepDodge; else if (a.ab.nimble && op.cost === 0) a.st.nimbleUsed = (a.st.nimbleUsed || 0) + 1; }
  }
  async freeAttack(att, tgt) {
    if (att.out || !att.canAct || this.depth > 1) return;
    const w = att.meleeWeaponReady() || att.weapon; if (!w) return;
    if (!w.range && this.dist(att, tgt) > 1) return;
    this.depth = (this.depth || 0) + 1;
    this.log(`${att.name} gets a free attack on ${tgt.name}!`, 'act');
    await this.attack(att, tgt, w, { free: true });
    this.depth--;
  }
  benOK(u, id) { return !u.benHist.slice(-2).includes(id); }
  drawOK(u, id) { return !u.drawHist.slice(-2).includes(id); }
  async benefit(u, T, { hit, mode, fx, extra = [] }) {
    let list = BENEFITS.filter(b => (!b.hitOnly || hit) && this.benOK(u, b.id));
    list = list.concat(extra.filter(b => hit || b.id !== 'bypassArmour').filter(b => !list.some(x => x.id === b.id)));
    const ch = await this.ask(u, { type: 'benefit', target: T, list, hit });
    const b = list.find(x => x.id === ch) || list[0]; if (!b) return;
    u.benHist.push(b.id);
    this.log(`  Benefit for ${u.name}: ${b.name}`, 'good');
    switch (b.id) {
      case 'invigorated': u.stm = Math.min(u.stmMax, u.stm + 3); break;
      case 'goodPosition': T.st.goodPos = true; break;
      case 'hinder': T.st.hindered = true; break;
      case 'momentum': if (this.turnUnit === u) u.acts += 1; else u.st.momentumBank = (u.st.momentumBank || 0) + 1; break;
      case 'moreDamage': fx.dmg += 4; break;
      case 'bypassArmour': fx.bypass = true; break;
      case 'feint': u.st.feint = T.uid; break;
      case 'chooseDamage': fx.choose = true; break;
      case 'tripProne': T.st.prone = true; this.log(`  ${T.name} is knocked off their feet.`, 'warn'); break;
      case 'javShield': T.st.shieldTangled = true; T.st.shieldTangledWork = 0; this.log(`  ${T.name}’s shield is fouled by the javelin.`, 'warn'); break;
    }
  }
  async drawback(u, T, { balanceHit, mode, fx }) {
    let list = DRAWBACKS.filter(d => (!d.balanceHitOnly || balanceHit) && this.drawOK(u, d.id));
    if (!u.weapon || u.weapon.natural) list = list.filter(d => d.id !== 'drop');
    if (!this.allies(u).length) list = list.filter(d => d.id !== 'allyWay');
    if (mode !== 'melee' && this.dist(u, T) > 1) list = list.filter(d => d.id !== 'freeAttack' || T.weapon && T.weapon.range);
    const ch = await this.ask(u, { type: 'drawback', target: T, list, balanceHit });
    const d = list.find(x => x.id === ch) || list[0]; if (!d) return;
    u.drawHist.push(d.id);
    this.log(`  Drawback for ${u.name}: ${d.name}`, 'bad');
    switch (d.id) {
      case 'effort': u.stm = Math.max(0, u.stm - 3); break;
      case 'drop': u.st.disarmed = true; this.dropped.push({ u, pos: { ...u.pos } }); break;
      case 'opening': u.st.opening = true; break;
      case 'allyWay': { const a = this.allies(u).sort((a, b) => this.dist(u, a) - this.dist(u, b))[0]; if (a) a.st.allyWay = true; break; }
      case 'prone': u.st.prone = true; break;
      case 'pushed': this.push(u, T, 2); break;
      case 'glancing': fx.dmg -= 5; break;
      case 'freeAttack': await this.freeAttack(T, u); break;
    }
  }
  push(u, from, n) {
    const dx = Math.sign(u.pos.x - from.pos.x), dy = Math.sign(u.pos.y - from.pos.y);
    for (let i = 0; i < n; i++) { const x = u.pos.x + (dx || 0), y = u.pos.y + (dy || (dx ? 0 : 1)); if (!this.inBounds(x, y) || BLOCK[this.terr(x, y)] || this.unitAt(x, y)) break; u.pos = { x, y }; if (this.terr(x, y) === 'P') { this.log(`${u.name} is driven into the pool!`, 'warn'); break; } }
  }

  // ----- soak & damage allocation -----
  async soakHit(T, dmg, o = {}) {
    if (T.out) return;
    let adv = 0; const sn = [];
    if (T.ab.skeletal && (o.type === 'slashing' || o.type === 'piercing')) { adv += 2; sn.push('+2d bones'); }
    if (T.ab.wightSoak && !o.magical && !o.fire) { adv += 1; sn.push('+1d unliving'); }
    if (o.lightning && T.metalArmour) { adv -= 1; sn.push('−1d metal armour'); }
    let mod = T.soakMod(o.armour !== false, !!o.magical);
    const shield = T.fx.find(f => f.kind === 'arcaneShield');
    if (o.magical && shield) { mod += shield.val; T.fx = T.fx.filter(f => f !== shield); }
    const parts = T.soakParts(o.armour !== false, !!o.magical).filter(p => p[1] !== 0 || p[0] === 'armour ignored');
    if (o.magical && shield) parts.push(['arcane shield', shield.val]);
    const partStr = parts.map(([k, v]) => k === 'armour ignored' ? 'armour ignored' : `${k} ${v >= 0 ? '+' : ''}${v}`).join(', ');
    let total;
    if (T.quick) { total = 10 + mod; sn.unshift(`10 (simplified) + ${mod} [${partStr}]`); }
    else { const r = roll3(adv); total = r.sum + mod; sn.unshift(`3d6 ${diceStr(r)} = ${r.sum}, +${mod} [${partStr}]`); }
    // magical parry vs damaging spells
    if (o.magical && o.attacker && o.spell) {
      const helpers = [T, ...this.adjacentAllies(T).filter(a => a.ab.mysticBodyguard)].filter(a => a.skill('shielding') && a.mana >= 1 && a.canAct && !a.st.berserk);
      for (const h of helpers) {
        if (total >= dmg) break;
        const add = h.int + h.skill('shielding');
        const yes = await this.ask(T, { type: 'magicParry', helper: h, add, dmg, total, soak: true });
        if (yes) { h.mana -= 1; total += add; sn.push(`${h === T ? '' : h.name + '’s '}magical parry +${add}`); break; }
      }
    }
    const short = Math.max(0, dmg - total);
    this.log(`  ${T.name} soaks ${total} vs ${dmg} damage: ${sn.join('; ')}${short ? ` — ${short} to absorb` : ' — shrugged off'}`, short ? 'dmg' : 'def', { uid: T.uid, side: T.side, tag: short ? 'Wounded' : 'Soaked', h: short ? `${T.name} takes ${short} (soak ${total} vs ${dmg})` : `${T.name} shrugs it off (soak ${total} vs ${dmg})`, float: short ? '−' + short : 'Soaked', bad: short > 0 });
    await this.beat();
    if (T.st.asleep) { delete T.st.asleep; this.log(`  ${T.name} wakes with a start!`, 'sys'); }
    if (T.st.illusoryPending) { delete T.st.illusoryPending; T.st.illusoryArm = true; this.log(`  ${T.name} believes their arm is badly wounded (illusion).`, 'warn'); }
    if (short <= 0) return;
    T.stats.taken += short; if (o.attacker) o.attacker.stats.dealt += short;
    let rest = short;
    if (o.legOnly) {
      const legs = [['legBroken', 12], ['legWound', 6]].find(([k, c]) => rest >= c);
      if (legs) { await this.applyEffect(T, legs[0], o.attacker); rest -= legs[1]; }
    } else {
      const chooser = o.chooser || T;
      const opts = this.effectOptions(T);
      const alloc = T.quick ? this.quickAlloc(T, rest) : await this.ask(chooser, { type: 'allocate', victim: T, short: rest, options: opts, hp: T.hp, byAttacker: chooser !== T });
      const picks = (alloc || []).slice(0, 2);
      for (const p of picks) {
        const e = EFFECTS.find(x => x.id === p.id); if (!e) continue;
        const n = clamp(p.n || 1, 1, e.stack || 1);
        for (let i = 0; i < n && rest >= e.cost; i++) { rest -= e.cost; await this.applyEffect(T, e.id, o.attacker); if (T.out) break; }
        if (T.out) break;
      }
    }
    if (T.out) return;
    if (rest > 0) { await this.loseHp(T, rest, o.attacker); }
    if (!T.out && (short - rest) > 0 || rest > 0) {
      if (o.chill && !T.out) { T.stm = Math.max(-5, T.stm - 2); this.log(`  The cold saps 2 stamina from ${T.name}.`, 'dmg'); }
      if (rest > 0 && !T.out && !T.ab.undead && !T.ab.construct) {
        if (o.poisonBite) { T.st.poison = { dc: o.poisonBite, paralyse: true }; this.log(`  ${T.name} is poisoned.`, 'warn'); }
        if (o.poisonBlade) { T.st.poison = { dc: o.poisonBlade }; this.log(`  ${T.name} is poisoned by Ilosdoil oil.`, 'warn'); }
        if (o.paralyse) { const r = roll3(0); const tot = r.sum + T.might + T.skill('endurance') + T.trait('energetic'); if (tot < o.paralyse) { const n = o.paralyse - tot; T.st.paralysed = { until: this.round + n }; this.log(`  ${T.name} is paralysed for ${n} round${n > 1 ? 's' : ''} (${tot} vs ${o.paralyse}).`, 'warn'); } }
      }
      if (o.baleful && !T.out) T.st.baleful = Math.min(3, (T.st.baleful || 0) + 1);
    }
    await this.moraleHit(T, true);
  }
  effectOptions(T) {
    return EFFECTS.filter(e => {
      if (e.need === 'weapon' && (!T.weapon || T.st.disarmed || T.weapon.natural)) return false;
      if (e.need === 'shield' && (!T.shield || T.shield.splinters >= 2)) return false;
      if (e.need === 'armour' && T.armour <= 0) return false;
      if (e.id === 'prone' && T.st.prone) return false;
      if (!e.stack && T.st[e.id]) return false;
      if (e.stack && e.stack < 99 && (T.st[e.id] || 0) >= e.stack) return false;
      if (T.ab.construct && ['bleeding', 'concussed', 'winded', 'baleful'].includes(e.id)) return false;
      if (T.ab.undead && ['bleeding', 'winded'].includes(e.id)) return false;
      return true;
    });
  }
  quickAlloc(T, rest) { return rest >= 8 ? [{ id: 'ko', n: 1 }] : []; }
  async applyEffect(T, id, att) {
    const e = EFFECTS.find(x => x.id === id);
    this.log(`  ${T.name}: ${e.name}`, 'eff');
    switch (id) {
      case 'prone': T.st.prone = true; break;
      case 'disarmed': T.st.disarmed = true; this.dropped.push({ u: T, pos: { ...T.pos } }); break;
      case 'stunned': T.st.stunned = (T.st.stunned || 0) + 1; break;
      case 'shieldSplinter': T.shield.splinters++; break;
      case 'kitTangled': T.st.kitTangled = true; T.st.kitTangledWork = 0; break;
      case 'baleful': T.st.baleful = (T.st.baleful || 0) + 1; break;
      case 'knockedFlying': if (att) this.push(T, att, 5); break;
      case 'armourDamaged': T.st.armourDamaged = (T.st.armourDamaged || 0) + 1; break;
      case 'concussed': T.st.concussed = true; break;
      case 'sprain': T.st.sprain = (T.st.sprain || 0) + 1; break;
      case 'torn': T.st.torn = (T.st.torn || 0) + 1; break;
      case 'ko': T.out = 'ko'; this.log(`  ${T.name} is knocked out!`, 'out'); break;
      case 'bleeding': T.st.bleeding = true; break;
      case 'winded': T.stm -= 2; if (T.stm < 0 && !T.ab.construct && !T.quick) { T.out = 'unconscious'; this.log(`  ${T.name} collapses, exhausted.`, 'out'); } break;
      case 'beheaded': T.out = 'dead'; this.log(`  ${T.name} is slain outright!`, 'out'); break;
      case 'tempBlind': T.st.tempBlind = true; break;
      case 'bothEyes': T.st.bothEyes = true; break;
      case 'oneEye': T.st.oneEye = true; break;
      case 'armSevered': T.st.armSevered = true; break;
      default: T.st[id] = true;
    }
    if (['armBroken', 'armSevered'].includes(id) && T.shield) { /* shield arm: keep simple */ }
  }
  async loseHp(T, n, att) {
    T.hp -= n;
    this.log(`  ${T.name} loses ${n} hp (${T.hp}/${T.hpMax}).`, 'dmg');
    if (T.hp < 0) { T.out = 'dead'; this.log(`  ${T.name} is slain!`, 'out'); if (att) att.stats.kills; }
    else if (T.hp === 0) { T.out = 'unconscious'; this.log(`  ${T.name} falls unconscious.`, 'out'); }
    if (T.out) await this.beat();
  }

  // ----- morale (GM tools p145) -----
  major(u) { return ['armWound', 'legWound', 'armBroken', 'legBroken', 'armSevered', 'legSevered', 'concussed', 'bothEyes', 'oneEye', 'tempBlind', 'throatSerious', 'bleeding'].some(k => u.st[k]); }
  badState(u) { return u.hp < u.hpMax || this.major(u) || u.fear() > 0 || u.st.prone || u.st.entangled || u.st.heavyEntangled || u.st.stunned || u.fx.some(f => f.hostile); }
  async moraleHit(u) {
    if (u.morale === 'none' || u.morale === 'mindless' || u.out || u.st.berserk) { this.groupMorale(u.side); return; }
    const halfHp = u.hp <= u.hpMax / 2, halfStm = u.stmMax > 0 && u.stm <= u.stmMax / 2, maj = this.major(u);
    const set = s => { if (s === 'fleeing' && u.morState !== 'fleeing') { u.morState = 'fleeing'; this.log(`${u.name} loses heart and tries to flee!`, 'flee'); } else if (s === 'halfHearted' && u.morState === 'ok') { u.morState = 'halfHearted'; this.log(`${u.name} becomes half-hearted.`, 'flee'); } };
    switch (u.morale) {
      case 'shaky': if (this.badState(u)) set('fleeing'); break;
      case 'average': if (halfHp || halfStm || maj) set('fleeing'); else if (this.badState(u)) set('halfHearted'); break;
      case 'loyal': if (halfHp || halfStm || maj) set('halfHearted'); break;
      case 'self': if (halfHp || halfStm || maj) set('fleeing'); else if (this.badState(u)) set('halfHearted'); break;
      case 'determined': if (halfHp || halfStm || maj) set('halfHearted'); break;
    }
    this.groupMorale(u.side);
  }
  groupMorale(side) {
    const g = this.units.filter(x => x.side === side && x.placed && x.morale !== 'none' && x.morale !== 'mindless');
    if (!g.length) return;
    const n = g.length; const out = g.filter(x => x.out).length, fl = g.filter(x => !x.out && x.morState === 'fleeing').length, hh = g.filter(x => !x.out && x.morState === 'halfHearted').length;
    const m = g[0].morale; let rout = false;
    if (m === 'shaky' && out + fl + hh > n / 4) rout = true;
    if (m === 'average' && out + fl + hh > n / 2) rout = true;
    if (m === 'loyal' && out + hh + fl >= n / 2) rout = true;
    if (m === 'determined' && out + hh + fl >= n * 3 / 4) rout = true;
    if (m === 'fanatic' && out >= n * 3 / 4) rout = true;
    if (rout) { let any = false; g.forEach(x => { if (!x.out && x.morState !== 'fleeing' && !x.st.berserk) { x.morState = 'fleeing'; any = true; } }); if (any) this.log(`The ${side === 'A' ? 'heroes’' : 'enemy'} line breaks — the rest turn and run!`, 'flee'); }
  }

  // ----- social actions -----
  async intimidate(u, T) {
    if (!T || this.dist(u, T) > 15) return false;
    this.spend(u, 1);
    const prior = u.intimidatedBy[T.uid] || 0; u.intimidatedBy[T.uid] = prior + 1;
    const r = roll3(0); const tot = r.sum + u.pres + u.skill('intimidate') + u.trait('vengeful') + u.skillFlat();
    const dc = 10 + T.pres + T.trait('bold') + 2 * prior;
    const o = outcome(tot, dc, r.kept);
    this.log(`${u.name} tries to intimidate ${T.name}: ${diceStr(r)} → ${tot} vs ${dc} — ${OUT_NAME[o]}`, 'roll');
    if (T.ab.construct || T.ab.undead && T.morale === 'mindless') { this.log(`  ${T.name} is unmoved.`, 'sys'); return true; }
    if (isHit(o) || o === 'balance') {
      let steps = (o === 'crit' ? 2 : 1); const lvl = T.fear();
      let to = Math.min(3, Math.max(lvl + steps, u.ab.fearfulPresence ? 2 : 1));
      this.setFear(T, to, u, 6);
      if (o === 'balance') await this.drawback(u, T, { mode: 'social', fx: {} });
    } else if (o === 'fumble') await this.drawback(u, T, { mode: 'social', fx: {} });
    await this.moraleHit(T);
    return true;
  }
  setFear(T, lvl, src, dur) {
    delete T.st.onEdge; delete T.st.afraid; delete T.st.frightened;
    const k = ['', 'onEdge', 'afraid', 'frightened'][lvl]; if (!k) return;
    T.st[k] = { until: this.round + dur, src };
    this.log(`  ${T.name} is ${k === 'onEdge' ? 'on edge (−1)' : k === 'afraid' ? 'afraid of ' + src.name + ' (−2, won’t approach)' : 'frightened of ' + src.name + ' (−3, must retreat)'}.`, 'warn');
  }
  async inspire(u) {
    this.spend(u, 1);
    const allies = this.allies(u).filter(a => this.dist(u, a) <= 15).concat([]);
    const dc = 8 + 2 * u.inspireCount; u.inspireCount++;
    const r = roll3(0); const tot = r.sum + u.pres + u.skill('persuasion') + u.skillFlat(); const o = outcome(tot, dc, r.kept);
    this.log(`${u.name} rallies their allies: ${diceStr(r)} → ${tot} vs ${dc} — ${OUT_NAME[o]}`, 'roll');
    if (tot >= dc) { const v = o === 'crit' ? 2 : 1; allies.forEach(a => a.st.inspired = { val: v, until: this.round + Math.max(1, u.skill('persuasion')) + 1 }); this.log(`  ${allies.length} allies gain +${v} to skill rolls.`, 'good'); }
    return true;
  }

  // ----- magic -----
  spellTargets(u, sid) { // valid targets for a spell
    const sp = SPELLS[sid]; const art = u.artRank(sp.art); const rng = sp.range(art);
    if (sp.self) return [u];
    const pool = sp.ally ? [u, ...this.allies(u)] : this.enemies(u);
    return pool.filter(t => this.dist(u, t) <= Math.max(1, rng));
  }
  async cast(u, a) {
    const sp = SPELLS[a.spell]; if (!sp || !u.canCast()) return false;
    const art = u.artRank(sp.art); if (art <= 0) return false;
    let ch = u.channel;
    if (!ch || ch.spell !== a.spell) {
      const opts = a.opts || {}; let cost = sp.cost;
      (sp.opts || []).forEach(op => { cost += (opts[op.id] || 0) * op.cost; });
      if (a.spell === 'stoneDiscus' && opts.range) cost += opts.range;
      if (u.mana < 1 && cost > 0) return false;
      ch = u.channel = { spell: a.spell, cost, done: 0, opts, tids: a.tids || (a.tid ? [a.tid] : []), point: a.point };
    }
    const rate = u.channelRate(sp.art);
    const put = Math.min(rate, ch.cost - ch.done, u.mana);
    if (put <= 0 && ch.cost > 0) { this.log(`${u.name} has no mana left to channel.`, 'warn'); u.channel = null; return false; }
    u.mana -= put; ch.done += put; this.spend(u, 1);
    if (ch.done < ch.cost) { this.log(`${u.name} channels mana into ${sp.name} (${ch.done}/${ch.cost}).`, 'act'); return true; }
    u.channel = null;
    await this.resolveSpell(u, a.spell, ch);
    return true;
  }
  async resolveSpell(u, sid, ch) {
    const sp = SPELLS[sid]; const art = u.artRank(sp.art); const opts = ch.opts || {};
    let tids = ch.tids.slice();
    let targets = tids.map(id => this.units.find(x => x.uid === id)).filter(t => t && !t.out);
    const rng = sp.range(art) + (opts.range || 0) * 5;
    targets = targets.filter(t => this.dist(u, t) <= Math.max(1.5, rng));
    if (sp.self) targets = [u];
    if (!targets.length && sp.kind !== 'area') { this.log(`${u.name}’s ${sp.name} has no target in range and fizzles.`, 'warn'); return; }
    const castAdv = -(u.st.throat ? 1 : 0) - ((u.st.concussed || u.hasFx('bewildered')) ? 1 : 0) - u.injuryDice('cast') - (sp.disadv || 0) - (u.st.dazzled ? 2 : 0);
    if (sp.kind === 'missile') {
      const n = 1 + (opts.extra || 0);
      const dmgV = sp.dmg(u, art) + 3 * (opts.dmg3 || 0);
      for (let i = 0; i < n; i++) {
        const t = targets[i % targets.length]; if (!t || t.out) continue;
        const w = { spell: sid, name: sp.name, artV: art, dmgV, armour: sp.armour, fire: sp.fire, lightning: sp.lightning, chill: sp.chill, shieldOk: sp.shieldOk, rangeM: rng, magic: true, type: 'magic' };
        this.log(`${u.name} casts ${sp.name}${n > 1 ? ` (${i + 1}/${n})` : ''}.`, 'spell');
        await this.spellAttack(u, t, w, castAdv);
      }
      return;
    }
    if (sp.kind === 'buff') {
      const t = targets[0];
      const dur = sp.dur ? this.round + (typeof sp.dur === 'function' ? sp.dur(art) : sp.dur) : 0;
      if (sp.buff === 'sharp' || sp.buff === 'flame') {
        const widx = t.weapons.indexOf(t.meleeWeaponReady() || t.weapon); if (widx < 0) { this.log('No weapon to enchant.', 'warn'); return; }
        const val = sp.buff === 'sharp' ? 1 + (opts.more || 0) : 3;
        t.fx = t.fx.filter(f => f.kind !== sp.buff); t.fx.push({ kind: sp.buff, name: sp.name, val, widx, until: dur, mana: ch.cost, caster: u, art });
        this.log(`${u.name} casts ${sp.name} on ${t.name}’s ${t.weapons[widx].name} (+${val} damage).`, 'spell'); return;
      }
      if (sp.buff === 'acidWhip') {
        u.weapons.push({ key: 'acidwhip', name: 'Acid whip', base: 13 + u.int + art, mm: 0, skill: 'h1', noArmour: true, magic: true, type: 'acid' });
        u.ready = u.weapons.length - 1; u.fx.push({ kind: 'acidWhip', name: sp.name, until: dur, caster: u, mana: ch.cost, art });
        this.log(`${u.name} conjures a whip of acid (${13 + u.int + art} damage, ignores armour).`, 'spell'); return;
      }
      if (sp.buff === 'flicker') { u.fx = u.fx.filter(f => f.kind !== 'flicker'); u.fx.push({ kind: 'flicker', name: sp.name, val: u.int + art, until: this.round + art + 1, caster: u, mana: ch.cost, art }); this.log(`${u.name}’s image flickers and blurs (+${u.int + art} melee & missile defence).`, 'spell'); return; }
      if (sp.buff === 'fleet') { u.fx.push({ kind: 'fleet', name: sp.name, until: dur, caster: u, mana: ch.cost, art }); this.log(`${u.name} casts Fleet Foot — movement doubled.`, 'spell'); return; }
      if (sp.buff === 'arcaneShield') { t.fx = t.fx.filter(f => f.kind !== 'arcaneShield'); t.fx.push({ kind: 'arcaneShield', name: 'Arcane shield', val: u.skill('shielding'), caster: u, mana: 1, art }); this.log(`${u.name} wraps ${t === u ? 'themselves' : t.name} in an arcane shield (+${u.skill('shielding')} vs the next spell).`, 'spell'); return; }
    }
    if (sp.kind === 'heal' || sp.kind === 'staunch') {
      const t = targets[0]; const dc = (sp.kind === 'heal' ? 8 : 13) + 2 * t.healsToday;
      const r = roll3(castAdv); let tot = r.sum + u.int + art + u.skillFlat();
      this.log(`${u.name} casts ${sp.name} on ${t === u ? 'themselves' : t.name}: ${diceStr(r)} → ${tot} vs ${dc}`, 'spell');
      if (tot < dc + (sp.kind === 'heal' ? 4 : 0) && u.mana >= 2) { const yes = await this.ask(u, { type: 'boostHeal', total: tot, dc, add: u.int + art }); if (yes) { u.mana -= 2; tot += u.int + art; this.log(`  ${u.name} pours in 2 more mana → ${tot}`, 'spell'); } }
      t.healsToday++;
      if (sp.kind === 'heal') { const h = Math.max(0, Math.min(tot - dc, t.hpMax - t.hp)); t.hp += h; this.log(h > 0 ? `  ${t.name} recovers ${h} hp (${t.hp}/${t.hpMax}).` : '  The wounds resist the magic.', h ? 'good' : 'sys'); }
      else { if (tot >= dc) { delete t.st.bleeding; this.log(`  The bleeding stops.`, 'good'); } else this.log('  The bleeding continues.', 'sys'); }
      return;
    }
    if (sp.kind === 'area') {
      let victims;
      if (sp.self) victims = this.enemies(u).filter(t => this.dist(u, t) <= sp.radius(art));
      else { const c = ch.point || (targets[0] && targets[0].pos); if (!c) return; victims = this.units.filter(t => !t.out && t.placed && this.dist({ pos: c }, t) <= sp.radius(art) && (sp.enemiesOnly ? t.side !== u.side : true)); }
      this.log(`${u.name} casts ${sp.name}${victims.length ? '' : ' — but nobody is caught in it'}.`, 'spell');
      for (const t of victims) await this.mindEffect(u, t, sp, art, castAdv, ch);
      return;
    }
    if (sp.kind === 'mind') { for (const t of targets) await this.mindEffect(u, t, sp, art, castAdv, ch); }
  }
  async spellAttack(u, T, w, castAdv) {
    // missile-style spell: uses agility + art vs missile defence; reuse weapon attack flow
    const saved = u.st.hindered;
    if (castAdv) { u.advNext = u.advNext || []; u.advNext.push({ vs: T.uid, dice: castAdv, kind: 'ranged' }); }
    await this.attack(u, T, w, {});
    u.advNext = (u.advNext || []).filter(x => !(x.vs === T.uid && x.dice === castAdv && x.kind === 'ranged'));
  }
  async mindEffect(u, T, sp, art, castAdv, ch) {
    let adv = castAdv; const r = roll3(adv);
    let tot = r.sum + u.int + art + u.skillFlat();
    let def = T.magicDef() + (sp.resist ? T.trait(sp.resist) : 0);
    const shield = T.fx.find(f => f.kind === 'arcaneShield');
    if (shield) { def += shield.val; T.fx = T.fx.filter(f => f !== shield); }
    this.log(`${u.name} casts ${sp.name} at ${T.name}: ${diceStr(r)}+${u.int + art} = ${tot} vs magic defence ${def}${shield ? ' (arcane shield)' : ''}`, 'spell');
    // magical parry (once), then the caster may press with 2 mana, then a parry may still answer
    let parried = false;
    const mparry = async () => {
      if (parried) return;
      const helpers = [T, ...this.adjacentAllies(T).filter(a => a.ab.mysticBodyguard)].filter(a => a.skill('shielding') && a.mana >= 1 && a.canAct && !a.st.berserk);
      for (const h of helpers) {
        if (tot < def) break;
        const add = h.int + h.skill('shielding');
        const yes = await this.ask(T, { type: 'magicParry', helper: h, add, total: tot, def });
        if (yes) { h.mana -= 1; def += add; parried = true; this.log(`  ${h.name} makes a magical parry (+${add}) → ${def}`, 'def'); break; }
      }
    };
    await mparry();
    if (u.mana >= 2) {
      const cur = outcome(tot, def, r.kept); const add = u.int + art;
      if (cur !== 'crit') {
        const ans = await this.ask(u, { type: 'press', target: T, total: tot, def, kept: r.kept, outcome: cur, add, after: outcome(tot + add, def, r.kept), mana: true });
        if (ans) { u.mana -= 2; tot += add; this.log(`  ${u.name} presses the spell with 2 more mana (+${add}) → ${tot}`, 'spell'); await mparry(); }
      }
    }
    if (T.ab.construct && ['spook', 'unnervingAura', 'bewilder', 'callOfSlumber', 'foolsRushIn'].includes(Object.keys(SPELLS).find(k => SPELLS[k] === sp))) { this.log(`  ${T.name} is a construct and immune to enchantment.`, 'sys'); return; }
    let o = outcome(tot, def, r.kept);
    this.log(`  → ${OUT_NAME[o]} (${tot} vs ${def})`, isHit(o) ? 'hit' : o === 'balance' ? 'bal' : 'miss', { uid: T.uid, side: T.side, tag: isHit(o) ? 'Spell' : o === 'balance' ? 'Balance' : 'Resisted', h: `${u.name}’s ${sp.name} ${isHit(o) ? 'takes hold of' : o === 'balance' ? 'hangs in the balance on' : 'fails against'} ${T.name} — ${tot} vs ${def}`, float: isHit(o) ? sp.name : 'Resisted', bad: isHit(o) });
    await this.beat();
    if (o === 'balance') { const c = await this.ask(u, { type: 'balance', target: T, spell: true }); if (c === 'success') { await this.drawback(u, T, { mode: 'spell', fx: {} }); o = 'success'; } else { await this.benefit(u, T, { hit: false, mode: 'spell', fx: {} }); return; } }
    if (o === 'fumble') { await this.drawback(u, T, { mode: 'spell', fx: {} }); return; }
    if (!isHit(o)) return;
    const crit = o === 'crit'; const margin = tot - def;
    const sid = Object.keys(SPELLS).find(k => SPELLS[k] === sp);
    const dur = this.round + (sp.dur || 6);
    const addFx = (kind, extra = {}) => { T.fx = T.fx.filter(f => f.kind !== kind); T.fx.push(Object.assign({ kind, name: sp.name, until: dur, caster: u, mana: ch.cost, art, hostile: true }, extra)); };
    this._fxT = T;
    switch (sp.effect) {
      case 'earthbound': T.st.earthbound = { dc: 10 + u.int + art + 2 * ((ch.opts || {}).harder || 0) }; addFx('earthbound', { until: this.round + 6 }); this.log(`  ${T.name}’s feet are stuck fast to the ground.`, 'warn'); break;
      case 'dull': addFx('dull', { until: this.round + 60 }); this.log(`  ${T.name}’s blade is notched and corroded (−2 damage).`, 'warn'); break;
      case 'dropWeapon': if (T.weapon && T.weapon.metal && !T.st.disarmed) { T.st.disarmed = true; this.dropped.push({ u: T, pos: { ...T.pos } }); this.log(`  ${T.name} drops their scorching ${T.weapon.name}!`, 'warn'); } else this.log('  …but they hold nothing metal.', 'sys'); break;
      case 'stun1': T.st.stunned = (T.st.stunned || 0) + 2; this.log(`  Thunder stuns ${T.name} for a round.`, 'warn'); break;
      case 'chill': { const n = 3 + 2 * ((ch.opts || {}).more || 0) + (crit ? 3 : 0); T.stm -= n; this.log(`  A bitter wind drains ${n} stamina from ${T.name}.`, 'dmg'); if (T.stm < 0 && !T.ab.construct) { T.out = 'unconscious'; this.log(`  ${T.name} collapses from exhaustion.`, 'out'); } break; }
      case 'heavyEntangle': T.st.heavyEntangled = { dc: 10 + u.int + art }; addFx('shadow', { until: this.round + 6 }); this.log(`  ${T.name}’s own shadow seizes them — heavily entangled.`, 'warn'); break;
      case 'icy': T.st.prone = true; addFx('icy', { dc: 10 + u.int + art }); this.log(`  ${T.name}’s feet ice over and they crash down.`, 'warn'); break;
      case 'tremours': addFx('tremours', { val: 1 + Math.floor(margin / 3) }); this.log(`  ${T.name} trembles (−${1 + Math.floor(margin / 3)} agility).`, 'warn'); break;
      case 'weakness': addFx('weakness', { val: 1 + Math.floor(margin / 3) }); this.log(`  ${T.name} weakens (−${1 + Math.floor(margin / 3)} might).`, 'warn'); break;
      case 'illusoryWound': T.st.illusoryPending = true; addFx('illusion', { until: this.round + 6 }); this.log(`  The illusion takes hold of ${T.name}.`, 'warn'); break;
      case 'torrent': { const n = Math.max(1, Math.min(margin, 10 * art)); this.push(T, u, n); T.st.prone = true; if (crit) T.st.stunned = (T.st.stunned || 0) + art; this.log(`  A torrent hurls ${T.name} back ${n}m and off their feet${crit ? ', stunned' : ''}.`, 'warn'); break; }
      case 'slippery': addFx('slippery', { dc: 10 + u.int + art }); this.log(`  ${T.name}’s feet are coated in slime.`, 'warn'); break;
      case 'bewildered': addFx('bewildered'); this.log(`  ${T.name} is bewildered (−1 action per round).`, 'warn'); break;
      case 'asleep': T.st.asleep = true; this.log(`  ${T.name} slumps to the ground, asleep.`, 'warn'); break;
      case 'afraid': this.setFear(T, crit ? 3 : 2, u, 6); break;
      case 'onEdge': this.setFear(T, Math.max(T.fear(), crit ? 2 : 1), u, 6); break;
      case 'rash': addFx('rash', { until: this.round + 60 }); this.log(`  ${T.name} grows rash and heedless.`, 'warn'); break;
      case 'dazzled': T.st.dazzled = { until: this.round + 1 }; this.log(`  ${T.name} is dazzled.`, 'warn'); break;
    }
    this._fxT = null;
    await this.beat();
    await this.moraleHit(T);
  }
  async dispel(u, a) {
    const T = this.units.find(x => x.uid === a.tid); if (!T) return false;
    const f = T.fx.find(f => f.hostile && f.caster && f.caster.side !== u.side) || T.fx.find(f => f.caster && f.caster.side !== u.side);
    if (!f) return false;
    let ch = u.dispelling;
    if (!ch || ch.tid !== T.uid) ch = u.dispelling = { tid: T.uid, need: f.mana || 1, done: 0 };
    const put = Math.min(u.skill('dispelling'), ch.need - ch.done, u.mana); u.mana -= put; ch.done += put; this.spend(u, 1);
    if (ch.done < ch.need) { this.log(`${u.name} gathers mana to unravel ${f.name} (${ch.done}/${ch.need}).`, 'act'); return true; }
    u.dispelling = null;
    const r = roll3(0); const tot = r.sum + u.int + u.skill('dispelling'); const dc = 10 + f.caster.int + (f.art || 1);
    this.log(`${u.name} tries to dispel ${f.name} on ${T.name}: ${tot} vs ${dc}`, 'spell');
    if (tot >= dc) { T.fx = T.fx.filter(x => x !== f); ({ earthbound: () => delete T.st.earthbound, shadow: () => { delete T.st.heavyEntangled; delete T.st.entangled; } }[f.kind] || (() => 0))(); this.log(`  The spell unravels.`, 'good'); }
    else this.log('  The spell holds.', 'sys');
    return true;
  }
}

