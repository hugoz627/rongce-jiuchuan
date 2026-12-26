/** 无界面全 AI 模拟：每个剧本多个固定种子，跑到统一或年限。 */
import { createGame } from '../src/core/world';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { SCENARIOS } from '../src/data/scenarios';
import { FACTIONS } from '../src/data/factions';
import { GameState } from '../src/core/types';

export interface SimStats {
  scenario: number; seed: number; endedYear: number; ended: string; winner: string; battles: number; captures: number;
  alive: number; issues: string[]; stagnantYears: number; ms: number; minCities: number;
}

export function checkInvariants(s: GameState): string[] {
  const out: string[] = [];
  for (const c of s.cities) {
    for (const k of ['farm', 'commerce', 'wall', 'loyalty', 'pop', 'food', 'reserve'] as const) {
      const v = c[k];
      if (!Number.isFinite(v)) out.push(`NaN ${k} @${c.id}`);
      else if (v < 0) out.push(`负数 ${k}=${v} @${c.id}`);
    }
  }
  for (const f of s.factions) {
    if (!Number.isFinite(f.treasury)) out.push(`NaN 国库 @${f.id}`);
    else if (f.treasury < 0) out.push(`国库为负 ${f.treasury} @${f.id}`);
  }
  for (const g of s.generals) {
    for (const k of ['troops', 'wu', 'zhi', 'lv', 'loyalty', 'exp'] as const) {
      const v = g[k];
      if (!Number.isFinite(v)) out.push(`NaN ${k} @${g.name}`);
      else if (v < 0) out.push(`负数 ${k}=${v} @${g.name}`);
    }
  }
  return out;
}

export function simulate(scenario: number, seed: number, maxYears?: number, verbose = false): SimStats {
  const t0 = Date.now();
  const sc = SCENARIOS[scenario]!;
  const player = sc.factions[seed % sc.factions.length]!;
  const s = createGame(scenario, player, 'normal', seed);
  const issues: string[] = [];
  const limit = (maxYears ?? sc.yearLimit) * 360 + 5;
  let lastChange = 0;
  let maxStag = 0;
  let owners = s.cities.map((c) => c.owner).join(',');
  const minCities = 99;
  for (let d = 0; d < limit && !s.ending; d++) {
    const r = advanceDay(s, true);
    if (r.pending.length) resolveAllAuto(s, r.pending);
    if ((s as GameState).ending?.kind === 'defeat' && s.factions.filter((f) => f.alive).length > 1) {
      // 托管玩家势力已灭亡：改由其他势力继续，直至统一
      s.ending = null;
      const alive = s.factions.filter((f) => f.alive);
      alive.sort((a, b) => s.cities.filter((c) => c.owner === b.id).length - s.cities.filter((c) => c.owner === a.id).length);
      s.factions.forEach((f) => { f.isPlayer = false; });
      s.player = alive[0]!.id;
      alive[0]!.isPlayer = true;
    }
    if (r.newMonth) {
      const iss = checkInvariants(s);
      if (iss.length) { issues.push(...iss.slice(0, 3).map((x) => `${s.year}/${s.month} ${x}`)); if (issues.length > 10) break; }
      const o = s.cities.map((c) => c.owner).join(',');
      if (o !== owners) { owners = o; lastChange = s.stats.monthsPlayed; }
      maxStag = Math.max(maxStag, (s.stats.monthsPlayed - lastChange) / 12);
      const counts = new Map<number, number>();
      for (const c of s.cities) counts.set(c.owner, (counts.get(c.owner) ?? 0) + 1);
      void counts;
      if (verbose && s.month === 1) console.log(`  年${s.year} 势力:${s.factions.filter((f) => f.alive).map((f) => FACTIONS[f.id]!.name + s.cities.filter((c) => c.owner === f.id).length).join(' ')}`);
    }
    if (d > 20 && s.armies.length > 60) { issues.push('部队数量异常'); break; }
  }
  const ending = s.ending as GameState['ending'] | null as any;
  const winner = ending && ending.winner >= 0 ? FACTIONS[ending.winner]!.name : '-';
  const alive = s.factions.filter((f) => f.alive).length;
  return {
    scenario, seed, endedYear: s.year - s.startYear, ended: ending ? ending.kind : 'limit', winner, battles: s.stats.battles,
    captures: s.stats.captures, alive, issues, stagnantYears: Math.round(maxStag), ms: Date.now() - t0, minCities,
  };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/sim.ts')) {
  const seeds = (process.env.SEEDS ?? '1,2,3,4,5').split(',').map(Number);
  const scs = process.env.SC ? process.env.SC.split(',').map(Number) : SCENARIOS.map((x) => x.id);
  const years = process.env.YEARS ? Number(process.env.YEARS) : undefined;
  const rows: SimStats[] = [];
  for (const sc of scs) for (const sd of seeds) {
    const r = simulate(sc, sd, years, process.env.VERBOSE === '1');
    rows.push(r);
    console.log(`剧本${sc} 种子${sd}: ${r.ended} 第${r.endedYear}年 赢家=${r.winner} 战斗${r.battles} 占城${r.captures} 存活势力${r.alive} 最长僵持${r.stagnantYears}年 ${r.ms}ms${r.issues.length ? ' 问题:' + r.issues.join(';') : ''}`);
  }
  const unified = rows.filter((r) => r.winner !== '-').length;
  console.log(`\n共 ${rows.length} 局，统一 ${unified} 局，问题 ${rows.filter((r) => r.issues.length).length} 局`);
}
