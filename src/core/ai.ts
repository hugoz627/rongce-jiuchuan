/** 战略 AI：月度决策。纯逻辑。 */
import { Rng } from './rng';
import { CityState, GameState, GeneralState } from './types';
import {
  DIFFICULTY_INFO, effZhi, effWu, generalPower, generalsInCity, ownerCities, rngOf, saveRng, troopCap, unitAvailable, captivesIn,
  freeGeneralsIn, cityDef, factionGenerals,
} from './world';
import {
  cityBesieged, cityIncome, cityUpkeep, cmdAssign, cmdBuild, cmdCaptive, cmdDevelop, cmdTax, cmdRelief, cmdGovernor, cmdHire, cmdLearn, cmdRecruit, cmdReward, cmdSearch, cmdTrain, cmdTruce,
} from './economy';
import { dispatchArmy, armyTroops } from './campaign';
import { FACTIONS } from '../data/factions';
import { NEIGHBORS, CITIES } from '../data/map';
import { UNITS } from '../data/units';
import { FORMATIONS } from '../data/formations';
import { GENERALS } from '../data/generals';
import { SKILLS } from '../data/skills';
import { canLearn, MAX_SKILLS } from './generals';
import { truceActive } from './politics';
import { ITEMS } from '../data/items';
import { infRes, noAttack } from './sandbox';

function hostileNeighbors(s: GameState, c: CityState): CityState[] {
  return NEIGHBORS[c.id]!.map((n) => s.cities[n]!).filter((n) => n.owner !== c.owner && !truceActive(s, c.owner, n.owner));
}
function enemyNeighbors(s: GameState, c: CityState): CityState[] {
  return NEIGHBORS[c.id]!.map((n) => s.cities[n]!).filter((n) => n.owner !== c.owner);
}

export function cityDefense(s: GameState, c: CityState): number {
  let d = c.reserve * 0.8;
  for (const g of generalsInCity(s, c.id, c.owner)) d += generalPower(s, g);
  return d;
}
function cityDefenseWithWall(s: GameState, c: CityState): number {
  return cityDefense(s, c) * (1 + c.wall / 800) + 100;
}

function pickUnit(s: GameState, c: CityState, g: GeneralState, rng: Rng, wantSiege: boolean): number {
  const opts = UNITS.filter((u) => unitAvailable(s, c, g, u.id));
  if (!opts.length) return 0;
  const pref = GENERALS[g.id]!.unit;
  if (opts.some((u) => u.id === pref) && rng.chance(0.6)) return pref;
  const pool = opts.filter((u) => u.id !== 7 || wantSiege || rng.chance(0.1));
  return rng.pick(pool).id;
}
function pickFormation(g: GeneralState, rng: Rng): number {
  const ok = FORMATIONS.filter((f) => g.lv >= (f.req.lv ?? 0) && g.zhi >= (f.req.zhi ?? 0));
  const good = ok.filter((f) => f.id !== 6 && f.id !== 4);
  return rng.pick(good.length ? good : ok).id;
}

/** 每月决策 */
export function runAI(s: GameState, f: number, opts: { think?: number } = {}): void {
  const rng = rngOf(s);
  const fs = s.factions[f]!;
  if (!fs.alive) return;
  const p = FACTIONS[f]!.personality;
  const think = opts.think ?? DIFFICULTY_INFO[s.difficulty].aiThink;
  const stagn = Math.min(0.6, Math.max(0, (s.flags['stagnation'] ?? 0) - 15) / 40);
  const cities = ownerCities(s, f);
  // ---- 各城内政：国库按全国需要分配给各城，不让一座城把钱花光 ----
  const floor = payrollFloor(s, f, AI_PAYROLL_MONTHS);
  const weights = budgetWeights(s, f, cities);
  const order = cities.map((c, i) => ({ c, w: weights[i]! }));
  let left = order.reduce((a, x) => a + x.w, 0);
  for (const { c, w } of order) {
    const budget = cityBudget(fs.treasury - floor, left > 0 ? w / left : 0);
    left -= w;
    if (!rng.chance(Math.min(1, think + 0.1))) continue;
    cityTurn(s, f, c, rng, p, { mode: 'balanced', floor, budget, tax: true });
  }
  // ---- 宝物分配 ----
  if (fs.stash.length && rng.chance(0.5)) distributeItems(s, f);
  // ---- 外交：被强敌环伺时求和 ----
  if (rng.chance(0.15 * think)) maybeTruce(s, f, rng);
  // ---- 调兵与协防 ----
  if (rng.chance(think)) reinforce(s, f);
  // ---- 进攻 ----
  if (rng.chance(think)) attackPlan(s, f, rng, p, stagn);
  saveRng(s, rng);
}

