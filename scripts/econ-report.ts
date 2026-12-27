/** 经济对照报告：读入 econ-curve 输出的若干 JSON，按（玩家类型 × 难度）汇总玩家与“同规模 AI”的城池、兵力、城防增长。
 *  用法：npx tsx scripts/econ-report.ts docs/economy/a.json docs/economy/b.json … [> 报告.md]
 *  同规模 AI：同一局里开局城池数与玩家势力相差不超过 1 座的 AI 势力（没有就取全部 AI）。
 *  倍数 = 该月数值 ÷ 开局数值，对各局取平均。
 */
import { readFileSync } from 'node:fs';
import type { CurveRun, FacRow } from './econ-curve';

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '-');

export interface Cell { cities: [number, number]; troops: [number, number]; wall: [number, number]; front: [number, number]; income: [number, number]; n: number; lost: number }

/** [玩家, 同规模 AI] 在第 m 月的平均 */
export function cell(runs: CurveRun[], m: number): Cell {
  const out: Cell = { cities: [0, 0], troops: [0, 0], wall: [0, 0], front: [0, 0], income: [0, 0], n: 0, lost: 0 };
  const acc: Record<string, [number[], number[]]> = { cities: [[], []], troops: [[], []], wall: [[], []], front: [[], []], income: [[], []] };
  for (const r of runs) {
    if (r.months.length <= m) continue;
    const base = r.months[0]!;
    const me0 = base.find((x) => x.f === r.player);
    if (!me0) continue;
    const peers = base.filter((x) => x.f !== r.player && Math.abs(x.cities - me0.cities) <= 1).map((x) => x.f);
    const ids = peers.length ? peers : base.filter((x) => x.f !== r.player).map((x) => x.f);
    const row = (f: number): { b: FacRow; c: FacRow | undefined } => ({ b: base.find((x) => x.f === f)!, c: r.months[m]!.find((x) => x.f === f) });
    const put = (k: keyof typeof acc, side: 0 | 1, b: number, c: number, abs = false) => { if (abs) acc[k]![side].push(c); else if (b > 0) acc[k]![side].push(c / b); };
    const mine = row(r.player);
    out.n++;
    if (!mine.c) out.lost++;
    const cc = mine.c ?? { cities: 0, income: 0, troops: 0, wall: 0, frontWall: 0, frontTroops: 0, gold: 0, f: r.player };
    put('cities', 0, 0, cc.cities, true); put('troops', 0, mine.b.troops, cc.troops); put('wall', 0, mine.b.wall, cc.wall); put('front', 0, mine.b.frontWall, cc.frontWall); put('income', 0, mine.b.income, cc.income);
    for (const f of ids) {
      const x = row(f);
      const c = x.c ?? { cities: 0, income: 0, troops: 0, wall: 0, frontWall: 0, frontTroops: 0, gold: 0, f };
      put('cities', 1, 0, c.cities, true); put('troops', 1, x.b.troops, c.troops); put('wall', 1, x.b.wall, c.wall); put('front', 1, x.b.frontWall, c.frontWall); put('income', 1, x.b.income, c.income);
    }
  }
  for (const k of Object.keys(acc) as Array<'cities' | 'troops' | 'wall' | 'front' | 'income'>) out[k] = [avg(acc[k]![0]), avg(acc[k]![1])];
  return out;
}

export function table(runs: CurveRun[], months: number[]): string[] {
  const lines = ['| 玩家 | 难度 | 局数 | 月 | 城池 玩家 / 同规模AI | 兵力× 玩家 / AI | 城防× 玩家 / AI | 前线城防× 玩家 / AI | 收入× 玩家 / AI |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  const kinds = ['casual', 'delegate', 'expert'];
  const names: Record<string, string> = { casual: '少量操作（每月3–5条）', delegate: '全部委任', expert: '熟练操作' };
  for (const diff of ['easy', 'normal', 'hard']) for (const kind of kinds) {
    const rs = runs.filter((r) => r.kind === kind && r.difficulty === diff);
    if (!rs.length) continue;
    for (const m of months) {
      const c = cell(rs, m);
      lines.push(`| ${names[kind]} | ${({ easy: '平定', normal: '逐鹿', hard: '天劫' } as Record<string, string>)[diff]} | ${c.n} | ${m} | ${f1(c.cities[0])} / ${f1(c.cities[1])} | ${f2(c.troops[0])} / ${f2(c.troops[1])} | ${f2(c.wall[0])} / ${f2(c.wall[1])} | ${f2(c.front[0])} / ${f2(c.front[1])} | ${f2(c.income[0])} / ${f2(c.income[1])} |`);
    }
  }
  return lines;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/econ-report.ts')) {
  const runs: CurveRun[] = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as CurveRun[]);
  const max = Math.max(...runs.map((r) => r.months.length - 1));
  console.log(table(runs, [12, 24, 36, 60].filter((m) => m <= max)).join('\n'));
  console.log('\n“局数”只统计该月仍在进行的局；玩家覆灭或天下统一的局提前结束，不再计入后面的月份。提前结束的局数：\n');
  console.log('| 玩家 | 难度 | 总局数 | 玩家覆灭 | 其余提前结束 |\n| --- | --- | --- | --- | --- |');
  for (const diff of ['easy', 'normal', 'hard']) for (const kind of ['casual', 'delegate', 'expert']) {
    const rs = runs.filter((r) => r.kind === kind && r.difficulty === diff);
    if (!rs.length) continue;
    const early = rs.filter((r) => r.months.length - 1 < max);
    const dead = early.filter((r) => !r.months[r.months.length - 1]!.some((x) => x.f === r.player)).length;
    console.log(`| ${({ casual: '少量操作', delegate: '全部委任', expert: '熟练操作' } as Record<string, string>)[kind]} | ${({ easy: '平定', normal: '逐鹿', hard: '天劫' } as Record<string, string>)[diff]} | ${rs.length} | ${dead} | ${early.length - dead} |`);
  }
}
