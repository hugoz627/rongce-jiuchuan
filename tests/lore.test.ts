import { describe, it, expect } from 'vitest';
import { GENERALS } from '../src/data/generals';
import { LORE, loreOf, SAMPLE_IDS, TRAIT_DESC, CAST } from '../src/data/lore';
import { SKILLS } from '../src/data/skills';
import { mkGame } from './helpers';
import { bondBonus, relation, applyFeuds, recruitMod, checkAmbitions, traitMods } from '../src/core/lore';
import { buildSetup, dispatchArmy } from '../src/core/campaign';
import { generalsInCity } from '../src/core/world';
import { captureGeneral } from '../src/core/politics';
import { cmdCaptive } from '../src/core/economy';
import { advanceDay } from '../src/core/game';

describe('人物名单', () => {
  it('没有现实名人、三国人物或过于随意的名字', () => {
    const banned = ['郎朗', '容若', '解牛', '滑刀', '路飞', '云蹄', '狼烟', '贾中的', '魏然', '夏侯朔', '皇甫箭', '司马折'];
    const surnames = ['张', '关', '赵', '马', '黄', '魏', '刘', '孙', '曹', '周', '吕', '陆', '徐', '郭', '荀', '贾', '许', '甘', '庞', '袁', '董', '邓', '姜', '诸', '夏侯', '司马', '太史', '皇甫'];
    for (const g of GENERALS) {
      expect(banned.some((b) => g.name.includes(b)), g.name).toBe(false);
      expect(surnames.some((x) => g.name.startsWith(x)), g.name).toBe(false);
      expect(g.name.length).toBeGreaterThanOrEqual(2);
      expect(g.name.length).toBeLessThanOrEqual(4);
    }
    expect(new Set(GENERALS.map((g) => g.name)).size).toBe(GENERALS.length);
    expect(GENERALS.length).toBeGreaterThanOrEqual(120);
  });
});

describe('16 位样板人物', () => {
  it('生平 80~150 字，且有性格、志向、关系、五类台词', () => {
    expect(SAMPLE_IDS.length).toBe(16);
    for (const id of SAMPLE_IDS) {
      const l = LORE[id]!;
      const n = [...l.bio].length;
      expect(n, `${GENERALS[id]!.name} 生平字数 ${n}`).toBeGreaterThanOrEqual(80);
      expect(n, `${GENERALS[id]!.name} 生平字数 ${n}`).toBeLessThanOrEqual(150);
      expect(l.traits.length).toBeGreaterThanOrEqual(1);
      for (const t of l.traits) expect(TRAIT_DESC[t]).toBeDefined();
      expect(l.ambition.text.length).toBeGreaterThan(8);
      expect(l.relations.length).toBeGreaterThanOrEqual(1);
      for (const r of l.relations) { expect(GENERALS[r.with]).toBeDefined(); expect(r.with).not.toBe(id); expect(r.note.length).toBeGreaterThan(5); }
      for (const k of ['enter', 'sortie', 'skill', 'captured', 'fall'] as const) expect(l.lines[k].length).toBeGreaterThan(1);
      expect(l.exclusiveSkill).toBeDefined();
      expect(SKILLS[l.exclusiveSkill!]!.req.lv).toBe(99);
    }
  });
  it('关系是双向可查的；通用人物也有完整结构', () => {
    expect(relation(2, 10)?.kind).toBe('kin');
    expect(relation(10, 2)?.kind).toBe('kin');
    expect(relation(8, 11)?.kind).toBe('feud');
    expect(relation(20, 40)).toBeNull();
    for (const g of GENERALS.slice(16, 40)) { const l = loreOf(g.id); expect(l.bio.length).toBeGreaterThan(30); expect(l.lines.skill.length).toBeGreaterThan(1); }
  });
  it('苍岚国班底开局固定归属苍岚国', () => {
    for (const seed of [1, 2, 3]) {
      const s = mkGame(0, 2, seed);
      for (const id of CAST[2]!) { expect(s.generals[id]!.faction).toBe(2); expect(s.generals[id]!.status).toBe('active'); }
    }
  });
});

