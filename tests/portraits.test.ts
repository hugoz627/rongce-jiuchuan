import { describe, it, expect } from 'vitest';
import { GENERALS } from '../src/data/generals';
import { designOf, RULER_DESIGNS, GENERAL_HINTS, signatureOf, validateDesign, autoDesign } from '../src/data/portraits';

describe('头像合理性', () => {
  it('全部武将的头像设计通过合理性校验（性别、年龄、须发、头饰与服装）', () => {
    const bad: string[] = [];
    for (const g of GENERALS) {
      const d = designOf(g.id);
      expect(d.female).toBe(g.female);
      if (d.age !== g.age && !RULER_DESIGNS[g.id]) bad.push(`${g.name}: 设计年龄 ${d.age} 与武将年龄 ${g.age} 不一致`);
      for (const p of validateDesign(d)) bad.push(`${g.name}: ${p}`);
    }
    expect(bad).toEqual([]);
  });
  it('女性不长胡子（拦截回归：柏素心、宓红绡及所有女性武将）', () => {
    for (const g of GENERALS.filter((x) => x.female)) expect(designOf(g.id).beard).toBe('none');
    expect(designOf(3).beard).toBe('none');
    expect(designOf(7).beard).toBe('none');
    expect(GENERALS.filter((x) => x.female).length).toBeGreaterThanOrEqual(10);
  });
  it('校验器本身能识别错误设计', () => {
    const base = designOf(3);
    expect(validateDesign({ ...base, beard: 'full' }).some((x) => x.includes('女性'))).toBe(true);
    expect(validateDesign({ ...designOf(2), age: 20, beard: 'long' }).length).toBeGreaterThan(0);
    expect(validateDesign({ ...designOf(2), age: 30, hairColor: 'white' }).length).toBeGreaterThan(0);
    expect(validateDesign({ ...designOf(9), age: 70, hairColor: 'black' }).length).toBeGreaterThan(0);
    expect(validateDesign({ ...designOf(2), head: 'helm', attire: 'robe' }).length).toBeGreaterThan(0);
  });
  it('10 位君主各有独立设计：角度含正面与左右四分之三侧，背景与服饰互不相同', () => {
    const rulers = Array.from({ length: 10 }, (_, i) => designOf(i));
    expect(new Set(rulers.map((d) => d.bg)).size).toBe(10);
    expect(new Set(rulers.map((d) => d.main)).size).toBe(10);
    expect(rulers.some((d) => d.yaw === 0)).toBe(true);
    expect(rulers.some((d) => d.yaw < -0.2)).toBe(true);
    expect(rulers.some((d) => d.yaw > 0.2)).toBe(true);
    expect(rulers.filter((d) => d.female).length).toBe(2);
  });
  it('6 名样板武将走通用生成器（非手工整套设计），并满足规则', () => {
    for (let id = 10; id <= 15; id++) { expect(RULER_DESIGNS[id]).toBeUndefined(); expect(GENERAL_HINTS[id]).toBeDefined(); expect(validateDesign(designOf(id))).toEqual([]); expect(designOf(id).age).toBe(GENERALS[id]!.age); }
  });
  it('通用生成器对任意武将、任意变体都满足规则', () => {
    for (const g of GENERALS) for (let v = 0; v < 6; v++) {
      const d = autoDesign(g, v);
      expect(validateDesign(d)).toEqual([]);
    }
    expect(new Set(GENERALS.map((g) => signatureOf(designOf(g.id)))).size).toBe(GENERALS.length);
  });
});
