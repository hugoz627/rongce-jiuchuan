import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildPrompts, promptJson } from '../scripts/build-prompts';
import { GENERALS } from '../src/data/generals';

const all = buildPrompts();
const words = (s: string) => s.split(/\s+/).filter(Boolean);
describe('立绘提示词', () => {
  it('docs/portrait-prompts.json 与源数据一致，格式固定为 [{id,name,prompt}]，170 人齐全', () => {
    const f = readFileSync('docs/portrait-prompts.json', 'utf8').replace(/\r\n/g, '\n');
    expect(f).toBe(promptJson());
    const j = JSON.parse(f) as Array<Record<string, unknown>>;
    expect(j.map((x) => x.id)).toEqual(GENERALS.map((g) => g.id));
    for (const x of j) { expect(Object.keys(x)).toEqual(['id', 'name', 'prompt']); expect(x.name).toBe(GENERALS[x.id as number]!.name); }
  });
  it('每条 40–70 个英文词，全英文，年龄性别与游戏一致，代词不矛盾', () => {
    for (const p of all) {
      const g = GENERALS[p.id]!; const n = words(p.prompt).length;
      expect(n, `${p.id} ${p.name} ${n} 词`).toBeGreaterThanOrEqual(40); expect(n, `${p.id} ${p.name} ${n} 词`).toBeLessThanOrEqual(70);
      expect(p.prompt).toMatch(/^[\x20-\x7e]+$/);
      expect(p.prompt.startsWith(`A ${g.age}-year-old`) || p.prompt.startsWith(`An ${g.age}-year-old`)).toBe(true);
      expect(/\bwoman\b/.test(p.prompt.slice(0, 40))).toBe(g.female);
      if (g.female) expect(p.prompt, p.name).not.toMatch(/\bhis\b|\bhim\b|\bbeard|moustache|clean-shaven/); else expect(p.prompt, p.name).not.toMatch(/\bher\b|\bshe\b/);
      if (g.age < 24) expect(p.prompt, p.name).not.toMatch(/grizzled|white beard|wrinkled|grey beard/);
    }
  });
  it('不含画风、真人、作品名与不合世界观的样式', () => {
    const bad = /in the style of|artstation|anime|manga|photoreal|unreal|octane|cinematic|oil painting|render|by artist|game|film|movie|novel|three kingdoms|samurai|ninja|knight|plate armor|\bcoat\b|sailing ship|monocle|glasses|shirtless|bare chest|topless|naked/i;
    for (const p of all) expect(p.prompt.replace(/game (piece|table)/g, ''), p.name).not.toMatch(bad);
  });
  it('彼此明显不同：任意两条的实词重合不超过四成，相邻人物更低；身份、姿态不重复', () => {
    const stop = new Set('a an the with and of in on his her one two at by to over under short long hair face armor beard clean-shaven black grey old young man woman eyes robe hand hands behind from yet but as for while small thin thick back'.split(' '));
    const bags = all.map((p) => new Set(words(p.prompt.toLowerCase().replace(/[.,]/g, '')).slice(3).filter((w) => !stop.has(w))));
    const sim = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.min(a.size, b.size); };
    for (let i = 0; i < bags.length; i++) for (let j = i + 1; j < bags.length; j++) expect(sim(bags[i]!, bags[j]!), `${all[i]!.name} / ${all[j]!.name}`).toBeLessThan(j === i + 1 ? 0.3 : 0.4);
    const role = all.map((p) => p.prompt.split(',')[1]); expect(new Set(role).size).toBe(role.length);
  });
});
