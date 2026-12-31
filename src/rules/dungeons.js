// ===== Dungeons: a map of rooms, each with its own battle map =====
// Dungeons are plain data (JSON-friendly) so they can be hand-written or produced by a generator.
//
// dungeon = { id, name, src, text, start, exits: [roomId] (where the company may leave),
//   wander: { chance: 1–6 on a d6 per turn, list: [ { text, foes:[FoeSpec], terrain } ] },
//   completeXP, rooms: { [id]: Room } }
// Room = { name, text, pos:[x,y] (layout on the dungeon map), exits:[roomId], terrain | map (scenario id),
//   fight?: { foes:[FoeSpec], morale, trapped, xp, text },
//   treasure?: { silver, potions:{heal,stamina}, javelins, text },
//   safe?: true (resting is quieter), goal?: true,
//   alarm?: { afterRounds, to: roomId, foes:[FoeSpec], text },   // raised by long or noisy fights
//   fallback?: roomId,                                              // where fleeing foes regroup
//   trap?, parley? (see challenges.js) }
// dungeon.doors?: [{ between:[a,b], name, hidden (target to find), lock }] — secret and locked ways between rooms
// FoeSpec = { id, n } | { id, per, plus, min, max } → count = clamp(round(per × party + plus), min, max)
//   optional: arrive (round), tac (tactics preset), pos ('water')
import { SCENARIOS } from './data.js';
import { mulberry32 } from './engine.js';

export function foeCount(spec, party) {
  if (spec.n != null) return spec.n;
  const v = Math.round((spec.per ?? 1) * party + (spec.plus ?? 0));
  return Math.max(spec.min ?? 1, Math.min(spec.max ?? 99, v));
}
export function expandFoes(specs, party) {
  const out = [];
  for (const s of specs || []) for (let i = 0; i < foeCount(s, party); i++) out.push({ id: s.id, arrive: s.arrive || 0, tac: s.tac, pos: s.pos });
  return out;
}