/** 委任：月末，亲自管理之外的城池由太守按所选方式，让空闲武将自动做事（亲自下的命令已先占用了武将，故优先）。 */
export function runDelegates(s: GameState): void {
  const f = s.player;
  const fs = s.factions[f]!;
  if (!fs.alive) return;
  const cities = ownerCities(s, f).filter((c) => c.mode !== 'self');
  if (!cities.length) return;
  const rng = rngOf(s);
  const p = FACTIONS[f]!.personality;
  const floor = Math.max(fs.floor, payrollFloor(s, f));
  const weights = budgetWeights(s, f, cities);
  let left = weights.reduce((a, x) => a + x, 0);
  cities.forEach((c, i) => {
    const w = weights[i]!;
    const budget = cityBudget(fs.treasury - floor, left > 0 ? w / left : 0, CITY_BUDGET_CAP);
    left -= w;
    cityTurn(s, f, c, rng, p, { mode: c.mode as CityPolicy['mode'], floor, budget, sustain: true });
  });
  saveRng(s, rng);
}

export interface CityPolicy {
  mode: 'balanced' | 'econ' | 'military' | 'wall';
  floor: number; // 国库保底：不得把国库花到这个数以下
  budget: number; // 本城本月可动用的金钱
  sustain?: boolean; // 征兵前核算长期军饷（委任为 true；AI 与托管者在战时不卡这一条）
  tax?: boolean; // 国库见底时是否允许征税（AI 允许，每月全国至多征一座城；玩家的委任不征税）
}

/** 一次征兵（至多约 700 人）带来的每月军饷 */
const RECRUIT_UPKEEP = 63;
/** 军饷安全垫月数：委任与 AI 都至少留足这么多个月的军饷在国库里 */
export const PAYROLL_MONTHS = 3;
/** AI（与模拟托管）的安全垫月数：手头本就不宽裕的小势力不能被它卡死，故比委任的玩家松一些；征兵前的长期结余核算两边相同 */
export const AI_PAYROLL_MONTHS = 1.5;
/** 委任时单座城每月至多动用“可花国库”的这一比例：只委任一座城时，它也花不光全国的钱（AI 的各城本就按权重分摊，不设此限） */
export const CITY_BUDGET_CAP = 0.35;
const cityBudget = (spendable: number, share: number, cap = 1): number => Math.max(0, spendable) * Math.min(share, cap);

/** 全国每月的军饷（金）与收入（不计围城），及两者之差 */
export function monthlyBalance(s: GameState, f: number): { income: number; upkeep: number; net: number } {
  let up = 0;
  let inc = 0;
  for (const c of ownerCities(s, f)) { up += cityUpkeep(s, c).gold; inc += cityBesieged(s, c) ? 0 : cityIncome(s, c); }
  return { income: inc, upkeep: up, net: inc - up };
}

/** 军饷安全垫：国库里至少留足 3 个月军饷（并补上月收入不抵军饷的缺口），免得欠饷逃兵 */
export function payrollFloor(s: GameState, f: number, months: number = PAYROLL_MONTHS): number {
  const b = monthlyBalance(s, f);
  return Math.max(Math.round(b.upkeep - b.income), Math.round(b.upkeep * months));
}

/** 各城分得预算的权重：前线 ×1.8，正被来袭 ×3，无人驻守的城为 0 */
function budgetWeights(s: GameState, f: number, cities: CityState[]): number[] {
  const attacked = new Set<number>();
  for (const a of s.armies) if (a.faction !== f && a.kind === 'attack') attacked.add(a.path[a.path.length - 1]!);
  return cities.map((c) => {
    if (!generalsInCity(s, c.id, f).length) return 0;
    return (hostileNeighbors(s, c).length > 0 ? 1.8 : 1) * (attacked.has(c.id) ? 1.7 : 1);
  });
}

/** 各委任方式对各类开支的偏好 */
const MODE_W: Record<CityPolicy['mode'], { farm: number; commerce: number; wall: number; recruit: number; build: Array<'barracks' | 'stable' | 'forge' | 'academy'> | null }> = {
  balanced: { farm: 1, commerce: 1, wall: 1, recruit: 1, build: null },
  econ: { farm: 1.35, commerce: 1.5, wall: 0.55, recruit: 0.6, build: ['academy', 'barracks', 'stable', 'forge'] },
  military: { farm: 0.8, commerce: 0.8, wall: 0.8, recruit: 1.6, build: ['barracks', 'forge', 'stable', 'academy'] },
  wall: { farm: 0.8, commerce: 0.8, wall: 2.4, recruit: 1.1, build: ['barracks', 'stable', 'forge', 'academy'] },
};

