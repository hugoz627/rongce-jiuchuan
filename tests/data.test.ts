import { describe, it, expect } from 'vitest';
import { GENERALS } from '../src/data/generals';
import { CITIES, NEIGHBORS, ROADS, shortestPath } from '../src/data/map';
import { FACTIONS } from '../src/data/factions';
import { SCENARIOS } from '../src/data/scenarios';
import { SKILLS } from '../src/data/skills';
import { UNITS } from '../src/data/units';
import { FORMATIONS } from '../src/data/formations';
import { ITEMS } from '../src/data/items';
import { EVENTS } from '../src/data/events';
import { portraitSpec, signature } from '../src/ui/portrait';

describe('内容数据规模与完整性', () => {
  it('武将 ≥120 且名字唯一', () => {
    expect(GENERALS.length).toBeGreaterThanOrEqual(120);
    expect(new Set(GENERALS.map((g) => g.name)).size).toBe(GENERALS.length);
  });
  it('武将属性在合理范围', () => {
    for (const g of GENERALS) {
      expect(g.wu).toBeGreaterThanOrEqual(20); expect(g.wu).toBeLessThanOrEqual(99);
      expect(g.zhi).toBeGreaterThanOrEqual(20); expect(g.zhi).toBeLessThanOrEqual(99);
      expect(g.maxHp).toBeGreaterThan(0); expect(g.maxMp).toBeGreaterThan(0);
      for (const s of g.skills) expect(SKILLS[s]).toBeDefined();
    }
  });
  it('头像五官组合互不相同', () => {
    const sigs = new Set(GENERALS.map((g) => signature(portraitSpec(g.id))));
    expect(sigs.size).toBe(GENERALS.length);
  });
  it('40 座城池、路网连通、至少 8 个势力', () => {
    expect(CITIES.length).toBe(40);
    expect(FACTIONS.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < 40; i++) expect(shortestPath(0, i)).not.toBeNull();
    for (const n of NEIGHBORS) expect(n.length).toBeGreaterThanOrEqual(1);
    expect(ROADS.length).toBeGreaterThan(50);
  });
  it('城池名字唯一', () => expect(new Set(CITIES.map((c) => c.name)).size).toBe(40));
  it('剧本：3 个以上，势力格局各不相同，归属覆盖全部 40 城', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(3);
    const sigs = new Set<string>();
    for (const s of SCENARIOS) {
      expect(s.owners.length).toBe(40);
      const owners = new Set(s.owners.split('').map((c) => c.charCodeAt(0) - 65));
      for (const f of owners) expect(s.factions).toContain(f);
      for (const f of s.factions) expect(owners.has(f)).toBe(true);
      sigs.add(s.owners);
    }
    expect(sigs.size).toBe(SCENARIOS.length);
    const counts = SCENARIOS.map((s) => Math.max(...FACTIONS.map((f) => s.owners.split('').filter((c) => c.charCodeAt(0) - 65 === f.id).length)));
    expect(new Set(counts).size).toBeGreaterThan(1);
  });
  it('武将技 ≥30，名字唯一，特效类型丰富', () => {
    expect(SKILLS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(SKILLS.map((s) => s.name)).size).toBe(SKILLS.length);
    expect(new Set(SKILLS.map((s) => s.vfx)).size).toBeGreaterThanOrEqual(25);
    for (const s of SKILLS) { expect(s.cost).toBeGreaterThan(0); expect(s.cd).toBeGreaterThan(0); }
  });
  it('兵种 ≥8、阵形 ≥6、宝物充足、事件 ≥20', () => {
    expect(UNITS.length).toBeGreaterThanOrEqual(8);
    expect(FORMATIONS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(FORMATIONS.map((f) => f.layout)).size).toBe(FORMATIONS.length);
    expect(ITEMS.length).toBeGreaterThanOrEqual(30);
    expect(EVENTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
  });
  it('势力性格各不相同', () => {
    expect(new Set(FACTIONS.map((f) => JSON.stringify(f.personality))).size).toBe(FACTIONS.length);
  });
});