// ----- battle maps by terrain (26 × 16, heroes enter from the bottom edge) -----
const W = 26, H = 16;
export function generateMap(terrain, seed = 1) {
  const r = mulberry32(seed >>> 0); const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; };
  const blob = (cx, cy, rad, c, p = .75) => { for (let y = cy - rad; y <= cy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad && r() < p) set(x, y, c); };
  const keepClear = () => { for (const y of [0, 1, H - 2, H - 1]) for (let x = 6; x < W - 6; x++) if (g[y][x] === 'R' || g[y][x] === 'H' || g[y][x] === 'T') g[y][x] = '.'; for (let y = 2; y < H - 2; y++) for (let x = 11; x < 15; x++) if (g[y][x] === 'R' || g[y][x] === 'H') g[y][x] = '.'; };
  switch (terrain) {
    case 'cave': case 'barrow': {
      for (let y = 0; y < H; y++) { const wl = 1 + Math.floor(r() * 4), wr = 1 + Math.floor(r() * 4); for (let x = 0; x < wl; x++) set(x, y, 'R'); for (let x = W - wr; x < W; x++) set(x, y, 'R'); }
      for (let i = 0; i < 5; i++) blob(4 + Math.floor(r() * (W - 8)), 3 + Math.floor(r() * (H - 6)), 1 + Math.floor(r() * 2), 'R', .6);
      if (terrain === 'cave') for (let i = 0; i < 2; i++) blob(5 + Math.floor(r() * (W - 10)), 4 + Math.floor(r() * (H - 8)), 1, '~', .8);
      break;
    }
    case 'webs': {
      for (let y = 0; y < H; y++) { set(0, y, 'R'); set(W - 1, y, 'R'); }
      for (let i = 0; i < 6; i++) blob(3 + Math.floor(r() * (W - 6)), 2 + Math.floor(r() * (H - 5)), 1 + Math.floor(r() * 2), r() < .5 ? 'W' : 'w', .7);
      for (let i = 0; i < 4; i++) set(2 + Math.floor(r() * (W - 4)), 2 + Math.floor(r() * (H - 4)), 'R');
      break;
    }
    case 'marsh': {
      for (let i = 0; i < 7; i++) blob(Math.floor(r() * W), 2 + Math.floor(r() * (H - 4)), 1 + Math.floor(r() * 3), r() < .6 ? '~' : 'M', .8);
      for (let i = 0; i < 5; i++) set(Math.floor(r() * W), Math.floor(r() * H), 'T');
      break;
    }
    case 'village': {
      for (let i = 0; i < 6; i++) { const x = 2 + Math.floor(r() * (W - 6)), y = 1 + Math.floor(r() * (H - 5)); for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2 + Math.floor(r() * 2); dx++) set(x + dx, y + dy, 'H'); }
      for (let i = 0; i < 4; i++) set(Math.floor(r() * W), Math.floor(r() * H), 'T');
      break;
    }
    case 'hut': {
      for (let x = 0; x < W; x++) { set(x, 0, 'H'); } for (let y = 0; y < H; y++) { set(0, y, 'H'); set(W - 1, y, 'H'); }
      for (let i = 0; i < 4; i++) set(3 + Math.floor(r() * (W - 6)), 2 + Math.floor(r() * (H - 5)), 'R');
      break;
    }
    default: { // forest / path
      for (let i = 0; i < 26; i++) set(Math.floor(r() * W), Math.floor(r() * H), 'T');
      for (let i = 0; i < 3; i++) blob(Math.floor(r() * W), 3 + Math.floor(r() * (H - 6)), 1, 'M', .7);
    }
  }
  keepClear();
  return g.map(row => row.join(''));
}
export function roomMap(dungeon, roomId, room, seed) {
  if (room.map) { const sc = SCENARIOS.find(s => s.id === room.map); if (sc) return sc.map; }
  let h = 0; for (const ch of dungeon.id + roomId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return generateMap(room.terrain || 'forest', h ^ (seed || 0));
}

// ----- the dungeons -----
export const DUNGEONS = [
  {
    id: 'barrow', name: 'The barrow on Hob’s Hill', src: 'Introductory dungeon', difficulty: 'Gentle',
    text: 'Shepherds swear the old barrow on Hob’s Hill has been opened from the inside. Something walks the hill at night, and the dead do not keep still.',
    start: 'gate', exits: ['gate'], completeXP: 3,
    wander: { chance: 1, list: [{ text: 'Bones clatter out of the dark.', foes: [{ id: 'skeleton', n: 1 }], terrain: 'barrow' }, { text: 'A pair of dread hounds pads out of the twilight.', foes: [{ id: 'dreadhound', n: 2 }], terrain: 'forest' }] },
    rooms: {
      gate: { name: 'The barrow mouth', pos: [2, 4], exits: ['ante'], terrain: 'forest', safe: true, text: 'A dark stone doorway in the hillside, its capstone cracked. The grass is trampled flat, and the trail of something heavy leads inside.' },
      ante: { name: 'The antechamber', pos: [2, 3], exits: ['gate', 'hall', 'niche'], terrain: 'barrow', trap: { name: 'A tilting floor slab', hide: 4, spot: 13, disarm: 11, save: { attr: 'agility', skill: 'dodge', target: 14, dmg: 14, legOnly: true }, sprung: 'A floor slab tips under the leader — a pit full of old bones yawns below!' }, text: 'Low walls carved with spirals. Two skeletal soldiers turn their empty skulls towards the light.', fight: { foes: [{ id: 'skeleton', n: 2 }], xp: 2 }, fallback: 'hall' },
      niche: { name: 'A robbed side tomb', pos: [3, 2], exits: ['ante', 'crypt'], terrain: 'barrow', safe: true, text: 'Grave robbers got here first. A grey shape sits weeping on an empty bier — a woman, translucent, picking at the threads of a burial gown.', treasure: { hidden: 13, foundText: 'a loose stone behind the bier', silver: 12, potions: { heal: 1 }, text: 'Behind the stone: twelve tarnished silver pieces and a stoppered flask of Hesfanor.' },
        parley: { who: 'the grey lady', text: 'The ghost of a woman buried with the barrow-king. She does not attack — yet.', target: 13, likes: ['honest', 'modest'], dislikes: ['proud', 'bold'], read: 12, readText: 'She is lonely and grieving, and sick of boastful men with spades.', intimidate: false, deceive: { target: 15, adv: -1 }, success: { effect: 'reveal', reveal: { doors: [['niche', 'crypt']], treasure: 'niche' }, text: 'She smiles, at last, and points: behind the bier is the stone where her jewels were hidden — and a crawlway the builders left into the king’s crypt.' }, fail: { effect: 'alarm', text: 'She shrieks.', alarm: { to: 'crypt', foes: [{ id: 'skeleton', n: 1 }], text: 'Her wail rings through the barrow — in the crypt, something answers.' } } } },
      hall: { name: 'The hall of bones', pos: [1, 2], exits: ['ante', 'crypt'], terrain: 'barrow', text: 'Long rows of alcoves, most of them empty. Their occupants are on their feet.', fight: { foes: [{ id: 'skeleton', per: 0.75, min: 2 }], xp: 3 }, alarm: { afterRounds: 4, to: 'crypt', foes: [{ id: 'skeleton', n: 1 }], text: 'The clatter carries down to the crypt — more of the dead stir.' } },
      crypt: { name: 'The crypt of the barrow-king', pos: [1, 1], exits: ['hall', 'niche'], terrain: 'barrow', goal: true, text: 'An armoured figure sits upright on a stone bier, a sword across its knees. Pale light glints in its eye sockets as it rises.', fight: { foes: [{ id: 'wight', n: 1 }, { id: 'skeleton', per: 0.5, plus: -1, min: 0 }], xp: 4 }, treasure: { silver: 40, potions: { heal: 1, stamina: 1 }, lock: { name: 'The barrow-king’s iron-bound chest', target: 16, reroll: 1, force: { target: 16, noisy: true } }, text: 'Grave goods: forty silver in old coin, and two flasks the barrow-king will not be needing.' } },
    },
    doors: [
      { between: ['hall', 'crypt'], name: 'The crypt door, a great stone slab', lock: { name: 'The stone slab', pick: false, target: 13, force: { target: 13, noisy: true } } },
      { between: ['niche', 'crypt'], name: 'a crawlway behind the bier', hidden: 15 },
    ],
  },
  {
    id: 'shrine', name: 'Croak and Dagger: the road to the shrine', src: 'Croak and Dagger', difficulty: 'Hard',
    text: 'The Croakar raiders came from the marsh village beyond the reed beds. Follow the path to their shrine, deal with the shaman, and find out who has been arming them.',
    start: 'path', exits: ['path'], completeXP: 6,
    wander: { chance: 1, list: [{ text: 'A Croakar patrol splashes out of the reeds.', foes: [{ id: 'croakar', n: 2 }], terrain: 'marsh' }, { text: 'Something big moves in the shallows.', foes: [{ id: 'wampagator', n: 1, pos: 'water' }], map: 'lake' }] },
    rooms: {
      path: { name: 'The reed path', pos: [2, 5], exits: ['guard', 'side'], map: 'mantraps', text: 'A narrow path through head-high reeds. It is very quiet — too quiet — and the bushes on either side are thick enough to hide anything.', trap: { name: 'Two lines of spiked man-traps', battle: true, hide: 3, spot: 13, sprung: 'Iron jaws snap shut on a leg — and the trap-setters burst from the bushes!' }, fight: { foes: [{ id: 'croakar', per: 1, plus: -1, min: 1 }], morale: 'fanatic', trapped: true, alert: true, xp: 4, text: 'The trap-setters are lying in wait.' }, fallback: 'guard' },
      side: { name: 'A hidden side path', pos: [3, 4], exits: ['path', 'hut'], terrain: 'marsh', safe: true, text: 'A half-sunk trail of logs, known only to eel-catchers. Quiet, and well away from the village gate. Someone dropped a satchel here.', treasure: { silver: 6, javelins: 2, text: 'A Croakar satchel: six silver and two good javelins.' } },
      guard: { name: 'The guard post', pos: [1, 4], exits: ['path', 'gate'], terrain: 'marsh', text: 'A stilted platform over the path. Two Croakar lounge on it, croaking a song.', fight: { foes: [{ id: 'croakar', n: 2 }], xp: 3, stealthAdv: 1 },
        parley: { who: 'the guards', text: 'They haven’t raised the alarm yet. You could try talking.', target: 14, likes: ['proud', 'forgiving'], dislikes: ['modest', 'vengeful'], read: 12, readText: 'Proud warriors, quick to take offence but slow to hold a grudge.', bribe: 10, deceive: { target: 13 }, success: { effect: 'pass', text: 'They wave you on towards the village, croaking amongst themselves.' }, intimidated: 'They snatch up their javelins and bolt for the village gate.', intimidateEffect: 'flee', fail: { effect: 'fight', text: 'Javelins come up — they’ve heard enough.' } },
        alarm: { afterRounds: 3, to: 'gate', foes: [{ id: 'croakar', n: 2 }], text: 'A conch shell booms from the guard post — the village is roused.' }, fallback: 'gate' },
      gate: { name: 'The village gate', pos: [1, 3], exits: ['guard', 'hut', 'longhouse'], map: 'village', text: 'A palisade of sharpened stakes around mud-and-reed huts. The gate is manned.', fight: { foes: [{ id: 'croakar', per: 0.75, min: 2 }, { id: 'croakar', n: 1, arrive: 3 }], morale: 'determined', xp: 5 }, fallback: 'longhouse',
        parley: { who: 'the gate wardens', text: 'You could demand to speak with their chief.', target: 15, likes: ['proud', 'forgiving'], dislikes: ['modest', 'vengeful'], read: 12, readText: 'They are proud of their village and of their chief’s new human friends.', bribe: 15, deceive: { target: 15, adv: -1 }, success: { effect: 'pass', text: 'Grudgingly, the wardens step aside and point you to the chief’s longhouse.' }, fail: { effect: 'fight', text: 'The gate slams — and the wardens come over the palisade.' } } },
      hut: { name: 'The shaman’s hut', pos: [2, 2], exits: ['gate', 'side', 'pool'], terrain: 'hut', text: 'Bundles of dried eels and bird skulls hang from the rafters. The shaman beats his drum and the water in the jars begins to move.', fight: { foes: [{ id: 'shaman', n: 1 }, { id: 'croakar', n: 1 }], morale: 'determined', xp: 4 }, treasure: { silver: 15, potions: { stamina: 1 }, lock: { name: 'A crude padlock on the shaman’s chest', target: 14, force: { target: 13, noisy: true } }, text: 'The shaman’s hoard: fifteen silver and a flask of Ospesmorine.' }, fallback: 'pool' },
      pool: { name: 'The eel pool shrine', pos: [3, 1], exits: ['hut', 'longhouse'], map: 'shrine', trap: { name: 'A rope lasso hidden in the mud', hide: 3, spot: 13, disarm: 8, save: { attr: 'might', skill: 'athletics', target: 15, dmg: 16 }, sprung: 'A noose whips tight around an ankle and a weighted rope drags towards the eel pool!' }, text: 'Ropes stretched over a black pool where eels writhe. Guards stand ready to feed it.', fight: { foes: [{ id: 'croakar', n: 2 }, { id: 'croakar', n: 1, arrive: 2 }], xp: 4 } },
      longhouse: { name: 'The chief’s longhouse', pos: [1, 1], exits: ['gate', 'pool'], terrain: 'hut', goal: true, text: 'The Croakar chief rises from a throne of driftwood, a well-made blade in each webbed hand. Beside him lies a sealed letter bearing Lord Maravaine’s mark.', fight: { foes: [{ id: 'croakarchief', n: 1 }, { id: 'croakar', n: 2 }], morale: 'determined', xp: 5 },
        parley: { who: 'the chief', text: 'He challenges you: why have you come, and what do you seek?', target: 16, likes: ['proud', 'forgiving'], dislikes: ['modest', 'vengeful'], read: 12, readText: 'He is vain about his new swords and his alliance, but he forgives easily and loves a bold boast.', patience: 1, intimidate: { target: 15 }, deceive: { target: 17 }, success: { effect: 'goal', noLoot: true, text: 'The chief tosses Maravaine’s letter at your feet and swears his warriors will raid no more — this season.' }, fail: { effect: 'fight', text: '“Enough!” He draws both blades.' } }, treasure: { silver: 45, potions: { heal: 1 }, text: 'The chief’s strongbox — forty-five silver, a healing potion, and Maravaine’s letter.' } },
    },
  },
];

export function newExpedition(d) { return { dungeon: d.id, room: d.start, visited: [d.start], cleared: [], looted: [], adds: {}, alarms: [], time: 0, done: false }; }
// foes currently in a room: its own fight (unless cleared) plus any reinforcements that arrived
export function roomFoes(d, x, roomId, party) {
  const room = d.rooms[roomId]; const list = [];
  if (room.fight && !x.cleared.includes(roomId)) list.push(...expandFoes(room.fight.foes, party));
  if (x.adds[roomId]) list.push(...x.adds[roomId].map(f => ({ ...f, arrive: 0 })));
  return list;
}
export function wanderCheck(d, rnd) { const w = d.wander; if (!w) return null; const roll = 1 + Math.floor(rnd() * 6); if (roll > (w.chance || 1)) return null; return w.list[Math.floor(rnd() * w.list.length)]; }