function cityTurn(s: GameState, f: number, c: CityState, rng: Rng, p: (typeof FACTIONS)[number]['personality'], pol: CityPolicy): void {
  const gens = generalsInCity(s, c.id, f);
  if (!gens.length) return;
  const fs = s.factions[f]!;
  const t0 = fs.treasury;
  const free = infRes(s, f);
  /** 本城此刻还能花的钱：既不得动用保底，也不得超出本城本月预算 */
  const avail = () => (free ? 1e9 : Math.min(fs.treasury - pol.floor, pol.budget - (t0 - fs.treasury)));
  const W = MODE_W[pol.mode];
  const isAi = f !== s.player;
  const D = DIFFICULTY_INFO[s.difficulty];
  const months = s.stats.monthsPlayed;
  const early = isAi ? Math.max(0, 1 - months / D.aiEarlyMonths) : 0; // 开局头几年：AI 的前线加固与扩军放缓
  // AI 的城防与编成兵力按进度逐步放开（玩家一侧不受此限）：不至于不设防，也不会开局几个月就筑满
  const csize = cityDef(c.id).size === 'L' ? 1000 : cityDef(c.id).size === 'M' ? 650 : 400;
  const wallLimit = isAi ? csize * Math.min(1, D.aiWallStart + D.aiWallSlope * months) : Infinity;
  const ramp = isAi ? Math.min(1, D.aiRampStart + (1 - D.aiRampStart) * (months / D.aiEarlyMonths)) : 1;
  if (c.governor < 0 || !gens.some((g) => g.id === c.governor)) {
    cmdGovernor(s, c.id, gens.sort((a, b) => effZhi(s, b) - effZhi(s, a))[0]!.id);
  }
  const border = hostileNeighbors(s, c).length > 0;
  // 编成
  const wantSiege = border && rng.chance(0.5);
  for (const g of gens) {
    const cap = Math.floor(troopCap(s, g) * ramp);
    if ((c.reserve > 0 || free) && g.troops < cap * 0.9) {
      const unit = g.troops === 0 ? pickUnit(s, c, g, rng, wantSiege) : g.unit;
      const form = g.troops === 0 || rng.chance(0.1) ? pickFormation(g, rng) : g.formation;
      cmdAssign(s, c.id, g.id, unit, cap, form);
    }
  }
  // 内政任务
  const idle = gens.filter((g) => !g.acted);
  const byStat = (key: 'wu' | 'zhi') => [...idle].filter((g) => !g.acted).sort((a, b) => (key === 'wu' ? effWu(s, b) - effWu(s, a) : effZhi(s, b) - effZhi(s, a)));
  // 俘虏
  for (const cap of captivesIn(s, c.id).filter((x) => x.captor === f)) {
    const val = cap.wu + cap.zhi + cap.lv * 3;
    if (rng.chance(0.4 + p.recruit * 0.4) && val > 120) { cmdCaptive(s, c.id, cap.id, 'recruit'); continue; }
    if (cap.loyalty < 40 && rng.chance(0.3)) { cmdCaptive(s, c.id, cap.id, 'recruit'); continue; }
    if (rng.chance(0.15)) {
      if (rng.chance(p.mercy)) cmdCaptive(s, c.id, cap.id, 'release');
      else cmdCaptive(s, c.id, cap.id, 'execute');
    }
  }
  // 登用在野
  for (const fr of freeGeneralsIn(s, c.id)) {
    const who = byStat('zhi')[0];
    if (who && avail() > 300 && rng.chance(0.5 + p.recruit * 0.4)) cmdHire(s, c.id, who.id, fr.id);
  }
  // 赏赐
  for (const g of gens) if (g.loyalty < 58 && avail() > 500 && rng.chance(0.7)) cmdReward(s, c.id, g.id, { gold: 300 });
  // 民心：征兵与开销会拖低民忠，民忠一低收入就掉；趁手头宽裕先安民，过低时暂停征兵
  for (let i = 0; i < (c.loyalty < 40 ? 2 : 1); i++) {
    if (c.loyalty < 58 && c.food > 1200 && avail() > 300) { const who = byStat('zhi')[0]; if (who) cmdRelief(s, c.id, who.id); }
  }
  // 征兵
  const gap = gens.reduce((a, g) => a + Math.max(0, troopCap(s, g) - g.troops), 0);
  const needRecruit = c.reserve < gap * 0.7 * W.recruit + (border ? 600 : 100);
  let recruits = Math.max(1, Math.round((border ? 2 : 1) * W.recruit * (1 - 0.5 * early)));
  if (needRecruit && c.food > cityUpkeep(s, c).food * 3) {
    for (const g of byStat('wu')) {
      if (recruits <= 0 || avail() < 400 || (c.pop < 12000 && !free) || (c.loyalty < 38 && !free)) break;
      // 新增的兵每月都要军饷：月结余扣掉这一批的军饷后若转负，就不再征兵（长期收支必须养得起）
      if (!free && pol.sustain && monthlyBalance(s, f).net < RECRUIT_UPKEEP) break;
      if (cmdRecruit(s, c.id, g.id).ok) recruits--;
    }
  }
  // 建设
  if (avail() > 1800 && !c.building && rng.chance(0.35)) {
    const want: Array<'barracks' | 'stable' | 'forge' | 'academy'> = W.build ?? rng.shuffle(['stable', 'forge', 'barracks', 'academy']);
    for (const k of want) if (cmdBuild(s, c.id, k).ok) break;
  }
  // 学技能
  if (avail() > 1200 && rng.chance(0.25)) {
    const g = rng.pick(gens);
    if (g.skills.length < MAX_SKILLS) {
      const cand = SKILLS.filter((sk) => canLearn(g, sk.id).ok && (sk.kind === 'aid' || (sk.kind === 'wu' ? g.wu >= g.zhi : g.zhi >= g.wu)));
      if (cand.length) cmdLearn(s, g.id, rng.pick(cand).id);
    }
  }
  // 搜索
  const searchP = 0.18 + p.recruit * 0.3;
  const hasHidden = s.generals.some((x) => x.status === 'hidden' && x.loc === c.id) || s.itemLoc.some((l) => l.t === 'c' && l.id === c.id);
  if (hasHidden && rng.chance(searchP)) {
    const who = byStat('zhi')[0];
    if (who && avail() > 300) cmdSearch(s, c.id, who.id);
  }
  // 国库见底且民心尚可时征税
  if (pol.tax && fs.treasury < 500 && c.loyalty > 60 && s.flags['tax' + f] !== months) { const who = byStat('zhi')[0]; if (who && cmdTax(s, c.id, who.id).ok) s.flags['tax' + f] = months; }
  // 开发
  const cap = cityDef(c.id).size === 'L' ? 1000 : cityDef(c.id).size === 'M' ? 650 : 400;
  for (const g of byStat('zhi')) {
    if (g.acted) continue;
    if (avail() < 260) break;
    const wallNeed = (border ? 1.2 * (1 - 0.4 * early) : 0.5) * W.wall;
    const scores: Array<['farm' | 'commerce' | 'wall', number]> = [
      ['farm', (1 - c.farm / cap) * (0.5 + p.econ) * (c.food < 4000 ? 1.6 : 1) * W.farm],
      ['commerce', (1 - c.commerce / cap) * (0.6 + p.econ) * W.commerce],
      ['wall', c.wall >= wallLimit ? 0 : (1 - c.wall / cap) * wallNeed * (1.2 - p.econ * 0.4)],
    ];
    scores.sort((a, b) => b[1] - a[1]);
    let done = false;
    for (const [k] of scores) { if (k === 'wall' && c.wall >= wallLimit) continue; if (cmdDevelop(s, c.id, g.id, k).ok) { done = true; break; } }
    if (!done) cmdTrain(s, c.id, g.id);
  }
  for (const g of idle) if (!g.acted && c.food > 300) cmdTrain(s, c.id, g.id);
}

