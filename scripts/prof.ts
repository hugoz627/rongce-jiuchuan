import { createGame } from '../src/core/world';
import { advanceDay } from '../src/core/game';
import { autoResolve } from '../src/core/campaign';
const s = createGame(0, 0, 'normal', 1);
let tb = 0, tm = 0, td = 0;
for (let d = 0; d < 3600; d++) {
  const t0 = performance.now();
  const r = advanceDay(s, true);
  const t1 = performance.now();
  if (r.newMonth) tm += t1 - t0; else td += t1 - t0;
  for (const pb of r.pending) autoResolve(s, pb);
  tb += performance.now() - t1;
}
console.log({ monthly: tm | 0, daily: td | 0, battles: tb | 0, nb: s.stats.battles });