describe('性格与关系影响玩法', () => {
  it('同阵羁绊：亲族/师徒/同袍同阵攻防 +3%/人，上限 9%，重义加倍', () => {
    expect(bondBonus(14, [10, 14])).toBeCloseTo(0.03 * traitMods(14).bond, 5); // 祝云岫（勇烈好名）与父亲
    expect(bondBonus(11, [11, 2, 15])).toBeCloseTo(Math.min(0.09, 0.06 * traitMods(11).bond), 5); // 牧野风重义
    expect(traitMods(11).bond).toBe(2);
    expect(bondBonus(11, [11])).toBe(0);
    expect(bondBonus(12, [12, 9])).toBeCloseTo(0.03 * traitMods(12).bond, 5); // 孤傲减半
    expect(traitMods(12).bond).toBe(0.5);
  });
  it('战斗构建时带入羁绊与性格加成', () => {
    const s = mkGame(0, 2, 1);
    const city = s.cities.find((c) => c.owner === 2 && generalsInCity(s, c.id, 2).some((g) => g.id === 10))!;
    for (const id of [10, 14]) { const g = s.generals[id]!; g.loc = city.id; g.troops = 600; }
    const target = s.cities.find((c) => c.owner !== 2 && c.id !== city.id)!;
    const r = dispatchArmy(s, city.id, [10, 14], target.id);
    // 目标不一定相邻，直接构造待决战斗
    expect(r.ok).toBe(true);
    const setup = buildSetup(s, { kind: 'siege', armyA: r.army!.id, cityId: target.id });
    const mine = setup.sides.find((x) => x.generals.some((g) => g.id === 10))!;
    const a = mine.generals.find((g) => g.id === 10)!;
    const b = mine.generals.find((g) => g.id === 14)!;
    expect(a.atkMul).toBeGreaterThanOrEqual(0.03);
    expect(b.atkMul).toBeGreaterThanOrEqual(0.03 + traitMods(14).atk - 1e-9);
    expect(a.defMul).toBeGreaterThanOrEqual(0.03);
  });
  it('旧怨者同城，双方忠诚每月下降；分开则不受影响', () => {
    const s = mkGame(0, 2, 1);
    const c = s.cities.find((x) => x.owner === 2)!;
    for (const id of [11, 8]) { const g = s.generals[id]!; g.status = 'active'; g.faction = 2; g.loc = c.id; g.armyId = -1; g.loyalty = 80; }
    applyFeuds(s);
    expect(s.generals[11]!.loyalty).toBeLessThan(80);
    expect(s.generals[8]!.loyalty).toBeLessThan(80); // 双方都受影响（此处屠磐已不是君主）
    const other = s.cities.find((x) => x.owner === 2 && x.id !== c.id)!;
    s.generals[11]!.loc = other.id; s.generals[11]!.loyalty = 80;
    applyFeuds(s);
    expect(s.generals[11]!.loyalty).toBe(80);
  });
  it('招降：忠直更难；俘获方有其亲友更易；与俘获方君主有旧怨更难', () => {
    const s = mkGame(0, 0, 1);
    // 祝承烈（忠直，亲族岑远岚）被玄霜盟俘获：无亲友
    const g10 = s.generals[10]!;
    const base = recruitMod(s, g10, 0);
    expect(base).toBeLessThan(0);
    // 被苍岚国（有其外甥岑远岚/亲儿子）俘获时，修正更高
    const toKin = recruitMod(s, g10, 2);
    expect(toKin).toBeGreaterThan(base);
    // 牧野风被岩骨部（君主屠磐为旧怨）俘获
    const g11 = s.generals[11]!;
    expect(recruitMod(s, g11, 8)).toBeLessThan(recruitMod(s, g11, 2));
  });
  it('招降成功率受性格与关系影响（统计）', () => {
    const rate = (captor: number) => {
      let ok = 0; const n = 120;
      for (let i = 0; i < n; i++) {
        const s = mkGame(0, captor, 100 + i);
        const city = s.cities.find((c) => c.owner === captor)!;
        const g = s.generals[10]!; g.status = 'active'; g.faction = 0; g.loc = city.id;
        captureGeneral(s, g, captor, city.id);
        g.loyalty = 70;
        cmdCaptive(s, city.id, 10, 'recruit');
        if (g.status === 'active' && g.faction === captor) ok++;
      }
      return ok / n;
    };
    expect(rate(2)).toBeGreaterThan(rate(3)); // 苍岚国有其外甥与独子，更易招降
  });
  it('志向达成：忠诚 +20 并解锁专属技', () => {
    const s = mkGame(0, 2, 1);
    const g = s.generals[11]!;
    g.kills = 2600; g.loyalty = 70; g.skills = [1, 2, 3, 4];
    checkAmbitions(s);
    expect(g.ambitionDone).toBe(true);
    expect(g.loyalty).toBe(90);
    expect(g.skills).toContain(47);
    expect(g.skills.length).toBe(4);
    checkAmbitions(s);
    expect(g.loyalty).toBe(90); // 不重复
  });
  it('每月推进会触发羁绊/志向结算而不抛错', () => {
    const s = mkGame(0, 2, 4);
    for (let i = 0; i < 90; i++) advanceDay(s, true);
    expect(s.generals.every((g) => Number.isFinite(g.loyalty))).toBe(true);
  });
});