function distributeItems(s: GameState, f: number): void {
  const fs = s.factions[f]!;
  const item = fs.stash[0];
  if (item === undefined) return;
  const def = ITEMS[item]!;
  const cands = factionGenerals(s, f).filter((g) => g.armyId < 0 && g.loc >= 0);
  if (!cands.length) return;
  const slot = def.slot === 'weapon' ? 0 : def.slot === 'mount' ? 1 : 2;
  cands.sort((a, b) => (def.zhi > def.wu ? b.zhi - a.zhi : b.wu - a.wu) + (a.items[slot]! >= 0 ? 40 : 0) - (b.items[slot]! >= 0 ? 40 : 0));
  const g = cands[0]!;
  cmdReward(s, g.loc, g.id, { item });
}

function maybeTruce(s: GameState, f: number, rng: Rng): void {
  const mine = ownerCities(s, f);
  if (!mine.length) return;
  // 对最强邻敌求和
  let worst = -1;
  let ratioMax = 0;
  for (const c of mine) {
    for (const n of enemyNeighbors(s, c)) {
      const r = cityDefense(s, n) / Math.max(1, cityDefense(s, c));
      if (r > ratioMax && !truceActive(s, f, n.owner)) { ratioMax = r; worst = n.owner; }
    }
  }
  if (worst >= 0 && ratioMax > 1.8 && rng.chance(0.6)) {
    if (s.factions[f]!.treasury > 900 + payrollFloor(s, f, AI_PAYROLL_MONTHS)) cmdTruce(s, f, worst, mine[0]!.id);
  }
}

