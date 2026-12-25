import { describe, it, expect } from 'vitest';
import { Battle, BattleSetup, BGeneral, formationSlots, FIELD_H } from '../src/core/battle';
import { autoBattle } from '../src/core/battleAI';
import { battleLook } from '../src/core/campaign';
import { mobilize, troopCap } from '../src/core/world';
import { FORMATIONS } from '../src/data/formations';
import { Rng } from '../src/core/rng';
import { mkGame } from './helpers';

const gen = (id: number, unit: number, troops: number, x: Partial<BGeneral> = {}): BGeneral => ({ id, name: 'g' + id, wu: 80, zhi: 60, lv: 8, maxHp: 120, maxMp: 100, unit, troops, formation: 0, skills: [], spdBonus: 0, ...x });
const setup = (a: BGeneral[], b: BGeneral[], over: Partial<BattleSetup> = {}): BattleSetup => ({ seed: 7, kind: 'field', terrain: 'plain', title: 't', sides: [{ faction: 0, generals: a, player: false }, { faction: 1, generals: b, player: false }], ...over });

describe('阵形', () => {
  it('七种阵形轮廓两两不同，人数齐全，间距足够（不叠成一团），不超出横列', () => {
    const prints = FORMATIONS.map((f) => {
      const s = formationSlots(f.layout, 72, new Rng(3)); expect(s.length).toBe(72);
      let near = Infinity; for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) near = Math.min(near, Math.hypot(s[i]!.x - s[j]!.x, s[i]!.y - s[j]!.y));
      expect(near, f.name).toBeGreaterThan(7); expect(Math.max(...s.map((p) => Math.abs(p.y))), f.name).toBeLessThan(75); expect(Math.min(...s.map((p) => p.x))).toBeGreaterThan(-8);
      const g = new Set(s.map((p) => `${Math.round(p.x / 26)},${Math.round(p.y / 22)}`)); return { name: f.name, g };
    });
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const a = prints[i]!; const b = prints[j]!; const both = [...a.g].filter((x) => b.g.has(x)).length; expect(both / (a.g.size + b.g.size - both), `${a.name}/${b.name}`).toBeLessThan(0.85); }
  });
  it('几何特征：锋矢中央在前；鹤翼、偃月两翼在前；长蛇最深', () => {
    const at = (l: string, c: boolean) => { const s = formationSlots(FORMATIONS.find((f) => f.layout === l)!.layout, 72, new Rng(3)).filter((p) => (c ? Math.abs(p.y) < 9 : Math.abs(p.y) > 40)); return Math.min(...s.map((p) => p.x)); };
    expect(at('wedge', true)).toBeLessThan(at('wedge', false) - 30); expect(at('crane', false)).toBeLessThan(at('crane', true) - 30); expect(at('crescent', false)).toBeLessThan(at('crescent', true) - 20);
    const depth = (l: string) => Math.max(...formationSlots(l as never, 72, new Rng(3)).map((p) => p.x)); for (const f of FORMATIONS) if (f.layout !== 'snake') expect(depth('snake')).toBeGreaterThan(depth(f.layout) * 0.95);
  });
  it('行进中保持队形：接敌之前，士兵离自己阵位平均不到 12 单位', () => {
    for (const f of [0, 1, 3, 5]) { const b = new Battle(setup([gen(1, 0, 900, { formation: f })], [gen(2, 0, 900)])); for (let i = 0; i < 40; i++) b.step(0.1); const g = b.groups[0]!; const m = g.ents.filter((e) => !e.isHero); const d = m.reduce((a, e) => a + Math.hypot(g.ax - e.sx - e.x, g.ay + e.sy - e.y), 0) / m.length; expect(g.ax).toBeGreaterThan(200); expect(d, FORMATIONS[f]!.name).toBeLessThan(12); }
  });
  it('接战时仍有间距：交战中最近邻平均距离不小于 6；三队各守横列', () => {
    const b = new Battle(setup([gen(1, 0, 900), gen(2, 5, 700), gen(3, 1, 900)], [gen(4, 2, 900), gen(5, 6, 700), gen(6, 0, 900)])); for (let i = 0; i < 130; i++) b.step(0.1);
    const all = [...b.alive[0], ...b.alive[1]]; let s = 0; for (const e of all) { let n = Infinity; for (const o of all) if (o !== e) n = Math.min(n, Math.hypot(o.x - e.x, o.y - e.y)); s += n; } expect(s / all.length).toBeGreaterThan(6);
    const ys = b.groups.filter((g) => g.side === 0 && g.status === 'active').map((g) => g.ay); for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThan(FIELD_H * 0.12);
  });
});

