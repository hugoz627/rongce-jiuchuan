/** 主线模拟：每个势力 × 其出现的剧本 × 多个种子，用任务托管跑到结局或势力灭亡。
 *  用法：SEEDS=1,2,3 F=0,3 SC=0,1 DIFF=easy PICK=cs5:tend,sy5:far（指定抉择） npx tsx scripts/story-sim.ts [输出.json] */
import { writeFileSync } from 'node:fs';
import { createGame } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { SCENARIOS } from '../src/data/scenarios';
import { FACTIONS } from '../src/data/factions';
import { ENDINGS, STORY_OF, questDef } from '../src/data/quests';
import { checkInvariants } from './sim';

export interface StoryRun {
  scenario: number; faction: number; seed: number; ending: string; code: number; result: 'ending' | 'destroyed' | 'unified' | 'stuck';
  years: number; main: string[]; done: number; failed: number; personalDone: number; personalAll: number; dispatchDone: number; dispatchAll: number; maxMainActive: number; idleDays: number; issues: string[]; ms: number;
}

export function runStory(scenario: number, faction: number, seed: number, maxYears = 20, difficulty: 'easy' | 'normal' | 'hard' = 'normal', pick: Record<string, string> = {}): StoryRun {
  const t0 = Date.now();
  const s = createGame(scenario, faction, difficulty, seed);
  const st = STORY_OF[faction]!;
  let maxMainActive = 0, idle = 0, idleDays = 0;
  const issues: string[] = [];
  const won = () => st.endings.find((e) => s.story['end_' + e.id]);
  let d = 0;
  for (; d < maxYears * 360 && !s.ending && !won(); d++) {
    const r = advanceDay(s, 'quest', pick);
    if (r.pending.length) resolveAllAuto(s, r.pending);
    const act = s.quests.filter((q) => q.status === 'active' && questDef(q.def)?.layer === 'main').length;
    maxMainActive = Math.max(maxMainActive, act);
    // 主线既无进行中的章节、也无待演的场景，即为“卡死”
    if (s.absDay > 40 && act === 0 && !s.pendingScenes.length && !won()) idle++; else idle = 0;
    idleDays = Math.max(idleDays, idle);
    if (r.newMonth) issues.push(...checkInvariants(s).slice(0, 2));
    if (issues.length > 4) break;
  }
  const e = won();
  const of = (layer: string) => s.quests.filter((q) => (questDef(q.def)?.layer ?? 'dispatch') === layer);
  const main = of('main');
  return {
    scenario, faction, seed, ending: e?.name ?? '-', code: e?.code ?? 0,
    result: e ? 'ending' : s.ending ? (s.factions[faction]!.alive ? 'unified' : 'destroyed') : !s.factions[faction]!.alive ? 'destroyed' : 'stuck',
    years: Math.round((s.absDay / 360) * 10) / 10, main: main.map((q) => q.def + (q.status === 'done' ? '√' : q.status === 'failed' ? '×' : '…')),
    done: main.filter((q) => q.status === 'done').length, failed: main.filter((q) => q.status === 'failed').length,
    personalDone: of('personal').filter((q) => q.status === 'done').length, personalAll: of('personal').length,
    dispatchDone: of('dispatch').filter((q) => q.status === 'done').length, dispatchAll: of('dispatch').length,
    maxMainActive, idleDays, issues, ms: Date.now() - t0,
  };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/story-sim.ts')) {
  const list = (v: string | undefined, d: number[]) => (v ? v.split(',').map(Number) : d);
  const rows: StoryRun[] = [];
  for (const sc of list(process.env.SC, SCENARIOS.map((x) => x.id))) for (const f of list(process.env.F, SCENARIOS[sc]!.factions)) {
    if (!SCENARIOS[sc]!.factions.includes(f)) continue;
    for (const sd of list(process.env.SEEDS, [1, 2, 3])) {
      const r = runStory(sc, f, sd, 20, (process.env.DIFF as 'easy' | undefined) ?? 'normal', Object.fromEntries((process.env.PICK ?? '').split(',').filter(Boolean).map((x) => x.split(':') as [string, string])));
      rows.push(r);
      console.log(`剧本${sc} ${FACTIONS[f]!.name} 种子${sd}: ${r.result} ${r.ending} ${r.years}年 主线[${r.main.join(' ')}] 个人${r.personalDone}/${r.personalAll} 军情${r.dispatchDone}/${r.dispatchAll} 并行主线≤${r.maxMainActive} ${r.ms}ms${r.issues.length ? ' 问题:' + r.issues.join(';') : ''}`);
    }
  }
  void ENDINGS;
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows));
}
