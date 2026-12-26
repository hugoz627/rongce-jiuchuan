/** 经济曲线对照：同一开局下，逐月记录玩家势力与各 AI 势力的收入、兵力、城防、城池数。
 *  用法：KIND=casual DIFF=normal SC=0 SEEDS=1,2,3 MONTHS=36 npx tsx scripts/econ-curve.ts [输出.json]
 *  KIND：casual（每月 3–5 条命令）| expert | delegate | ai（玩家势力也由 AI 接管，作对照）
 */
import { writeFileSync } from 'node:fs';
import { createGame, ownerCities, generalsInCity } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { cityIncome } from '../src/core/economy';
import { runAI } from '../src/core/ai';
import { DIFFICULTY_INFO } from '../src/core/world';
import { SCENARIOS } from '../src/data/scenarios';
import { NEIGHBORS } from '../src/data/map';
import { GameState } from '../src/core/types';
import { PlayerKind, casualMonth, casualQuota, delegateMonth, goldOf } from './econ-players';

export interface FacRow { f: number; cities: number; income: number; troops: number; wall: number; frontWall: number; frontTroops: number; gold: number }
export interface CurveRun { scenario: number; seed: number; player: number; kind: PlayerKind; difficulty: string; months: FacRow[][]; cmds: number[]; idleWaste: number[] }

export function snapshot(s: GameState): FacRow[] {
  return s.factions.filter((f) => f.alive).map((f) => {
    const cs = ownerCities(s, f.id);
    const front = cs.filter((c) => NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner !== f.id));
    const trp = (cid: number, owner: number) => s.cities[cid]!.reserve + generalsInCity(s, cid, owner).reduce((a, g) => a + g.troops, 0);
    return {
      f: f.id, cities: cs.length, income: cs.reduce((a, c) => a + cityIncome(s, c), 0),
      troops: cs.reduce((a, c) => a + trp(c.id, f.id), 0) + s.generals.filter((g) => g.status === 'active' && g.faction === f.id && g.armyId >= 0).reduce((a, g) => a + g.troops, 0),
      wall: cs.reduce((a, c) => a + c.wall, 0), frontWall: front.reduce((a, c) => a + c.wall, 0), frontTroops: front.reduce((a, c) => a + trp(c.id, f.id), 0), gold: goldOf(s, f.id),
    };
  });
}

/** 玩家侧：每月初（月结之后）执行一次 */
export function playerTurn(s: GameState, kind: PlayerKind): number {
  if (kind === 'casual') return casualMonth(s, casualQuota(s));
  if (kind === 'expert') { runAI(s, s.player, { think: 1 }); return -1; }
  if (kind === 'delegate') return delegateMonth(s);
  return 0;
}

export function runCurve(scenario: number, seed: number, kind: PlayerKind, difficulty: 'easy' | 'normal' | 'hard', months = 36): CurveRun {
  const sc = SCENARIOS[scenario]!;
  const player = sc.factions[seed % sc.factions.length]!;
  const s = createGame(scenario, player, difficulty, seed);
  if (kind === 'ai') s.factions[player]!.isPlayer = false; // 按难度原样接管（含思考概率）
  const out: CurveRun = { scenario, seed, player, kind, difficulty, months: [snapshot(s)], cmds: [], idleWaste: [] };
  const act = (): void => {
    out.cmds.push(playerTurn(s, kind));
  };
  act();
  let m = 0;
  for (let d = 0; d < months * 30 + 2 && !s.ending && m < months; d++) {
    const r = advanceDay(s, kind === 'ai' ? true : false);
    if (r.pending.length) resolveAllAuto(s, r.pending);
    if (r.newMonth) { m++; out.months.push(snapshot(s)); act(); }
  }
  return out;
}

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/** 汇总：玩家 / AI 均值 在指定月份相对开局的倍数 */
export function summarize(runs: CurveRun[], at: number[]): string[] {
  const lines: string[] = [];
  for (const k of ['income', 'troops', 'wall', 'frontWall', 'frontTroops'] as const) {
    for (const mo of at) {
      const pl: number[] = []; const ai: number[] = [];
      for (const r of runs) {
        if (r.months.length <= mo) continue;
        const base = r.months[0]!;
        for (const row of r.months[mo]!) {
          const b = base.find((x) => x.f === row.f);
          if (!b || !b[k]) continue;
          (row.f === r.player ? pl : ai).push(row[k] / b[k]);
        }
      }
      lines.push(`${k} 第${mo}月 玩家×${avg(pl).toFixed(2)} AI×${avg(ai).toFixed(2)}`);
    }
  }
  return lines;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/econ-curve.ts')) {
  const list = (v: string | undefined, d: number[]) => (v ? v.split(',').map(Number) : d);
  const kind = (process.env.KIND ?? 'casual') as PlayerKind;
  const diff = (process.env.DIFF ?? 'normal') as 'easy' | 'normal' | 'hard';
  if (process.env.OVR) Object.assign(DIFFICULTY_INFO[diff], JSON.parse(process.env.OVR)); // 调参实验：临时覆盖难度参数
  const months = Number(process.env.MONTHS ?? 36);
  const runs: CurveRun[] = [];
  for (const sc of list(process.env.SC, [0])) for (const sd of list(process.env.SEEDS, [1, 2, 3])) {
    const r = runCurve(sc, sd, kind, diff, months);
    runs.push(r);
    const last = r.months[r.months.length - 1]!;
    const me = last.find((x) => x.f === r.player);
    console.log(`剧本${sc} 种子${sd} 玩家势力${r.player} ${kind}/${diff} 末月城${me?.cities ?? 0} 兵${me?.troops ?? 0} 城防${me?.wall ?? 0} 平均命令${avg(r.cmds.filter((x) => x >= 0)).toFixed(1)}`);
  }
  console.log(summarize(runs, [6, 12, 24, 36].filter((x) => x <= months)).join('\n'));
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(runs));
}
