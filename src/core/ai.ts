/** 战略 AI：月度决策。纯逻辑。 */
import { Rng } from './rng';
import { CityState, GameState, GeneralState } from './types';
import {
  DIFFICULTY_INFO, effZhi, effWu, generalPower, generalsInCity, ownerCities, rngOf, saveRng, troopCap, unitAvailable, captivesIn,
  freeGeneralsIn, cityDef, factionGenerals,
} from './world';
import {
  cityUpkeep, cmdAssign, cmdBuild, cmdCaptive, cmdDevelop, cmdTax, cmdRelief, cmdGovernor, cmdHire, cmdLearn, cmdRecruit, cmdReward, cmdSearch, cmdTrain, cmdTruce,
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
import { noAttack } from './sandbox';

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
  // ---- 各城内政 ----
  for (const c of cities) {
    if (!rng.chance(Math.min(1, think + 0.1))) continue;
    cityTurn(s, f, c, rng, p);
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

function cityTurn(s: GameState, f: number, c: CityState, rng: Rng, p: (typeof FACTIONS)[number]['personality']): void {
  const gens = generalsInCity(s, c.id, f);
  if (!gens.length) return;
  if (c.governor < 0 || !gens.some((g) => g.id === c.governor)) {
    cmdGovernor(s, c.id, gens.sort((a, b) => effZhi(s, b) - effZhi(s, a))[0]!.id);
  }
  const border = hostileNeighbors(s, c).length > 0;
  // 编成
  const wantSiege = border && rng.chance(0.5);
  for (const g of gens) {
    const cap = troopCap(s, g);
    if (c.reserve > 0 && g.troops < cap * 0.9) {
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
    if (who && c.gold > 300 && rng.chance(0.5 + p.recruit * 0.4)) cmdHire(s, c.id, who.id, fr.id);
  }
  // 赏赐
  for (const g of gens) if (g.loyalty < 58 && c.gold > 500 && rng.chance(0.7)) cmdReward(s, c.id, g.id, { gold: 300 });
  // 征兵
  const gap = gens.reduce((a, g) => a + Math.max(0, troopCap(s, g) - g.troops), 0);
  const needRecruit = c.reserve < gap * 0.7 + (border ? 600 : 100);
  let recruits = border ? 2 : 1;
  if (needRecruit && c.food > cityUpkeep(s, c).food * 3) {
    for (const g of byStat('wu')) {
      if (recruits <= 0 || c.gold < 400 || c.pop < 12000) break;
      if (cmdRecruit(s, c.id, g.id).ok) recruits--;
    }
  }
  // 建设
  if (c.gold > 1800 && !c.building && rng.chance(0.35)) {
    const want: Array<'barracks' | 'stable' | 'forge' | 'academy'> = rng.shuffle(['stable', 'forge', 'barracks', 'academy']);
    for (const k of want) if (cmdBuild(s, c.id, k).ok) break;
  }
  // 学技能
  if (c.gold > 1200 && rng.chance(0.25)) {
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
    if (who && c.gold > 300) cmdSearch(s, c.id, who.id);
  }
  // 民心低落时安民
  if (c.loyalty < 45 && c.food > 1500 && c.gold > 400) { const who = byStat('zhi')[0]; if (who) cmdRelief(s, c.id, who.id); }
  // 缺钱且民心尚可时征税
  if (c.gold < 500 && c.loyalty > 60) { const who = byStat('zhi')[0]; if (who) cmdTax(s, c.id, who.id); }
  // 开发
  const cap = cityDef(c.id).size === 'L' ? 1000 : cityDef(c.id).size === 'M' ? 650 : 400;
  for (const g of byStat('zhi')) {
    if (g.acted) continue;
    if (c.gold < 260) break;
    const wallNeed = border ? 1.2 : 0.5;
    const scores: Array<['farm' | 'commerce' | 'wall', number]> = [
      ['farm', (1 - c.farm / cap) * (0.5 + p.econ) * (c.food < 4000 ? 1.6 : 1)],
      ['commerce', (1 - c.commerce / cap) * (0.6 + p.econ)],
      ['wall', (1 - c.wall / cap) * wallNeed * (1.2 - p.econ * 0.4)],
    ];
    scores.sort((a, b) => b[1] - a[1]);
    let done = false;
    for (const [k] of scores) if (cmdDevelop(s, c.id, g.id, k).ok) { done = true; break; }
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
    const rich = mine.sort((a, b) => b.gold - a.gold)[0]!;
    if (rich.gold > 900) cmdTruce(s, f, worst, rich.id);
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
    const goldSend = c.gold > 3000 && !isBorder ? Math.floor(c.gold * 0.4) : 0;
    const foodSend = c.food > 9000 && !isBorder ? Math.floor(c.food * 0.3) : 0;
    const reserveSend = !isBorder && c.reserve > 500 ? Math.floor(c.reserve * 0.7) : 0;
    if (dispatchArmy(s, c.id, send.map((g) => g.id), needy.id, { gold: goldSend, food: foodSend, reserve: reserveSend }).ok) sent++;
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