/** 内线调兵：把后方城池的富余武将与兵力调往边境 */
function reinforce(s: GameState, f: number): void {
  const mine = ownerCities(s, f);
  const borders = mine.filter((c) => hostileNeighbors(s, c).length > 0);
  if (!borders.length) return;
  // 受到来袭的城
  const threatened = new Map<number, number>();
  for (const a of s.armies) {
    if (a.faction === f) continue;
    const dest = a.path[a.path.length - 1]!;
    if (s.cities[dest]!.owner === f) threatened.set(dest, (threatened.get(dest) ?? 0) + armyTroops(s, a) + 300);
  }
  // 无来袭时，选择最有进攻机会的前线城池集结（先手集中兵力）
  const opportunity = (c: CityState): number => {
    const hs = hostileNeighbors(s, c);
    if (!hs.length) return -1e9;
    return Math.max(...hs.map((t) => 3000 / Math.max(300, cityDefenseWithWall(s, t)))) * 1000 + cityDefense(s, c) * 0.1;
  };
  const needy = [...borders].sort((a, b) => {
    const ta = threatened.get(a.id) ?? 0;
    const tb = threatened.get(b.id) ?? 0;
    if (ta || tb) return (tb - cityDefense(s, b) * 0.2) - (ta - cityDefense(s, a) * 0.2);
    return opportunity(b) - opportunity(a);
  })[0]!;
  let sent = 0;
  for (const c of mine) {
    if (c.id === needy.id || sent >= 3) continue;
    const hs = hostileNeighbors(s, c);
    const isBorder = hs.length > 0;
    const here = generalsInCity(s, c.id, f);
    const gens = here.filter((g) => g.troops > 200);
    if (gens.length === 0) continue;
    // 留守人数：后方 1 人；前线视邻近敌军强度留 1~2 人
    const localThreat = isBorder ? Math.max(...hs.map((x) => cityDefense(s, x))) : 0;
    const localMine = cityDefense(s, c);
    const keep = !isBorder ? 1 : localThreat > localMine * 0.8 ? 2 : 1;
    if ((threatened.get(c.id) ?? 0) > 0) continue; // 自身正被来袭，不外调
    if (here.length <= keep) continue;
    const dist = Math.hypot(CITIES[c.id]!.x - CITIES[needy.id]!.x, CITIES[c.id]!.y - CITIES[needy.id]!.y);
    if (dist > 1400) continue;
    const send = gens.sort((a2, b2) => b2.troops - a2.troops).slice(0, Math.min(isBorder ? 2 : 4, here.length - keep));
    if (!send.length) continue;
    const foodSend = c.food > 9000 && !isBorder ? Math.floor(c.food * 0.3) : 0;
    const reserveSend = !isBorder && c.reserve > 500 ? Math.floor(c.reserve * 0.7) : 0;
    if (dispatchArmy(s, c.id, send.map((g) => g.id), needy.id, { food: foodSend, reserve: reserveSend }).ok) sent++;
  }
}

interface Option { from: CityState; target: CityState; gens: GeneralState[]; score: number }

