import { describe, it, expect } from 'vitest';
import { Battle, BattleSetup, BGeneral } from '../src/core/battle';
import { autoBattle } from '../src/core/battleAI';
import { UNITS, counterMul } from '../src/data/units';

const gen = (id: number, unit: number, troops: number, extra: Partial<BGeneral> = {}): BGeneral => ({
  id, name: 'g' + id, wu: 80, zhi: 60, lv: 8, maxHp: 120, maxMp: 100, unit, troops, formation: 0, skills: [0, 16], spdBonus: 0, ...extra,
});
const setup = (a: BGeneral[], b: BGeneral[], over: Partial<BattleSetup> = {}): BattleSetup => ({
  seed: 7, kind: 'field', terrain: 'plain', title: 't',
  sides: [{ faction: 0, generals: a, player: false }, { faction: 1, generals: b, player: false }], ...over,
});

describe('兵种相克', () => {
  it('每个兵种都克制至少一个并被至少一个克制', () => {
    for (const u of UNITS) {
      expect(u.counters.length).toBeGreaterThanOrEqual(2);
      expect(UNITS.some((o) => o.counters.includes(u.id))).toBe(true);
    }
  });
  it('克制为 >1，被克制为 <1，无关为 1', () => {
    expect(counterMul(0, 5)).toBeGreaterThan(1);
    expect(counterMul(5, 0)).toBeLessThan(1);
    expect(counterMul(0, 3)).toBe(1);
  });
  it('至少 8 个兵种', () => expect(UNITS.length).toBeGreaterThanOrEqual(8));
});

describe('战斗模拟', () => {
  it('同兵种大军压倒小军', () => {
    const b = new Battle(setup([gen(1, 0, 1800), gen(2, 0, 1200)], [gen(3, 0, 600)]));
    const r = autoBattle(b);
    expect(r.winner).toBe(0);
    expect(r.generals.find((g) => g.id === 1)!.troops).toBeGreaterThan(0);
  });
  it('相克：枪兵对骑兵优势明显', () => {
    let wins = 0;
    for (let s = 1; s <= 6; s++) {
      const b = new Battle(setup([gen(1, 0, 1000, { skills: [] })], [gen(2, 5, 1000, { skills: [] })], { seed: s }));
      if (autoBattle(b).winner === 0) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });
  it('相同种子结果可复现', () => {
    const mk = () => autoBattle(new Battle(setup([gen(1, 2, 900), gen(2, 3, 700)], [gen(3, 6, 900), gen(4, 1, 600)], { seed: 99 })));
    const a = mk();
    const b = mk();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('多名武将依次出战', () => {
    const b = new Battle(setup([gen(1, 0, 600), gen(2, 0, 600), gen(3, 0, 600), gen(4, 0, 600), gen(5, 0, 600)], [gen(6, 1, 800)]));
    expect(b.groups.filter((g) => g.side === 0 && g.status === 'active').length).toBe(3);
    expect(b.groups.filter((g) => g.side === 0 && g.status === 'queued').length).toBe(2);
    const r = autoBattle(b);
    expect(r.generals.length).toBe(6);
  });
  it('400+ 士兵同屏', () => {
    const b = new Battle(setup([gen(1, 0, 2000), gen(2, 3, 1600), gen(3, 5, 1400)], [gen(4, 1, 2000), gen(5, 2, 1600), gen(6, 4, 1400)]));
    const n = b.alive[0].length + b.alive[1].length;
    expect(n).toBeGreaterThanOrEqual(400);
  });
  it('攻城：城门被攻破后才能入城，守方有优势', () => {
    const s = setup([gen(1, 0, 1500), gen(2, 7, 600)], [gen(3, 0, 900), gen(4, 3, 600)], { kind: 'siege', siege: { defenderSide: 1, wall: 500, cityName: '测' } });
    const b = new Battle(s);
    expect(b.gate).not.toBeNull();
    for (let i = 0; i < 100; i++) b.step(0.1);
    // 未破门前攻方不应越过城墙
    expect(b.alive[0].every((e) => e.x <= b.gate!.x + 5 || b.gate!.broken)).toBe(true);
    const r = autoBattle(new Battle(s));
    expect(['annihilation', 'timeout', 'retreat', 'rout']).toContain(r.reason);
  });
  it('武将技消耗技力并进入冷却', () => {
    const b = new Battle(setup([gen(1, 0, 800)], [gen(2, 0, 800)]));
    for (let i = 0; i < 200; i++) b.step(0.1);
    const g = b.groups[0]!;
    const mp0 = g.mp;
    const ok = b.castSkill(0, 0) || b.castSkill(0, 1);
    if (ok) {
      expect(g.mp).toBeLessThan(mp0);
      expect(g.cds.some((c) => c > 0)).toBe(true);
    }
  });
});

describe('全部武将技', () => {
  const cluster = (b: Battle) => {
    // 把敌方放在武将前方 70~150 像素范围内，保证范围技能有目标
    const g = b.groups[0]!;
    const hero = g.hero!;
    let i = 0;
    for (const e of b.alive[1]) { e.x = hero.x + 60 + (i % 12) * 6; e.y = hero.y + ((i * 7) % 60) - 30; i++; }
    return { g, hero };
  };
  for (let id = 0; id < 52; id++) {
    it(`技能 ${id} 可释放：消耗技力、进入冷却，并产生效果`, async () => {
      const { SKILLS } = await import('../src/data/skills');
      const sk = SKILLS[id]!;
      const b = new Battle(setup([gen(1, 0, 600, { skills: [id], lv: 30, wu: 95, zhi: 95 })], [gen(2, 0, 900, { skills: [] })]));
      b.aiSide = [false, false];
      for (let i = 0; i < 20; i++) b.step(0.1);
      const { g } = cluster(b);
      // 让我方先受伤，便于验证治疗类
      for (const e of b.alive[0]) if (!e.isHero) e.hp *= 0.5;
      g.mp = g.maxMp = 500;
      const foeHp = () => b.alive[1].reduce((a, e) => a + e.hp, 0);
      const allyHp = () => b.alive[0].reduce((a, e) => a + e.hp, 0);
      const f0 = foeHp();
      const a0 = allyHp();
      const mp0 = g.mp;
      expect(b.castSkill(0, 0)).toBe(true);
      expect(g.mp).toBeCloseTo(Math.min(g.maxMp, mp0 - sk.cost + (sk.mpGain ?? 0)), 5);
      expect(g.cds[0]).toBeCloseTo(sk.cd, 5);
      expect(b.castSkill(0, 0)).toBe(false); // 冷却中
      for (let i = 0; i < 20; i++) b.step(0.1);
      const buffed = b.alive[0].some((e) => e.atkUp > 0 || e.defUp > 0 || e.spdUp > 0);
      const debuffed = b.alive[1].some((e) => e.stun > 0 || e.slow > 0 || e.atkDn > 0 || e.defDn > 0 || e.dotT > 0);
      const effect = foeHp() < f0 || allyHp() > a0 || buffed || debuffed || (sk.summon !== undefined && b.alive[0].some((e) => e.isSummon));
      expect(effect).toBe(true);
    });
  }
});