describe('骑兵交锋', () => {
  const clash = () => { const b = new Battle(setup([gen(1, 5, 1500), gen(2, 6, 1500)], [gen(3, 6, 1500), gen(4, 5, 1500)])); const gaps: number[] = []; const mates: number[] = []; const crossed: number[] = [];
    for (let i = 0; i < 160 && !b.result; i++) { b.step(0.1); const A = b.alive[0].filter((e) => !e.isHero); const B = b.alive[1].filter((e) => !e.isHero); if (!A.some((e) => e.fighting) || A.length < 40 || B.length < 40) continue;
      const near = (e: { x: number; y: number }, l: typeof A) => Math.min(...l.filter((o) => o !== e && Math.abs(o.y - e.y) < 9).map((o) => Math.abs(o.x - e.x)), 999);
      gaps.push(...A.map((e) => near(e, B)).filter((d) => d < 110)); mates.push(...A.map((e) => near(e, A)).filter((d) => d < 110)); }
    void crossed; return { gaps, mates }; };
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  it('两军隔着一线：同一横列上敌我相距中位数不小于 45，不足 25 的少于一成；同队前后不叠压', () => {
    const { gaps, mates } = clash(); expect(gaps.length).toBeGreaterThan(200);
    expect(med(gaps)).toBeGreaterThanOrEqual(45); expect(gaps.filter((d) => d < 25).length / gaps.length).toBeLessThan(0.1); expect(med(mates)).toBeGreaterThanOrEqual(30);
  });
  it('骑兵单位减半不改变人数：初始与结算的兵力都按人数计', () => {
    const b = new Battle(setup([gen(1, 5, 1000)], [gen(2, 0, 200)])); const g = b.groups[0]!; expect(g.per).toBe(b.per * 2); expect(g.sprites0 * g.per).toBe(1000);
    const r = autoBattle(b); const me = r.generals.find((x) => x.id === 1)!; expect(me.troops).toBeGreaterThan(500); expect(me.troops).toBeLessThanOrEqual(1000);
  });
});

describe('公平与结算', () => {
  it('镜像对战没有先后手偏差：60 局胜率在三成到七成之间', () => {
    let w = 0; for (let s = 1; s <= 60; s++) if (autoBattle(new Battle(setup([gen(1, 0, 700, { skills: [0, 16] })], [gen(2, 0, 700, { skills: [0, 16] })], { seed: s * 7919 }))).winner === 0) w++;
    expect(w).toBeGreaterThanOrEqual(18); expect(w).toBeLessThanOrEqual(42);
  });
  it('景致只影响画面：同一种子换天气，战果不变；雪原只出现在北地寒季', () => {
    const run = (look: BattleSetup['look']) => JSON.stringify(autoBattle(new Battle(setup([gen(1, 0, 600)], [gen(2, 3, 600)], { look }))));
    expect(run({ scenery: 'snow', weather: 'snow', light: 'dusk' })).toBe(run({ scenery: 'plain', weather: 'clear', light: 'day' }));
    const w = new Set<string>(); const l = new Set<string>();
    for (let s = 1; s < 200; s++) { const x = battleLook(s, 'plain', '赤川', 7); expect(x.scenery).toBe('plain'); w.add(x.weather); l.add(x.light); expect(battleLook(s, 'plain', '霜川', 1).scenery).toBe('snow'); expect(battleLook(s, 'forest', '霜川', 7).scenery).toBe('forest'); }
    expect(w.size).toBeGreaterThanOrEqual(4); expect(l.size).toBe(3);
  });
  it('大国动员：8 城以内不变，之后逐城上升，封顶八成，玩家与 AI 同一规则', () => {
    const s = mkGame(0, 2); const f = 2; for (const c of s.cities) c.owner = 5; const set = (n: number) => s.cities.forEach((c, i) => { c.owner = i < n ? f : 5; }); const g = s.generals[11]!; g.faction = f;
    set(8); const base = troopCap(s, g); expect(mobilize(s, f)).toBe(1); set(16); expect(troopCap(s, g)).toBeGreaterThan(base); expect(mobilize(s, f)).toBeCloseTo(1.32); set(40); expect(mobilize(s, f)).toBeCloseTo(1.8);
  });
});
