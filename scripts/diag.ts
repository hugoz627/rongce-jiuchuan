import { createGame } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { FACTIONS } from '../src/data/factions';
const sc = Number(process.env.SC ?? 0);
const s = createGame(sc, 0, 'normal', Number(process.env.SEED ?? 1));
for (let d = 0; d < 360 * Number(process.env.YEARS ?? 20); d++) {
  const r = advanceDay(s, true);
  if (r.pending.length) resolveAllAuto(s, r.pending);
  if (r.newMonth && s.month === 1 && (s.year - s.startYear) % Number(process.env.EVERY ?? 4) === 0) {
    console.log('--- 年', s.year, '战斗', s.stats.battles, '占城', s.stats.captures, '行军中', s.armies.length);
    for (const f of s.factions.filter((x) => x.alive)) {
      const cs = s.cities.filter((c) => c.owner === f.id);
      const gs = s.generals.filter((g) => g.faction === f.id && g.status === 'active');
      console.log(FACTIONS[f.id]!.name.padEnd(5), '城', cs.length, '将', gs.length, '兵', gs.reduce((a, g) => a + g.troops, 0), '预备', cs.reduce((a, c) => a + c.reserve, 0), '金', cs.reduce((a, c) => a + c.gold, 0), '粮', cs.reduce((a, c) => a + c.food, 0), '商', cs.reduce((a, c) => a + c.commerce, 0));
    }
  }
}
