/** 生成 docs/portrait-prompts.json：[{id, name, prompt}]，prompt 为 40–70 词的英文人物描述（不含画风）。
 *  年龄与性别取自武将数据。用法：npx tsx scripts/build-prompts.ts */
import { writeFileSync } from 'node:fs';
import { GENERALS } from '../src/data/generals';
import { EN_A } from './prompts/en-a';
import { EN_B } from './prompts/en-b';

export interface PortraitPrompt { id: number; name: string; prompt: string }
const article = (n: number) => (n === 8 || n === 11 || n === 18 || (n >= 80 && n < 90) ? 'An' : 'A');
export function buildPrompts(): PortraitPrompt[] {
  const body: Record<number, string> = { ...EN_A, ...EN_B };
  return GENERALS.map((g) => ({ id: g.id, name: g.name, prompt: `${article(g.age)} ${g.age}-year-old ${g.age < 25 ? 'young ' : ''}${g.female ? 'woman' : 'man'}, ${body[g.id]}.` }));
}
export const promptJson = (): string => '[\n' + buildPrompts().map((p) => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n';
if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/build-prompts.ts')) { writeFileSync('docs/portrait-prompts.json', promptJson()); console.log('已写出', buildPrompts().length, '条'); }
