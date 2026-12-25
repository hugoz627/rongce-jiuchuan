import { createGame } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
const sc = Number(process.env.SC ?? 0); const seed = Number(process.env.SEED ?? 1);
const s = createGame(sc, 2, 'normal', seed);
let lastLog = 0;
for (let d = 0; d < 360 * Number(process.env.YEARS ?? 12); d++) {
  const r = advanceDay(s, true);
  if (r.pending.length) resolveAllAuto(s, r.pending);
  for (; lastLog < s.log.length; lastLog++) { const l = s.log[lastLog]!; if (/^【/.test(l.text) || l.text.includes('志向')) console.log(`${l.y}/${l.m}`, l.text); }
  if (s.ending) break;
}
console.log('ending', s.story.ending, 'alive', s.factions[2]!.alive, 'active', s.quests.filter((q) => q.status === 'active').map((q) => q.def));
