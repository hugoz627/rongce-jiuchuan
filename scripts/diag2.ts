import { createGame, generalsInCity, generalPower } from '../src/core/world';
import { advanceDay } from '../src/core/game';
import { autoResolve, armyOf } from '../src/core/campaign';
import { cityDefense } from '../src/core/ai';
const s = createGame(Number(process.env.SC ?? 0), 0, 'normal', Number(process.env.SEED ?? 1));
const buckets: Record<string, { n: number; win: number }> = {};
let sieges = 0, fields = 0;
for (let d = 0; d < 360 * Number(process.env.YEARS ?? 25); d++) {
  const r = advanceDay(s, true);
  for (const pb of r.pending) {
    if (pb.kind === 'siege') {
      const a = armyOf(s, pb.armyA)!;
      const force = a.generals.reduce((t, id) => t + generalPower(s, s.generals[id]!), 0);
      const c = s.cities[pb.cityId!]!;
      const def = cityDefense(s, c) * (1 + c.wall / 700) + 120;
      const ratio = force / def;
      const owner = c.owner;
      autoResolve(s, pb);
      const won = c.owner !== owner;
      const k = ratio < 0.8 ? '<0.8' : ratio < 1.1 ? '0.8-1.1' : ratio < 1.5 ? '1.1-1.5' : ratio < 2.2 ? '1.5-2.2' : '>2.2';
      (buckets[k] ??= { n: 0, win: 0 }).n++; if (won) buckets[k]!.win++;
      sieges++;
    } else { fields++; autoResolve(s, pb); }
  }
}
console.log({ sieges, fields }, Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, `${v.win}/${v.n}`])));
void generalsInCity;
