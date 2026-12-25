import { describe, it, expect } from 'vitest';
import { simulate } from '../scripts/sim';
import { SCENARIOS } from '../src/data/scenarios';
import { processEvents, resolveChoice } from '../src/core/events';
import { mkGame } from './helpers';
import { EVENTS } from '../src/data/events';

describe('无界面全 AI 模拟（每个剧本多个固定种子）', () => {
  for (const sc of SCENARIOS) {
    for (const seed of [1, 2]) {
      it(`剧本${sc.id}「${sc.name}」种子${seed}：15 年内无崩溃、无 NaN/负数、不僵死`, () => {
        const r = simulate(sc.id, seed, 15);
        expect(r.issues).toEqual([]);
        expect(r.battles).toBeGreaterThan(3);
        expect(r.captures).toBeGreaterThan(0);
        expect(r.stagnantYears).toBeLessThanOrEqual(10);
      });
    }
  }
});

describe('事件', () => {
  it('事件按月触发，选择型事件为玩家排队并可结算', () => {
    const s = mkGame();
    let fired = 0;
    for (let i = 0; i < 600; i++) { s.month = (i % 12) + 1; s.year = s.startYear + Math.floor(i / 12); const n = s.log.length; processEvents(s); fired += s.log.length - n; }
    expect(fired).toBeGreaterThan(20);
    expect(s.firedEvents.length).toBeGreaterThan(0);
    for (const c of s.pendingChoices) { const msg = resolveChoice(s, c.eventId, c.options[0]!.id, c.ctx); expect(msg.length).toBeGreaterThan(0); }
    expect(EVENTS.filter((e) => e.choices).length).toBeGreaterThan(3);
  });
  it('固定日期的剧情事件按时触发（九川会盟）', () => {
    const s = mkGame();
    s.year = s.startYear + 3; s.month = 4;
    processEvents(s);
    expect(s.firedEvents).toContain('council');
    expect(s.factions[0]!.truce[1]).toBeGreaterThan(0);
  });
});
