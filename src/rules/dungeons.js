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
//   fallback?: roomId }                                             // where fleeing foes regroup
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
      ante: { name: 'The antechamber', pos: [2, 3], exits: ['gate', 'hall', 'niche'], terrain: 'barrow', text: 'Low walls carved with spirals. Two skeletal soldiers turn their empty skulls towards the light.', fight: { foes: [{ id: 'skeleton', n: 2 }], xp: 2 }, fallback: 'hall' },
      niche: { name: 'A robbed side tomb', pos: [3, 2], exits: ['ante'], terrain: 'barrow', safe: true, text: 'Grave robbers got here first — but not to everything. A cracked urn still rattles.', treasure: { silver: 12, potions: { heal: 1 }, text: 'Twelve tarnished silver pieces and a stoppered flask of Hesfanor in the urn.' } },
      hall: { name: 'The hall of bones', pos: [1, 2], exits: ['ante', 'crypt'], terrain: 'barrow', text: 'Long rows of alcoves, most of them empty. Their occupants are on their feet.', fight: { foes: [{ id: 'skeleton', per: 0.75, min: 2 }], xp: 3 }, alarm: { afterRounds: 4, to: 'crypt', foes: [{ id: 'skeleton', n: 1 }], text: 'The clatter carries down to the crypt — more of the dead stir.' } },
      crypt: { name: 'The crypt of the barrow-king', pos: [1, 1], exits: ['hall'], terrain: 'barrow', goal: true, text: 'An armoured figure sits upright on a stone bier, a sword across its knees. Pale light glints in its eye sockets as it rises.', fight: { foes: [{ id: 'wight', n: 1 }, { id: 'skeleton', per: 0.5, plus: -1, min: 0 }], xp: 4 }, treasure: { silver: 40, potions: { heal: 1, stamina: 1 }, text: 'Grave goods: forty silver in old coin, and two flasks the barrow-king will not be needing.' } },
    },
  },
  {
    id: 'shrine', name: 'Croak and Dagger: the road to the shrine', src: 'Croak and Dagger', difficulty: 'Hard',
    text: 'The Croakar raiders came from the marsh village beyond the reed beds. Follow the path to their shrine, deal with the shaman, and find out who has been arming them.',
    start: 'path', exits: ['path'], completeXP: 6,
    wander: { chance: 1, list: [{ text: 'A Croakar patrol splashes out of the reeds.', foes: [{ id: 'croakar', n: 2 }], terrain: 'marsh' }, { text: 'Something big moves in the shallows.', foes: [{ id: 'wampagator', n: 1, pos: 'water' }], map: 'lake' }] },
    rooms: {
      path: { name: 'The reed path', pos: [2, 5], exits: ['guard', 'side'], map: 'mantraps', text: 'A narrow path through head-high reeds. The front of the party blunders into spiked man-traps — and the trap-setters burst from the bushes.', fight: { foes: [{ id: 'croakar', per: 1, plus: -1, min: 1 }], morale: 'fanatic', trapped: true, xp: 4 }, fallback: 'guard' },
      side: { name: 'A hidden side path', pos: [3, 4], exits: ['path', 'hut'], terrain: 'marsh', safe: true, text: 'A half-sunk trail of logs, known only to eel-catchers. Quiet, and well away from the village gate. Someone dropped a satchel here.', treasure: { silver: 6, javelins: 2, text: 'A Croakar satchel: six silver and two good javelins.' } },
      guard: { name: 'The guard post', pos: [1, 4], exits: ['path', 'gate'], terrain: 'marsh', text: 'A stilted platform over the path. Two Croakar lounge on it, croaking a song.', fight: { foes: [{ id: 'croakar', n: 2 }], xp: 3 }, alarm: { afterRounds: 3, to: 'gate', foes: [{ id: 'croakar', n: 2 }], text: 'A conch shell booms from the guard post — the village is roused.' }, fallback: 'gate' },
      gate: { name: 'The village gate', pos: [1, 3], exits: ['guard', 'hut', 'longhouse'], map: 'village', text: 'A palisade of sharpened stakes around mud-and-reed huts. The gate is manned.', fight: { foes: [{ id: 'croakar', per: 0.75, min: 2 }, { id: 'croakar', n: 1, arrive: 3 }], morale: 'determined', xp: 5 }, fallback: 'longhouse' },
      hut: { name: 'The shaman’s hut', pos: [2, 2], exits: ['gate', 'side', 'pool'], terrain: 'hut', text: 'Bundles of dried eels and bird skulls hang from the rafters. The shaman beats his drum and the water in the jars begins to move.', fight: { foes: [{ id: 'shaman', n: 1 }, { id: 'croakar', n: 1 }], morale: 'determined', xp: 4 }, treasure: { silver: 15, potions: { stamina: 1 }, text: 'The shaman’s hoard: fifteen silver and a flask of Ospesmorine.' }, fallback: 'pool' },
      pool: { name: 'The eel pool shrine', pos: [3, 1], exits: ['hut', 'longhouse'], map: 'shrine', text: 'Ropes stretched over a black pool where eels writhe. Guards stand ready to feed it.', fight: { foes: [{ id: 'croakar', n: 2 }, { id: 'croakar', n: 1, arrive: 2 }], xp: 4 } },
      longhouse: { name: 'The chief’s longhouse', pos: [1, 1], exits: ['gate', 'pool'], terrain: 'hut', goal: true, text: 'The Croakar chief rises from a throne of driftwood, a well-made blade in each webbed hand. Beside him lies a sealed letter bearing Lord Maravaine’s mark.', fight: { foes: [{ id: 'croakarchief', n: 1 }, { id: 'croakar', n: 2 }], morale: 'determined', xp: 5 }, treasure: { silver: 45, potions: { heal: 1 }, text: 'The chief’s strongbox — forty-five silver, a healing potion, and Maravaine’s letter.' } },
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
