// Batch simulator: node tools/sim.js [scenario,...] [battles]
import { SCENARIOS } from '../src/rules/data.js';
import { runMany, PARTIES } from '../tests/helpers.js';
const ids = (process.argv[2] || SCENARIOS.filter(s => s.id !== 'custom').map(s => s.id).join(',')).split(',');
const n = +process.argv[3] || 40;
for (const id of ids) for (const [name, p] of Object.entries(PARTIES)) {
  const r = await runMany(id, p, n);
  console.log(id.padEnd(12), name.padEnd(16), `heroes ${r.A} foes ${r.B} draw ${r.D}`.padEnd(28), `rounds ${r.rounds.toFixed(1)}`);
}
