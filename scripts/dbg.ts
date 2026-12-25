import { createGame } from '../src/core/world';
import { advanceDay } from '../src/core/game';
import { autoResolve, armyPos } from '../src/core/campaign';
const s = createGame(0, 0, 'normal', 1);
let n = 0;
for (let d = 0; d < 360 * 6 && n < 40; d++) {
  const r = advanceDay(s, true);
  for (const pb of r.pending) {
    const a = s.armies.find((x) => x.id === pb.armyA); const b = pb.armyB ? s.armies.find((x) => x.id === pb.armyB) : null;
    const before = s.stats.battles;
    const out = autoResolve(s, pb);
    if (s.stats.battles > before && s.year - s.startYear >= 3) {
      n++;
      console.log(s.year, s.month, s.day, pb.kind, 'A', a && [a.faction, a.generals.length, a.path.join('>'), a.seg, a.t.toFixed(2)], 'B', b && [b.faction, b.path.join('>'), b.seg], out[0]?.slice(0, 50), armyPos(a ?? b!));
    }
  }
}
