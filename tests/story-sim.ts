import { describe, it, expect } from 'vitest';
import { runStory } from '../scripts/story-sim';
import { SCENARIOS } from '../src/data/scenarios';
import { FACTIONS } from '../src/data/factions';

/** 每个剧本一个文件，便于并行：该剧本里每个势力都把主线跑到结局、或因亡国而明确终止 */
export function storySuite(sc: number): void {
  const x = SCENARIOS[sc]!;
  describe(`主线模拟 · 剧本${sc}「${x.name}」`, () => {
    for (const f of x.factions) {
      it(`${FACTIONS[f]!.name}：主线走到结局或亡国，不卡死，不并行，数值正常`, () => {
        const r = runStory(sc, f, 1);
        expect(r.result, JSON.stringify(r.main)).not.toBe('stuck');
        expect(r.issues).toEqual([]);
        expect(r.maxMainActive).toBeLessThanOrEqual(1);
        expect(r.idleDays, '两章之间出现空档').toBeLessThanOrEqual(35);
        if (r.result === 'ending') expect(r.main.length).toBeGreaterThanOrEqual(5);
      });
    }
  });
}