function attackPlan(s: GameState, f: number, rng: Rng, p: (typeof FACTIONS)[number]['personality'], stagn: number): void {
  const mine = ownerCities(s, f);
  const diffBoost = s.difficulty === 'hard' ? 0.15 : s.difficulty === 'easy' ? -0.1 : 0;
  const options: Option[] = [];
  const marching = s.armies.filter((a) => a.faction === f && a.kind === 'attack').length;
  const maxMarching = 1 + (p.aggr > 0.6 ? 1 : 0) + (mine.length > 8 ? 1 : 0) + (mine.length > 15 ? 1 : 0) + (mine.length > 22 ? 1 : 0);
  if (marching >= maxMarching) return;
  // 各势力总兵力：国力悬殊时肯以轮番强攻拔除重兵孤城
  const might = new Array<number>(s.factions.length).fill(0);
  for (const g of s.generals) if (g.status === 'active' && g.faction >= 0) might[g.faction]! += g.troops;
  for (const c of s.cities) if (c.owner >= 0) might[c.owner]! += c.reserve;
  for (const c of mine) {
    const gens = generalsInCity(s, c.id, f).filter((g) => g.troops >= 250);
    if (!gens.length) continue;
    const all = generalsInCity(s, c.id, f);
    const border = hostileNeighbors(s, c);
    if (!border.length) continue;
    const sorted = [...gens].sort((a, b) => generalPower(s, b) - generalPower(s, a));
    const canLeave = all.length >= 2 ? 1 : 0;
    // 守城者：留下一名较弱武将
    // 守城者：从最弱者起留下足够抵挡邻近最强敌军一半兵力的武将
    const threat = Math.max(...border.map((x) => cityDefense(s, x)));
    const defenderIds = new Set<number>();
    let keep = cityDefense(s, c) - gens.reduce((t, g) => t + generalPower(s, g), 0); // 预备兵与无兵武将
    for (let i = sorted.length - 1; i >= 1 && canLeave; i--) {
      if (keep >= threat * 0.5 && defenderIds.size >= 1) break;
      defenderIds.add(sorted[i]!.id);
      keep += generalPower(s, sorted[i]!);
    }
    const atkGens = sorted.filter((g) => !defenderIds.has(g.id)).slice(0, 7);
    if (!atkGens.length) continue;
    const force = atkGens.reduce((a, g) => a + generalPower(s, g), 0);
    const ration = atkGens.reduce((a, g) => a + g.troops, 0) * 0.2;
    if (c.food < ration + 100) continue;
    for (const t of border) {
      const d = cityDefenseWithWall(s, t);
      const ratio = force / d;
      const isPlayer = t.owner === s.player;
      if (isPlayer && noAttack(s)) continue; // 体验模式：敌方不主动进攻
      const era = Math.min(0.6, Math.max(0, (s.year - s.startYear - 4) / 40));
      const snow = mine.length >= 20 ? 0.5 : mine.length >= 16 ? 0.38 : mine.length >= 12 ? 0.25 : mine.length >= 8 ? 0.12 : 0; // 大国乘势：后期不至于长年僵持
      const weakFoe = s.cities.filter((x) => x.owner === t.owner).length <= 2 ? 0.25 : 0;
      const over = Math.min(0.8, Math.max(0, might[f]! / Math.max(1, might[t.owner]!) - 2) * 0.16);
      const need = Math.max((mine.length >= 16 ? 0.75 : 0.9) - diffBoost * 0.5 - over * 0.6 - stagn * 0.4, 1.25 - over - weakFoe + p.caution * 0.9 - p.aggr * 0.45 - stagn * 0.8 - diffBoost - era - snow);
      if (ratio < need) continue;
      const size = { L: 3, M: 2, S: 1 }[cityDef(t.id).size];
      const weakOwner = s.cities.filter((x) => x.owner === t.owner).length <= 3 ? 0.5 : 0;
      let score = ratio * (0.7 + p.aggr) + size * 0.25 + weakOwner + (isPlayer && s.difficulty === 'hard' ? 0.3 : 0) + rng.range(0, 0.25);
      // 若本城也受到威胁，则谨慎
      const homeThreat = border.filter((x) => x.id !== t.id).reduce((a, x) => a + cityDefense(s, x), 0);
      if (homeThreat > force * 1.3 && p.caution > 0.4) score -= 1;
      // 已有我军前往同一目标则避免重复
      if (s.armies.some((a) => a.faction === f && a.path[a.path.length - 1] === t.id)) continue;
      options.push({ from: c, target: t, gens: atkGens, score });
    }
  }
  if (!options.length) return;
  options.sort((a, b) => b.score - a.score);
  const pick = s.difficulty === 'easy' && rng.chance(0.4) ? rng.pick(options) : options[0]!;
  // 补充器械：如果攻城且城墙高，希望有器械（已在编成时按概率配置）
  dispatchArmy(s, pick.from.id, pick.gens.map((g) => g.id), pick.target.id);
}

