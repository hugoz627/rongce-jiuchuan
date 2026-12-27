/** 模拟用的几类“玩家”：只用游戏里真实可用的指令，按每月命令条数计量操作量。
 *  casual   普通人：每月只下 3–5 条命令（征兵、编成、修城、开发、出征各算一条）
 *  expert   熟练：每月逐城逐人操作，与旧版“战略 AI 全力运转”等价（think=1）
 *  delegate 全部委任：各城交给太守按设定自动处理；玩家自己每月只下 1–2 条军事命令（出征/调兵）
 *  ai       对照：该势力由战略 AI 按难度原样接管
 */
import { GameState } from '../src/core/types';
import { effWu, effZhi, generalPower, generalsInCity, ownerCities, troopCap, cityDef } from '../src/core/world';
import { cmdAssign, cmdDevelop, cmdRecruit, cmdSetMode } from '../src/core/economy';
import { CityMode } from '../src/core/types';
import { dispatchArmy } from '../src/core/campaign';
import { cityDefense } from '../src/core/ai';
import { truceActive } from '../src/core/politics';
import { NEIGHBORS } from '../src/data/map';
import { hash32 } from '../src/core/rng';

export type PlayerKind = 'casual' | 'expert' | 'delegate' | 'ai';

/** 势力当前金钱（旧版按城、新版为国库，统一读取） */
export function goldOf(s: GameState, f: number): number {
  const t = (s.factions[f] as unknown as { treasury?: number }).treasury;
  if (typeof t === 'number') return t;
  return s.cities.reduce((a, c) => a + (c.owner === f ? ((c as unknown as { gold: number }).gold ?? 0) : 0), 0);
}

const hostileNb = (s: GameState, id: number) => NEIGHBORS[id]!.map((n) => s.cities[n]!).filter((n) => n.owner !== s.cities[id]!.owner && !truceActive(s, s.cities[id]!.owner, n.owner));

/** 普通玩家的一个月：最多 n 条命令。优先级：出征 > 前线征兵 > 编成 > 前线修城 > 首府商业 > 农业 */
export function casualMonth(s: GameState, n: number): number {
  const me = s.player;
  let used = 0;
  const mine = ownerCities(s, me);
  const border = mine.filter((c) => hostileNb(s, c.id).length > 0).sort((a, b) => cityDefense(s, a) - cityDefense(s, b));
  const idleBy = (cid: number, key: 'wu' | 'zhi') => generalsInCity(s, cid, me).filter((g) => !g.acted).sort((a, b) => (key === 'wu' ? effWu(s, b) - effWu(s, a) : effZhi(s, b) - effZhi(s, a)))[0];
  const tasks: Array<() => boolean> = [];
  // 1 出征：每两个月考虑一次，只在兵力明显占优时出手
  if ((s.stats.monthsPlayed & 1) === 0) tasks.push(() => attackIfStrong(s));
  // 2 前线征兵
  for (const c of border) tasks.push(() => { const g = idleBy(c.id, 'wu'); return !!g && c.reserve < 2200 && cmdRecruit(s, c.id, g.id).ok; });
  // 3 编成
  for (const c of border) for (const g of generalsInCity(s, c.id, me)) tasks.push(() => g.troops < troopCap(s, g) * 0.75 && c.reserve > 300 && cmdAssign(s, c.id, g.id, g.unit, troopCap(s, g), g.formation).ok);
  // 4 前线修城（只修最弱的两座）
  for (const c of border.slice(0, 2)) tasks.push(() => { const g = idleBy(c.id, 'zhi'); return !!g && cmdDevelop(s, c.id, g.id, 'wall').ok; });
  // 5 首府商业 / 农业
  const cap = [...mine].sort((a, b) => b.commerce - a.commerce)[0];
  if (cap) {
    tasks.push(() => { const g = idleBy(cap.id, 'zhi'); return !!g && cmdDevelop(s, cap.id, g.id, 'commerce').ok; });
    tasks.push(() => { const g = idleBy(cap.id, 'zhi'); return !!g && cmdDevelop(s, cap.id, g.id, 'farm').ok; });
  }
  // 6 其余城池挨个开发（普通人用完剩下的命令条数）
  for (const kind of ['commerce', 'farm', 'wall'] as const) for (const c of mine) tasks.push(() => { const g = idleBy(c.id, 'zhi'); return !!g && cmdDevelop(s, c.id, g.id, kind).ok; });
  for (const t of tasks) { if (used >= n) break; if (t()) used++; }
  return used;
}

function attackIfStrong(s: GameState): boolean {
  const me = s.player;
  if (s.armies.filter((a) => a.faction === me && a.kind === 'attack').length >= 1) return false;
  let best: { from: number; to: number; ratio: number; gens: number[] } | null = null;
  for (const c of ownerCities(s, me)) {
    const gens = generalsInCity(s, c.id, me).filter((g) => g.troops >= 250).sort((a, b) => generalPower(s, b) - generalPower(s, a));
    if (gens.length < 2) continue;
    const go = gens.slice(0, Math.max(1, gens.length - 1)).slice(0, 7);
    const force = go.reduce((a, g) => a + generalPower(s, g), 0);
    for (const t of hostileNb(s, c.id)) {
      const d = (cityDefense(s, t) * (1 + t.wall / 800) + 100);
      const ratio = force / d;
      if (ratio > 1.4 && (!best || ratio > best.ratio) && !s.armies.some((a) => a.faction === me && a.path[a.path.length - 1] === t.id) && c.food > go.reduce((a, g) => a + g.troops, 0) * 0.3) best = { from: c.id, to: t.id, ratio, gens: go.map((g) => g.id) };
    }
  }
  return !!best && dispatchArmy(s, best.from, best.gens, best.to).ok;
}

/** 全部委任：新得之城也设为“均衡”；玩家自己每月只下 1–2 条军事命令（出征、前线征兵） */
export function delegateMonth(s: GameState, mode: CityMode = 'balanced'): number {
  const me = s.player;
  let used = 0;
  for (const c of ownerCities(s, me)) if (c.mode === 'self') { cmdSetMode(s, c.id, mode); }
  if (attackIfStrong(s)) used++;
  const border = ownerCities(s, me).filter((c) => hostileNb(s, c.id).length > 0).sort((a, b) => cityDefense(s, a) - cityDefense(s, b));
  for (const c of border.slice(0, 1)) {
    const g = generalsInCity(s, c.id, me).filter((x) => !x.acted).sort((a, b) => effWu(s, b) - effWu(s, a))[0];
    if (g && c.reserve < 1500 && cmdRecruit(s, c.id, g.id).ok) used++;
  }
  return used;
}

/** 玩家当月命令条数：3–5 条，按月份取确定的伪随机数 */
export const casualQuota = (s: GameState): number => 3 + (hash32(`q${s.seed}-${s.stats.monthsPlayed}`) % 3);

export { cityDef };
