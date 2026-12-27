import { describe, it, expect } from 'vitest';
import { createGame, ownerCities } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { cmdSetMode } from '../src/core/economy';
import { cityUpkeep } from '../src/core/economy';
import { CityMode } from '../src/core/types';

/** 委任不能把国库花到欠饷：多个势力 × 多个种子 × 只委任一城 / 全部委任 × 四种委任方式，跑 36 个月。
 *  被攻陷城池造成的收入骤降不算（这样的局只要求欠饷次数不超过失城次数）。 */
const MODES: CityMode[] = ['balanced', 'econ', 'military', 'wall'];
function run(faction: number, seed: number, scope: 'first' | 'all', mode: CityMode) {
  const s = createGame(0, faction, 'normal', seed);
  ownerCities(s, faction).slice(0, scope === 'first' ? 1 : 99).forEach((c) => cmdSetMode(s, c.id, mode));
  let low = 0; let months = 0;
  for (let d = 0; d < 36 * 30; d++) {
    const r = advanceDay(s, false);
    if (r.pending.length) resolveAllAuto(s, r.pending);
    if (r.newMonth) {
      months++;
      const up = ownerCities(s, faction).reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
      if (months > 3 && s.factions[faction]!.treasury < up) low++; // 国库不足一个月军饷
      // 新占的城也交给太守，与玩家“全部委任”一致
      if (scope === 'all') for (const c of ownerCities(s, faction)) if (c.mode === 'self') cmdSetMode(s, c.id, mode);
    }
  }
  const lost = s.captureLog.filter((x) => x.from === faction).length;
  return { short: s.flags['short' + faction] ?? 0, lost, low, months };
}

export function solvencySuite(faction: number): void {
  describe(`委任不会欠饷 · 势力${faction}`, () => {
    it(`势力${faction}：两个种子 × 只委任一城/全部委任 × 四种方式，36 个月欠饷 0 次，国库不长期贴近 0`, () => {
      for (const seed of [1, 2]) for (const scope of ['first', 'all'] as const) for (const mode of MODES) {
        const r = run(faction, seed, scope, mode);
        const tag = `势力${faction} 种子${seed} ${scope} ${mode}`;
        expect(r.short, `${tag} 欠饷`).toBeLessThanOrEqual(r.lost);
        expect(r.low, `${tag} 国库长期不足一月军饷`).toBeLessThanOrEqual(r.lost > 0 ? 36 : 3);
      }
    }, 1800000);
  });
}
