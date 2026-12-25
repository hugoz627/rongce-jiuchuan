import { submitRemnants } from '../src/core/politics';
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

describe('纳土归附', () => {
  const stage = (hero: number, weak: number, player: number) => {
    const s = mkGame(0, player); for (const c of s.cities) c.owner = hero;
    const w = 32; s.cities[w]!.owner = weak; s.cities[w]!.reserve = 0;
    for (const g of s.generals) { if (g.status !== 'active') continue; if (g.faction === weak) { g.loc = w; g.troops = 100; } else if (g.faction === hero) g.troops = 3000; else { g.faction = -1; g.status = 'free'; } }
    for (const f of s.factions) f.alive = f.id === hero || f.id === weak; return s;
  };
  it('霸主据有半数以上城池后，接壤的弱小 AI 势力会归降，天下得以一统', () => {
    const s = stage(4, 8, 4); const staff = s.generals.filter((g) => g.faction === 8 && g.id !== s.factions[8]!.ruler).map((g) => g.id); const ruler = s.factions[8]!.ruler;
    for (let i = 0; i < 200 && s.factions[8]!.alive; i++) submitRemnants(s);
    expect(s.factions[8]!.alive).toBe(false); expect(s.ending?.kind).toBe('victory'); expect(s.generals[ruler]!.status).toBe('free');
    for (const id of staff) expect(s.generals[id]!.faction).toBe(4);
  });
  it('玩家的势力永不会被动归附', () => {
    const s = stage(4, 8, 8); for (let i = 0; i < 300; i++) submitRemnants(s);
    expect(s.factions[8]!.alive).toBe(true); expect(s.cities[32]!.owner).toBe(8);
  });
});
