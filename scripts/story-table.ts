/** 把 story-sim 的 JSON 汇成统计表：npx tsx scripts/story-table.ts a.json b.json > docs/story-sim.md */
import { readFileSync } from 'node:fs';
import type { StoryRun } from './story-sim';
import { FACTIONS } from '../src/data/factions';
import { SCENARIOS } from '../src/data/scenarios';
import { STORIES, STORY_OF } from '../src/data/quests';
const rows = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as StoryRun[]).sort((a, b) => a.scenario - b.scenario || a.faction - b.faction || a.seed - b.seed);
const out: string[] = ['# 主线模拟统计', '', '由任务托管（只用普通指令，不改数值）代替玩家，难度“逐鹿”，跑到结局或亡国为止。复现：`npx tsx scripts/story-sim.ts`，本表由 `scripts/story-table.ts` 生成。托管只会照条件逐项下令，不会取舍，也没有请真人试玩过，所以成功率只能说明“规则下做得到”，不能当作实际难度。', ''];
const n = (f: (r: StoryRun) => boolean) => rows.filter(f).length;
out.push(`共 ${rows.length} 局：走到结局 ${n((r) => r.result === 'ending')}（成功结局 ${n((r) => r.code === 1 || r.code === 2)}、失败结局 ${n((r) => r.code === 3)}），亡国终止 ${n((r) => r.result === 'destroyed')}，提前统一 ${n((r) => r.result === 'unified')}，**卡死 ${n((r) => r.result === 'stuck')}**；同时进行的主线最多 ${Math.max(...rows.map((r) => r.maxMainActive))} 条；两章之间空档最长 ${Math.max(...rows.map((r) => r.idleDays))} 日；数值异常 ${n((r) => r.issues.length > 0)} 局。`, '');
out.push('## 按势力', '', '| 势力 | 局数 | 成功结局 | 失败结局 | 亡国 | 主线章节完成率 | 个人任务完成 | 军情完成 | 平均用时 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
const sum = (a: StoryRun[], k: (r: StoryRun) => number) => a.reduce((x, r) => x + k(r), 0); const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '—');
for (const s of STORIES) { const a = rows.filter((r) => r.faction === s.faction); if (!a.length) continue; const e = s.endings.map((x) => [x, a.filter((r) => r.ending === x.name).length] as const); out.push(`| ${FACTIONS[s.faction]!.name}《${s.name}》 | ${a.length} | ${e.filter(([x]) => x.code !== 3).map(([x, c]) => `${x.name} ${c}`).join('、')} | ${e.filter(([x]) => x.code === 3).map(([x, c]) => `${x.name} ${c}`).join('')} | ${a.filter((r) => r.result === 'destroyed').length} | ${pct(sum(a, (r) => r.done), sum(a, (r) => r.done + r.failed))} | ${sum(a, (r) => r.personalDone)}/${sum(a, (r) => r.personalAll)} | ${sum(a, (r) => r.dispatchDone)}/${sum(a, (r) => r.dispatchAll)} | ${(sum(a, (r) => r.years) / a.length).toFixed(1)} 年 |`); }
out.push('', '## 逐局', '', '| 剧本 | 势力 | 种子 | 结果 | 用时 | 主线经过（√ 成 × 败） |', '| --- | --- | --- | --- | --- | --- |');
for (const r of rows) out.push(`| ${SCENARIOS[r.scenario]!.name} | ${FACTIONS[r.faction]!.name} | ${r.seed} | ${r.result === 'ending' ? r.ending : r.result === 'destroyed' ? '亡国' : r.result === 'unified' ? '提前统一' : '卡死'} | ${r.years} 年 | ${r.main.join(' ')} |`);
void STORY_OF; console.log(out.join('\n'));
