import { describe, it, expect } from 'vitest';
import { mkGame, playerCity, setTreasury, treasury } from './helpers';
import {
  cmdAssign, cmdBuild, cmdCaptive, cmdDevelop, cmdHire, cmdLearn, cmdRecruit, cmdReward, cmdSearch, cityHarvest, cityIncome, cityUpkeep, processMonth,
} from '../src/core/economy';
import { generalsInCity, cityCap, cityDef, ownerCities } from '../src/core/world';
import { captureGeneral } from '../src/core/politics';
import { gainExp } from '../src/core/generals';

describe('经济结算', () => {
  it('月度结算：国库 = 各城收入之和 − 全国军饷，粮食按各城军费扣除，10 月有收获', () => {
    const s = mkGame();
    const c = playerCity(s);
    s.month = 3;
    const mine = ownerCities(s, s.player);
    const g0 = treasury(s);
    const income = mine.reduce((a, x) => a + cityIncome(s, x), 0);
    const up = mine.reduce((a, x) => a + cityUpkeep(s, x).gold, 0);
    const upf = cityUpkeep(s, c).food;
    const f0 = c.food;
    processMonth(s);
    expect(treasury(s)).toBe(g0 + income - up);
    expect(c.food).toBe(f0 - upf);
    s.month = 10;
    const f1 = c.food;
    const harvest = cityHarvest(c, 10);
    expect(harvest).toBeGreaterThan(0);
    processMonth(s);
    expect(c.food).toBe(f1 + harvest - cityUpkeep(s, c).food);
  });
  it('粮草耗尽时士兵逃散，资源不为负数', () => {
    const s = mkGame();
    const c = playerCity(s);
    s.month = 2;
    c.food = 0;
    const gs = generalsInCity(s, c.id, s.player);
    const before = gs.reduce((a, g) => a + g.troops, 0);
    processMonth(s);
    expect(c.food).toBeGreaterThanOrEqual(0);
    expect(gs.reduce((a, g) => a + g.troops, 0)).toBeLessThan(before);
  });
  it('军饷不足时国库归零，士兵逃散', () => {
    const s = mkGame();
    const c = playerCity(s);
    s.month = 2;
    setTreasury(s, 0);
    for (const x of ownerCities(s, s.player)) { x.commerce = 0; x.pop = 0; }
    const before = c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0);
    processMonth(s);
    expect(treasury(s)).toBe(0);
    expect(c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0)).toBeLessThan(before);
  });
  it('难度影响 AI 收入而非玩家收入', () => {
    const e = mkGame(0, 0, 1, 'easy');
    const hd = mkGame(0, 0, 1, 'hard');
    const ai = (s: typeof e) => s.cities.find((c) => c.owner === 1)!;
    expect(cityIncome(hd, ai(hd))).toBeGreaterThan(cityIncome(e, ai(e)));
    const mine = (s: typeof e) => s.cities.find((c) => c.owner === 0)!;
    const ratio = cityIncome(hd, mine(hd)) / cityIncome(e, mine(e));
    expect(ratio).toBeGreaterThan(0.95);
    expect(ratio).toBeLessThan(1.05);
  });
  it('开发提升数值并有上限；每名武将每月只能一次', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    const f0 = c.farm;
    const r = cmdDevelop(s, c.id, g.id, 'farm');
    expect(r.ok).toBe(true);
    expect(c.farm).toBeGreaterThan(f0);
    expect(cmdDevelop(s, c.id, g.id, 'farm').ok).toBe(false);
    processMonth(s);
    c.farm = cityCap(cityDef(c.id).size);
    setTreasury(s, 5000);
    expect(cmdDevelop(s, c.id, g.id, 'farm').ok).toBe(false);
  });
  it('征兵消耗金钱与人口并增加预备兵', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    const { pop, reserve } = c;
    const gold = treasury(s);
    const r = cmdRecruit(s, c.id, g.id);
    expect(r.ok).toBe(true);
    expect(treasury(s)).toBeLessThan(gold);
    expect(c.pop).toBeLessThan(pop);
    expect(c.reserve).toBeGreaterThan(reserve);
  });
  it('金钱不足时命令失败且不扣费', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    setTreasury(s, 10);
    expect(cmdDevelop(s, c.id, g.id, 'commerce').ok).toBe(false);
    expect(treasury(s)).toBe(10);
    expect(g.acted).toBe(false);
  });
  it('兵种解锁依赖设施与等级', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.lv = 1;
    c.reserve = 5000;
    c.fac.stable = 0; c.fac.forge = 0; c.fac.academy = 0;
    expect(cmdAssign(s, c.id, g.id, 5, 500, 0).ok).toBe(false);
    c.fac.stable = 1;
    expect(cmdAssign(s, c.id, g.id, 5, 500, 0).ok).toBe(true);
    expect(cmdAssign(s, c.id, g.id, 6, 500, 0).ok).toBe(false); // 需要马厩2与Lv8
    expect(cmdAssign(s, c.id, g.id, 8, 500, 0).ok).toBe(false);
  });
  it('阵形需要等级/智力解锁', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.lv = 1; g.zhi = 40;
    c.reserve = 5000;
    expect(cmdAssign(s, c.id, g.id, g.unit, 500, 5).ok).toBe(false);
    g.lv = 15;
    expect(cmdAssign(s, c.id, g.id, g.unit, 500, 5).ok).toBe(true);
  });
  it('设施建造需要时间并扣费', () => {
    const s = mkGame();
    const c = playerCity(s);
    setTreasury(s, 10000);
    const lv = c.fac.stable;
    expect(cmdBuild(s, c.id, 'stable').ok).toBe(true);
    expect(treasury(s)).toBeLessThan(10000);
    expect(cmdBuild(s, c.id, 'forge').ok).toBe(false);
    for (let i = 0; i < 3; i++) processMonth(s);
    expect(c.fac.stable).toBe(lv + 1);
  });
  it('升级与学习武将技', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    const lv = g.lv;
    gainExp(s, g, 5000);
    expect(g.lv).toBeGreaterThan(lv);
    g.skills = []; g.wu = 90; g.zhi = 90; g.lv = 20;
    setTreasury(s, 5000);
    expect(cmdLearn(s, g.id, 0).ok).toBe(true);
    expect(g.skills).toContain(0);
    expect(cmdLearn(s, g.id, 0).ok).toBe(false);
  });
  it('赏赐提升忠诚', () => {
    const s = mkGame();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.loyalty = 50;
    setTreasury(s, 2000);
    expect(cmdReward(s, c.id, g.id, { gold: 200 }).ok).toBe(true);
    expect(g.loyalty).toBeGreaterThan(50);
  });
  it('搜索可发现在野人才，并可登用', () => {
    let found = false;
    for (let seed = 1; seed < 40 && !found; seed++) {
      const s = mkGame(0, 0, seed);
      const c = playerCity(s);
      const hidden = s.generals.find((g) => g.status === 'hidden' && g.loc === c.id);
      if (!hidden) continue;
      setTreasury(s, 99999);
      for (let i = 0; i < 12 && hidden.status === 'hidden'; i++) {
        const idle = generalsInCity(s, c.id, s.player).find((g) => !g.acted);
        if (!idle) { processMonth(s); continue; }
        cmdSearch(s, c.id, idle.id);
      }
      if (hidden.status === 'free') {
        found = true;
        let hired = false;
        for (let i = 0; i < 20 && !hired; i++) {
          const idle = generalsInCity(s, c.id, s.player).find((g) => !g.acted);
          if (!idle) { processMonth(s); continue; }
          cmdHire(s, c.id, idle.id, hidden.id);
          hired = (hidden.status as string) === 'active';
        }
        expect(hired).toBe(true);
        expect(hidden.faction).toBe(s.player);
      }
    }
    expect(found).toBe(true);
  });
  it('俘虏：招降 / 释放 / 处决', () => {
    const s = mkGame();
    const c = playerCity(s);
    const enemy = s.generals.find((g) => g.status === 'active' && g.faction !== s.player && g.faction >= 0 && !s.factions.some((f) => f.ruler === g.id))!;
    const orig = enemy.faction;
    captureGeneral(s, enemy, s.player, c.id);
    expect(enemy.status).toBe('captive');
    expect(cmdCaptive(s, c.id, enemy.id, 'release').ok).toBe(true);
    expect(enemy.status).toBe('active');
    expect(enemy.faction).toBe(orig);
    captureGeneral(s, enemy, s.player, c.id);
    expect(cmdCaptive(s, c.id, enemy.id, 'execute').ok).toBe(true);
    expect(enemy.status).toBe('dead');
    const e2 = s.generals.find((g) => g.status === 'active' && g.faction !== s.player && g.faction >= 0 && !s.factions.some((f) => f.ruler === g.id))!;
    captureGeneral(s, e2, s.player, c.id);
    let joined = false;
    for (let i = 0; i < 30 && !joined; i++) { cmdCaptive(s, c.id, e2.id, 'recruit'); joined = e2.status === 'active' && e2.faction === s.player; }
    expect(joined).toBe(true);
  });
  it('长期运行不会出现负数或 NaN', () => {
    const s = mkGame();
    for (let i = 0; i < 120; i++) { processMonth(s); s.month = (s.month % 12) + 1; }
    for (const c of ownerCities(s, 0)) for (const k of ['food', 'pop', 'reserve', 'farm', 'commerce', 'wall'] as const) { expect(Number.isFinite(c[k])).toBe(true); expect(c[k]).toBeGreaterThanOrEqual(0); }
  });
});
