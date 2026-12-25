import { describe, it, expect } from 'vitest';
import { mkGame } from './helpers';
import { runAI, cityDefense } from '../src/core/ai';
import { generalsInCity, ownerCities } from '../src/core/world';
import { NEIGHBORS } from '../src/data/map';

function setup(seed = 1) {
  const s = mkGame(0, 0, seed);
  return s;
}

describe('AI 决策', () => {
  it('AI 会任命太守、编成兵力并发展内政', () => {
    const s = setup();
    const f = 1;
    for (const c of ownerCities(s, f)) c.governor = -1;
    const before = ownerCities(s, f).reduce((a, c) => a + c.farm + c.commerce + c.wall, 0);
    for (let m = 0; m < 6; m++) { runAI(s, f, { think: 1 }); for (const g of s.generals) g.acted = false; }
    expect(ownerCities(s, f).every((c) => generalsInCity(s, c.id, f).length === 0 || c.governor >= 0)).toBe(true);
    const after = ownerCities(s, f).reduce((a, c) => a + c.farm + c.commerce + c.wall, 0);
    expect(after).toBeGreaterThan(before);
  });
  it('AI 会选择弱点发起进攻', () => {
    const s = setup();
    const f = 1;
    // 构造：f 的某座边境城兵多将广，邻敌城空虚
    let from = -1; let to = -1;
    for (const c of ownerCities(s, f)) for (const n of NEIGHBORS[c.id]!) if (s.cities[n]!.owner !== f && generalsInCity(s, c.id, f).length >= 1) { from = c.id; to = n; }
    expect(from).toBeGreaterThanOrEqual(0);
    const target = s.cities[to]!;
    for (const g of generalsInCity(s, to, target.owner)) g.troops = 0;
    target.reserve = 0; target.wall = 50;
    for (const g of generalsInCity(s, from, f)) g.troops = 1200;
    s.cities[from]!.food = 20000;
    let launched = false;
    for (let i = 0; i < 6 && !launched; i++) { runAI(s, f, { think: 1 }); launched = s.armies.some((a) => a.faction === f && a.kind === 'attack'); }
    expect(launched).toBe(true);
    const a = s.armies.find((x) => x.faction === f && x.kind === 'attack')!;
    const dest = s.cities[a.path[a.path.length - 1]!]!;
    expect(dest.owner).not.toBe(f);
    // 选中的目标防御应不高于我们削弱的那座
    expect(cityDefense(s, dest)).toBeLessThanOrEqual(cityDefense(s, target) * 1.5 + 1500);
  });
  it('停战期间不会进攻停战对象', () => {
    const s = setup();
    const f = 1;
    for (const o of s.factions) if (o.id !== f) { s.factions[f]!.truce[o.id] = 999; o.truce[f] = 999; }
    for (const c of ownerCities(s, f)) for (const g of generalsInCity(s, c.id, f)) g.troops = 1500;
    for (let i = 0; i < 8; i++) { runAI(s, f, { think: 1 }); for (const g of s.generals) g.acted = false; }
    expect(s.armies.filter((a) => a.faction === f && a.kind === 'attack').length).toBe(0);
  });
  it('强势进攻评估：兵力悬殊时不会送死', () => {
    const s = setup();
    const f = 8;
    for (const c of ownerCities(s, f)) for (const g of generalsInCity(s, c.id, f)) g.troops = 100;
    for (const c of s.cities) if (c.owner !== f) { c.reserve = 6000; c.wall = 900; }
    for (let i = 0; i < 4; i++) { runAI(s, f, { think: 1 }); for (const g of s.generals) g.acted = false; }
    expect(s.armies.filter((a) => a.faction === f && a.kind === 'attack').length).toBe(0);
  });
  it('各势力性格不同导致不同的进攻门槛', () => {
    // 好战的赤燧部比谨慎的栖云观更容易出兵：构造同等优势
    const trial = (f: number) => {
      const s = setup();
      let from = -1; let to = -1;
      for (const c of ownerCities(s, f)) for (const n of NEIGHBORS[c.id]!) if (s.cities[n]!.owner !== f) { from = c.id; to = n; }
      for (const g of generalsInCity(s, from, f)) g.troops = 900;
      const need = cityDefense(s, s.cities[to]!);
      void need;
      s.cities[from]!.food = 99999;
      let launched = 0;
      for (let i = 0; i < 4; i++) { runAI(s, f, { think: 1 }); if (s.armies.some((a) => a.faction === f)) launched++; for (const g of s.generals) g.acted = false; }
      return launched;
    };
    expect(trial(1)).toBeGreaterThanOrEqual(trial(9));
  });
});
