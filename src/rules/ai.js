import { SPELLS } from './data.js';
import { RNG, pick, shuffle, outcome, isHit } from './engine.js';

// ---------- AI controller ----------
// Tactics decide HOW a creature spends stamina and actions (its flavour, as a GM would play it); roles decide what it does.
export const AI = {
  async decide(b, u, req) { return AI[req.type] ? AI[req.type](b, u, req) : null; },
  sometimes(u) { return u.stm > u.stmMax / 2; },
  turn(b, u, req) {
    const L = b.available(u); const has = a => L.find(x => x.act === a); const tac = u.tac;
    const enemies = b.enemies(u); if (!enemies.length) return { act: 'end' };
    const near = [...enemies].sort((a, c) => b.dist(u, a) - b.dist(u, c));
    const adj = b.adjacentEnemies(u);
    if (u.acts <= 0) { const t = adj[0]; return t && has('extra') && this.wantsExtra(b, u, t) ? { act: 'extra', free: true } : { act: 'end' }; }
    if (u.morState === 'fleeing' || u.st.frightened) {
      if (u.st.prone) return { act: 'stand' };
      if (has('breakFree')) return { act: 'breakFree' };
      const tgt = this.retreatCell(b, u, u.st.frightened && u.st.frightened.src || near[0]);
      if (tgt && has('move')) return { act: 'move', x: tgt.x, y: tgt.y };
      if (has('manDef') && !(u.defMan || []).length) return { act: 'manDef', tid: adj[0] ? adj[0].uid : null };
      return { act: 'end' };
    }
    if (has('climb')) return { act: 'climb' };
    if (u.st.prone && has('stand')) return { act: 'stand' };
    if (u.st.trapped || u.st.heavyEntangled) { if (!adj.length || u.st.heavyEntangled) return { act: 'breakFree' }; }
    if (u.st.earthbound && !adj.length && u.stm >= 2 && !this.hasRanged(u)) return { act: 'breakEarth' };
    if (has('berserk') && near[0] && b.dist(u, near[0]) <= 8 && (tac.opener !== 'intimidate' || b.round >= 3)) return { act: 'berserk', free: true };
    const wake = L.find(x => x.act === 'wake'); if (wake) return wake;
    if (u.st.disarmed && has('recover')) { const d = b.dropped.find(x => x.u === u); if (d && b.dist(u, d) <= 1) return { act: 'recover' }; const alt = u.weapons.findIndex((w, i) => i !== u.ready && !w.offhand && !w.range); if (alt >= 0) return { act: 'ready', idx: alt }; }
    if (u.potions.heal > 0 && u.hp <= u.hpMax * 0.4 && !adj.length) return { act: 'potion', kind: 'heal' };
    if (u.potions.stamina > 0 && u.stm <= 2 && !adj.length) return { act: 'potion', kind: 'stamina' };
    if (u.channel && u.canCast()) return { act: 'cast', spell: u.channel.spell };
    // openers (first-round habits from the stat block)
    if (tac.opener === 'inspire' && has('inspire') && u.inspireCount < 2 && b.allies(u).some(a => b.dist(u, a) <= 15)) return { act: 'inspire' };
    if (tac.opener === 'intimidate' && has('intimidate') && b.round <= 2) { const t = near.find(e => b.dist(u, e) <= 15 && e.fear() < 2 && !e.ab.construct && !(u.intimidatedBy[e.uid])); if (t) return { act: 'intimidate', tid: t.uid }; }
    const sp = this.chooseSpell(b, u); if (sp) return sp;
    if (u.ai === 'leader' && has('inspire') && u.inspireCount < 1 && b.allies(u).filter(a => b.dist(u, a) <= 15).length >= 2) return { act: 'inspire' };
    const half = u.morState === 'halfHearted';
    const target = this.pickTarget(b, u, near);
    if (!target) return { act: 'end' };
    const d = b.dist(u, target); const w = u.weapon;
    const rangedIdx = u.weapons.findIndex(x => x.range && x.ammo > 0 && !x.offhand);
    const meleeIdx = u.weapons.findIndex(x => !x.range && !x.thrownOnly && !x.offhand);
    const prefersRanged = ['archer', 'skirmisher', 'caster', 'support'].includes(u.ai) || (tac.opener === 'javelins' || tac.opener === 'rocks');
    if (adj.length) {
      const t = adj.includes(target) ? target : this.pickTarget(b, u, adj);
      if (w && ((w.range && !w.thrown) || w.thrownOnly) && meleeIdx >= 0) return { act: 'ready', idx: meleeIdx };
      if (has('offhand')) return { act: 'offhand', tid: t.uid, free: true, wild: this.wild(u) };
      if (has('doom') && tac.doom && adj.length >= 2 && !u.st.doom && u.acts >= 2) return { act: 'doom' };
      const hasAdv = (u.advNext || []).some(x => x.vs === t.uid && x.kind === 'melee');
      const hasDef = (u.defMan || []).length > 0;
      let man = tac.man;
      if (man === 'flank') man = (b.adjacentAllies(t).length === 0 && !b.distracted(t, u)) ? 'def' : 'off';
      if (half) man = 'def';
      if (u.acts >= 2 && !u.attackedThisTurn) {
        if (man === 'off' && !hasAdv) return { act: 'manOff', tid: t.uid };
        if (man === 'def' && !hasDef) return { act: 'manDef', tid: t.uid };
      }
      if (has('attack')) return { act: 'attack', tid: t.uid, wild: this.wild(u) };
      return { act: 'end' };
    }
    if (half) { const allyCloser = b.allies(u).some(a => b.dist(a, target) < d); if (!allyCloser) { if (has('attack') && w && w.range && d <= w.range[1]) return { act: 'attack', tid: target.uid }; return has('manDef') && !(u.defMan || []).length ? { act: 'manDef', tid: null } : { act: 'end' }; } }
    if (rangedIdx >= 0 && (prefersRanged || d > u.moveDist() * 2) && !(tac.opener === 'intimidate' && u.def.id === 'croakarchief' && b.round > 2 && d <= u.moveDist() + 1)) {
      const rw = u.weapons[rangedIdx];
      if (u.ready !== rangedIdx && d > 2) return { act: 'ready', idx: rangedIdx };
      if (u.ready === rangedIdx) {
        if (rw.reload && !u.loaded) return { act: 'reload' };
        if (d <= rw.range[1]) {
          const aimed = (u.advNext || []).some(x => x.kind === 'ranged');
          if (u.ai === 'archer' && !aimed && u.acts >= 2 && (d > rw.range[0] || RNG.f() < .5)) return { act: 'aim' };
          return { act: 'attack', tid: target.uid };
        }
      }
    }
    if (w && w.range && !w.thrown && d <= 2 && meleeIdx >= 0 && u.ready !== meleeIdx) return { act: 'ready', idx: meleeIdx };
    if (w && w.thrownOnly && meleeIdx >= 0 && (d <= 2 || !prefersRanged)) return { act: 'ready', idx: meleeIdx };
    if (!has('move')) return has('breakFree') ? { act: 'breakFree' } : { act: 'end' };
    const charger = tac.opener === 'charge' || tac.extra === true || tac.might === true || u.ai === 'aggressive';
    if (has('charge') && d <= u.moveDist() + 1 && d > 1 && charger && !(w && w.range)) return { act: 'charge', tid: target.uid };
    const cell = this.approachCell(b, u, target);
    if (cell) return { act: 'move', x: cell.x, y: cell.y };
    return { act: 'end' };
  },
  wild(u) { const w = u.tac.wild; return w === 'always' || (w === 'hurt' && u.hp < u.hpMax); },
  wantsExtra(b, u, t) {
    const e = u.tac.extra; if (!e || !u.offenceStm(2)) return false;
    if (e === 'water') return b.inWater(t);
    if (e === 'sometimes') return this.sometimes(u);
    return true;
  },
  hasRanged(u) { return u.weapons.some(w => w.range && w.ammo > 0) || u.spells.some(s => SPELLS[s].kind === 'missile'); },
  pickTarget(b, u, list) {
    if (!list.length) return null;
    const f = u.focus && list.find(x => x.uid === u.focus && b.dist(u, x) <= 1);
    if (f) return f;
    const fearful = u.def.id === 'dreadhound';
    const score = e => b.dist(u, e) * 2 - (e.hpMax - e.hp) / 4 - (e.st.prone ? 2 : 0) - (e.st.entangled || e.st.heavyEntangled ? (u.ab.webwalker ? 6 : 2) : 0) - (fearful && e.fear() ? 6 : 0) - (u.ab.aquatic && b.inWater(e) ? 6 : 0) + (u.st.afraid && u.st.afraid.src === e ? 50 : 0) - (u.def.id === 'turulf' ? (e.hpMax + e.armour) / 6 : 0) + RNG.f();
    return [...list].sort((a, c) => score(a) - score(c))[0];
  },
  approachCell(b, u, t) {
    const res = b.reach(u, u.moveDist()); let best = null, bd = Infinity;
    for (const v of res.values()) {
      if (v.occupied) continue; const t2 = b.terr(v.x, v.y);
      if ((t2 === 'P' || t2 === 'W' || t2 === 'w') && !u.ab.webwalker && !(t2 === 'P' && u.ab.aquatic)) continue;
      if (u.st.afraid && u.st.afraid.src && b.dist(v, u.st.afraid.src) < b.dist(u, u.st.afraid.src)) continue;
      const dd = b.dist(v, t) + v.c * 0.01; if (dd < bd) { bd = dd; best = v; }
    }
    if (best && best.x === u.pos.x && best.y === u.pos.y) return null;
    return best;
  },
  retreatCell(b, u, src) {
    const res = b.reach(u, u.moveDist()); let best = null, bs = -Infinity;
    const edgeY = u.side === 'A' ? b.H - 1 : 0;
    for (const v of res.values()) { if (v.occupied) continue; if (b.terr(v.x, v.y) === 'P') continue; const s = (src ? b.dist(v, src) : 0) - Math.abs(v.y - edgeY) * (u.morState === 'fleeing' ? 2 : .2); if (s > bs) { bs = s; best = v; } }
    if (best && best.x === u.pos.x && best.y === u.pos.y) return null;
    return best;
  },
  chooseSpell(b, u) {
    if (!u.canCast() || u.mana <= 0) return null;
    const enemies = b.enemies(u), allies = [u, ...b.allies(u)];
    const opts = []; const tac = u.tac;
    const art = s => u.artRank(SPELLS[s].art);
    const casterRole = ['caster', 'support'].includes(u.ai);
    for (const s of u.spells) {
      const sp = SPELLS[s]; if (sp.kind === 'react') continue; if (u.mana < sp.cost) continue; const a = art(s); if (a <= 0) continue;
      const rng = sp.range(a);
      if (sp.kind === 'heal') { const t = allies.filter(x => x.hp <= x.hpMax * .5 && b.dist(u, x) <= 1.5).sort((x, y) => x.hp / x.hpMax - y.hp / y.hpMax)[0]; if (t) opts.push({ s, tid: t.uid, score: 9 }); continue; }
      if (sp.kind === 'staunch') { const t = allies.find(x => x.st.bleeding && b.dist(u, x) <= 1.5); if (t) opts.push({ s, tid: t.uid, score: 8 }); continue; }
      if (sp.kind === 'buff') {
        if (sp.buff === 'flame' || sp.buff === 'sharp') { const t = allies.filter(x => b.dist(u, x) <= 1.5 && x.meleeWeaponReady() && !x.fx.some(f => f.kind === sp.buff) && (sp.buff !== 'sharp' || x.meleeWeaponReady().metal) && (x !== u || !casterRole)).sort((x, y) => y.might - x.might)[0]; if (t && b.round <= 3) opts.push({ s, tid: t.uid, score: sp.buff === 'flame' ? 5 : 3 }); continue; }
        if (sp.buff === 'arcaneShield') { const casters = enemies.filter(e => e.spells.length && e.mana > 0 && e.spells.some(x => SPELLS[x].kind !== 'react')); if (casters.length && !u.fx.some(f => f.kind === 'arcaneShield') && b.round <= 3) opts.push({ s, tid: u.uid, score: 3 }); continue; }
        if (sp.buff === 'flicker') { if (b.adjacentEnemies(u).length && !u.hasFx('flicker')) opts.push({ s, tid: u.uid, score: 6 }); continue; }
        if (sp.buff === 'acidWhip') { if (!u.hasFx('acidWhip') && enemies.some(e => b.dist(u, e) <= 6)) opts.push({ s, tid: u.uid, score: b.adjacentEnemies(u).length ? 6 : 3 }); continue; }
        continue;
      }
      const inR = enemies.filter(e => b.dist(u, e) <= Math.max(1, rng));
      if (sp.kind === 'area') {
        if (sp.self) { const n = enemies.filter(e => b.dist(u, e) <= sp.radius(a)).length; if (n >= 2 && b.round <= 4) opts.push({ s, score: 2 + n }); continue; }
        let best = null; for (const e of enemies.filter(e => b.dist(u, e) <= rng)) { const caught = b.units.filter(x => !x.out && x.placed && b.dist(x, e) <= sp.radius(a)); const n = caught.filter(x => x.side !== u.side).length - 2 * caught.filter(x => x.side === u.side).length; if (n > 0 && (!best || n > best.n)) best = { n, e }; }
        if (best) opts.push({ s, tid: best.e.uid, point: { ...best.e.pos }, score: 2 + best.n }); continue;
      }
      if (!inR.length) continue;
      let t = AI.pickTarget(b, u, inR);
      if (sp.kind === 'missile') {
        if (s === 'stoneDiscus' && u.def.id === 'turulf') { const shooter = inR.find(e => e.weapon && e.weapon.range || e.spells.some(x => SPELLS[x].kind === 'missile')); if (!shooter) continue; t = shooter; }
        const exp = sp.dmg(u, a) - (t.soakMod(sp.armour, true) + 10.5); const eo = sp.opts && sp.opts.find(o => o.id === 'extra'); const extra = Math.min(eo ? eo.max : 0, Math.max(0, u.mana - sp.cost - 2), Math.max(0, u.channelRate(sp.art) - sp.cost));
        opts.push({ s, tid: t.uid, tids: Array(1 + extra).fill(t.uid), opts: { extra }, score: 4 + exp / 3 + extra }); continue;
      }
      if (s === 'earthbind' && u.def.id === 'turulf') { const others = inR.filter(e => e !== AI.pickTarget(b, u, enemies) && !e.st.earthbound); if (others.length && b.round <= 3) { t = others[0]; opts.push({ s, tid: t.uid, score: 7 }); } continue; }
      if (s === 'spook' && tac.opener === 'spook') { const tt = inR.find(e => e.fear() < 2); if (tt) opts.push({ s, tid: tt.uid, score: 7 }); continue; }
      const md = t.magicDef() + (sp.resist ? t.trait(sp.resist) : 0); const chance = (u.int + a + 10.5) - md;
      let val = { earthbound: b.dist(u, t) > 1 ? 3 : 1, dull: 1, dropWeapon: t.weapon && t.weapon.metal && !t.st.disarmed ? 4 : 0, stun1: 4, chill: t.stm > 3 ? 3 : 1, heavyEntangle: t.st.heavyEntangled ? 0 : 5, icy: t.st.prone ? 0 : 3, tremours: t.hasFx('tremours') ? 0 : 3, weakness: t.hasFx('weakness') ? 0 : 3, illusoryWound: 2, torrent: (b.units.some(x => b.terr(x.pos.x, x.pos.y) === 'P') || b.map.some(r => r.includes('P'))) ? 6 : 3, slippery: t.hasFx('slippery') ? 0 : 4, bewildered: t.hasFx('bewildered') ? 0 : 5, asleep: 3, afraid: t.fear() >= 2 || t.ab.construct ? 0 : 4, rash: 0, onEdge: 1 }[sp.effect] || 0;
      if (t.ab.construct && sp.art === 'enchantment') val = 0;
      if (val) opts.push({ s, tid: t.uid, score: val + chance / 2 - sp.cost * .5 });
    }
    if (!opts.length) return null;
    opts.sort((a, c) => c.score - a.score);
    const o = opts[0];
    if (o.score < 2.5 && !casterRole) return null;
    if (o.score < 1.5) return null;
    if (b.adjacentEnemies(u).length && !casterRole && SPELLS[o.s].kind !== 'buff') return null;
    return { act: 'cast', spell: o.s, tid: o.tid, tids: o.tids, opts: o.opts, point: o.point };
  },
  defend(b, T, req) {
    const { total, def, kept, options } = req; const cur = outcome(total, def, kept);
    const kindOf = o => o.kind === 'spell' ? 'ward' : o.kind;
    const ok = options.filter(o => { const free = !o.cost && !o.mana; if (free) return true; if (!o.who.tac.def.includes(kindOf(o))) return false; if (o.mana) return o.who.mana >= o.mana; return o.who.stm >= o.cost; });
    const adjFoes = b.adjacentEnemies(T).length;
    const price = set => set.reduce((s, o) => s + o.cost + (o.mana || 0) * 1.5 + (o.dirt ? (adjFoes ? 5 : -0.5) : 0), 0);
    const affordable = set => { const need = {}; for (const o of set) { const k = o.who.uid; need[k] = need[k] || { u: o.who, s: 0, m: 0 }; need[k].s += o.cost; need[k].m += o.mana || 0; } return Object.values(need).every(n => n.u.stm >= n.s && n.u.mana >= n.m); };
    if (cur === 'fail' || cur === 'fumble') { const free = ok.find(o => !o.cost && !o.mana && cur !== 'fumble' && outcome(total, def + o.add, kept) === 'fumble'); return free ? [free.id] : []; }
    let best = null;
    for (let m = 1; m < (1 << ok.length); m++) {
      const set = ok.filter((_, i) => m & (1 << i)); if (!affordable(set)) continue;
      const n = outcome(total, def + set.reduce((s, o) => s + o.add, 0), kept);
      if ((n === 'fail' || n === 'fumble') && (!best || price(set) < price(best) || (price(set) === price(best) && set.length < best.length))) best = set;
    }
    if (best) return best.map(o => o.id);
    const free = ok.filter(o => !o.cost && !o.mana); if (free.length) return free.map(o => o.id);
    if (cur === 'crit') { const o = [...ok].sort((x, y) => price([x]) - price([y])).find(o => outcome(total, def + o.add, kept) !== 'crit'); if (o) return [o.id]; }
    return [];
  },
  press(b, u, req) {
    if (req.mana) return u.mana >= 3 && !isHit(req.outcome) && isHit(req.after);
    const p = u.tac.press; if (!p || p === 'never' || !u.offenceStm(2)) return false;
    const now = req.outcome, then = req.after;
    if (!isHit(now) && isHit(then)) return true;
    if (p === 'crit' && now !== 'crit' && then === 'crit') return true;
    return false;
  },
  strike(b, u, req) {
    const t = u.tac; const res = { might: false, skill: false };
    const want = f => f === true || (f === 'sometimes' && AI.sometimes(u));
    let budget = u.stm - Math.min(u.reserve(), 99);
    if (u.morState === 'halfHearted') return res;
    if (want(t.might) && req.mightAdd > 0 && budget >= 2) { res.might = true; budget -= 2; }
    if (want(t.skill) && req.skillAdd > 0 && budget >= 2) res.skill = true;
    return res;
  },
  balance(b, u, req) { return 'success'; },
  benefit(b, u, req) {
    const L = req.list.map(x => x.id); const T = req.target;
    const order = req.hit ? (T.armour >= 5 ? ['bypassArmour', 'moreDamage', 'tripProne', 'chooseDamage', 'feint'] : ['moreDamage', 'tripProne', 'bypassArmour', 'chooseDamage', 'feint']) : ['momentum', 'goodPosition', 'feint', 'hinder', 'invigorated'];
    if (!u.pc) shuffle(order); // a GM picks loosely for NPCs
    return order.find(x => L.includes(x)) || L[0];
  },
  drawback(b, u, req) {
    const L = req.list.map(x => x.id);
    if (!u.pc) return pick(L);
    const order = ['glancing', u.stm >= 5 ? 'effort' : 'opening', 'allyWay', 'opening', 'pushed', 'effort', 'prone', 'drop', 'freeAttack'];
    return order.find(x => L.includes(x)) || L[0];
  },
  allocate(b, T, req) {
    const { short, options, victim, byAttacker } = req;
    if (!victim.pc || byAttacker) {
      const out = []; let rest = short;
      if (!byAttacker && victim.tac.soak && victim.stm >= 2 && options.find(e => e.id === 'winded')) { const n = Math.min(3, rest, Math.floor(victim.stm / 2)); out.push({ id: 'winded', n }); rest -= n; }
      const k = byAttacker ? 2 : Math.floor(RNG.f() * 3);
      const sane = options.filter(e => e.id !== 'beheaded' && e.cost >= 1 && !(byAttacker && ['baleful', 'scar', 'equipDamaged', 'armourDamaged', 'winded'].includes(e.id)));
      while (out.length < Math.min(2, k + (out.length ? 1 : 0))) {
        let c = sane.filter(e => e.cost <= rest && !out.some(o => o.id === e.id));
        if (byAttacker) c = c.sort((a, z) => z.cost - a.cost).slice(0, 4);
        if (!c.length) break; const e = pick(c); out.push({ id: e.id, n: 1 }); rest -= e.cost;
      }
      return out;
    }
    let rest = short; const out = [];
    const avail = id => options.find(e => e.id === id);
    const hp = victim.hp;
    if (rest <= Math.max(3, hp * 0.3) && rest < hp) return [];
    const take = (id, n = 1) => { const e = avail(id); if (!e || out.length >= 2 || out.some(o => o.id === id)) return; n = Math.min(n, e.stack || 1, Math.floor(rest / e.cost)); if (n < 1) return; out.push({ id, n }); rest -= e.cost * n; };
    const deadly = () => rest >= hp;
    if (deadly()) { for (const id of ['legBroken', 'armBroken', 'ko', 'legWound', 'armWound', 'concussed', 'scar']) { if (!deadly()) break; if (id === 'ko' && rest - 8 >= hp) continue; take(id); } }
    for (const id of ['baleful', 'scar', 'equipDamaged']) { if (rest <= hp * 0.3 && !deadly()) break; take(id, 3); }
    if (deadly()) take('armourDamaged', 3);
    return out;
  },
  magicParry(b, T, req) { return req.helper.mana >= 2 || !['caster', 'support'].includes(req.helper.ai); },
  boostHeal(b, u, req) { return req.total < req.dc + 3 && u.mana >= 4; },
};


