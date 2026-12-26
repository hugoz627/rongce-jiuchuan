/** 大地图行军、遭遇、攻城与战后结算。 */
import { ArmyState, CityState, GameState, GeneralState } from './types';
import {
  addLog, cityDistance, cityDef, effMaxHp, effMaxMp, effWu, effZhi, generalPower, isHostile, itemBonus, ownerCities, rngOf, saveRng, troopCap,
  unitAvailable, DAYS_PER_MONTH,
} from './world';
import { CITIES, NEIGHBORS, roadLength, shortestPath } from '../data/map';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { Battle, BattleLook, BattleResult, BattleSetup, BGeneral, Terrain } from './battle';
import { hash32 } from './rng';
import { autoBattle } from './battleAI';
import { gainExp } from './generals';
import { bondBonus, traitMods } from './lore';
import { captureGeneral, checkFactions } from './politics';
import { CmdResult } from './economy';
import { fastMarch, infRes, noLoss, sandboxOf } from './sandbox';
import { lossLine, settleCityLoss } from './treasury';

export interface PendingBattle {
  kind: 'field' | 'siege';
  armyA: number; // 攻方/一方
  armyB?: number; // 野战另一方
  cityId?: number; // 攻城目标
}

const fail = (msg: string): CmdResult => ({ ok: false, msg });

export function armyOf(s: GameState, id: number): ArmyState | undefined {
  return s.armies.find((a) => a.id === id);
}

export function armySpeed(s: GameState, a: ArmyState): number {
  let minSpd = 70;
  let bonus = 0;
  for (const id of a.generals) {
    const g = s.generals[id]!;
    if (g.troops > 0) minSpd = Math.min(minSpd, UNITS[g.unit]!.spd);
    bonus += itemBonus(s, g).spd;
  }
  const f = Math.max(0.6, Math.min(1.6, minSpd / 50));
  return 14 * f * (1 + bonus / Math.max(1, a.generals.length) / 100) * (fastMarch(s, a.faction) ? 4 : 1);
}

export function armyPos(a: ArmyState): { x: number; y: number } {
  const n0 = CITIES[a.path[Math.min(a.seg, a.path.length - 1)]!]!;
  if (a.seg >= a.path.length - 1) return { x: n0.x, y: n0.y };
  const n1 = CITIES[a.path[a.seg + 1]!]!;
  return { x: n0.x + (n1.x - n0.x) * a.t, y: n0.y + (n1.y - n0.y) * a.t };
}

export function armyTroops(s: GameState, a: ArmyState): number {
  return a.generals.reduce((t, id) => t + s.generals[id]!.troops, 0);
}

export function planPath(s: GameState, faction: number, from: number, to: number): number[] | null {
  return shortestPath(from, to, (id) => s.cities[id]!.owner !== faction) ?? shortestPath(from, to);
}

export function dispatchArmy(
  s: GameState, fromCity: number, genIds: number[], target: number,
  cargo: { food?: number; reserve?: number } = {},
): CmdResult & { army?: ArmyState } {
  const city = s.cities[fromCity]!;
  if (target === fromCity) return fail('目标与出发地相同');
  if (!genIds.length) return fail('请至少选择一名武将');
  const gens = genIds.map((id) => s.generals[id]!);
  for (const g of gens) {
    if (g.status !== 'active' || g.faction !== city.owner || g.loc !== fromCity || g.armyId >= 0) return fail(`${g.name}不在城中`);
  }
  const tc = s.cities[target]!;
  const faction = city.owner;
  const hostile = tc.owner !== faction;
  if (hostile && !isHostile(s, faction, tc.owner)) return fail('与该势力处于停战状态');
  const path = planPath(s, faction, fromCity, target);
  if (!path) return fail('无路可达');
  const troops = gens.reduce((t, g) => t + g.troops, 0);
  const ration = Math.round(troops * 0.2);
  const food = Math.max(0, Math.floor(cargo.food ?? 0));
  const reserve = Math.max(0, Math.floor(cargo.reserve ?? 0));
  if (hostile && (food || reserve)) return fail('出征部队不能携带运输物资');
  const free = infRes(s, faction);
  if (!free && city.food < ration + food) return fail(`粮草不足（行军需要 ${ration}）`);
  if (!free && city.reserve < reserve) return fail('预备兵不足');
  if (!free) { city.food -= ration + food; city.reserve -= reserve; }
  const army: ArmyState = {
    id: s.nextArmyId++, faction, generals: [...genIds], path, seg: 0, t: 0, kind: hostile ? 'attack' : 'move',
    cargo: { gold: 0, food, reserve }, origin: fromCity, engaged: false, noBattleUntil: s.absDay + 2,
  };
  s.armies.push(army);
  for (const g of gens) {
    g.armyId = army.id;
    g.loc = -1;
    if (city.governor === g.id) city.governor = -1;
  }
  return { ok: true, msg: `${gens[0]!.name}率军出发，目标${cityDef(target).name}。`, army };
}

// ---------- 运输（不派武将，路上有时间，可能被截获） ----------
export const CONVOY_SPEED = 12; // 每日里程
export const CONVOY_INTERCEPT_DIST = 55;
export const CONVOY_INTERCEPT_P = 0.5; // 敌军在近旁时每日被截获的概率

/** 运输路线：必须完全经过己方城池 */
export function transportPath(s: GameState, faction: number, from: number, to: number): number[] | null {
  return shortestPath(from, to, (id) => s.cities[id]!.owner !== faction);
}
export function pathLength(path: number[]): number {
  let d = 0;
  for (let i = 0; i + 1 < path.length; i++) d += roadLength(path[i]!, path[i + 1]!);
  return d;
}
export const convoyDays = (path: number[]): number => Math.max(1, Math.ceil(pathLength(path) / CONVOY_SPEED));
/** 沿途是否经过与敌城相邻的城池（风险较高） */
export function pathRisk(s: GameState, faction: number, path: number[]): boolean {
  return path.some((id) => NEIGHBORS[id]!.some((n) => s.cities[n]!.owner !== faction && isHostile(s, faction, s.cities[n]!.owner)));
}

/** 运输队（或部队）距终点还需约几日 */
export function remainingDays(a: ArmyState): number {
  let d = 0;
  for (let i = a.seg; i + 1 < a.path.length; i++) d += (i === a.seg ? 1 - a.t : 1) * roadLength(a.path[i]!, a.path[i + 1]!);
  return Math.max(1, Math.ceil(d / (a.kind === 'transport' ? CONVOY_SPEED : 14)));
}

export function cmdTransport(s: GameState, fromId: number, toId: number, cargo: { food?: number; reserve?: number }): CmdResult & { army?: ArmyState } {
  const from = s.cities[fromId];
  const to = s.cities[toId];
  if (!from || !to) return fail('城池不存在');
  if (fromId === toId) return fail('目的地与出发地相同');
  if (from.owner < 0 || from.owner !== to.owner) return fail('只能在己方城池之间运输');
  const faction = from.owner;
  const food = Math.max(0, Math.floor(cargo.food ?? 0));
  const reserve = Math.max(0, Math.floor(cargo.reserve ?? 0));
  if (food + reserve <= 0) return fail('请填写要运送的粮草或预备兵数量');
  const free = infRes(s, faction);
  if (!free && from.food < food) return fail('粮草不足');
  if (!free && from.reserve < reserve) return fail('预备兵不足');
  const path = transportPath(s, faction, fromId, toId);
  if (!path) return fail('两城之间没有一条完全经过己方城池的道路');
  if (!free) { from.food -= food; from.reserve -= reserve; }
  const army: ArmyState = {
    id: s.nextArmyId++, faction, generals: [], path, seg: 0, t: 0, kind: 'transport',
    cargo: { gold: 0, food, reserve }, origin: fromId, engaged: false, noBattleUntil: 0,
  };
  s.armies.push(army);
  const days = convoyDays(path);
  return { ok: true, msg: `运输队自${cityDef(fromId).name}启程，约 ${days} 日后抵达${cityDef(toId).name}${pathRisk(s, faction, path) ? '（沿途靠近敌境，可能被截获）' : ''}。`, army };
}

/** 运输队每日行进：先判被截获，再走路；目的地失守则改道就近己方城池 */
function stepConvoy(s: GameState, a: ArmyState, rng: ReturnType<typeof rngOf>): void {
  const pos = armyPos(a);
  for (const e of s.armies) {
    if (e.kind === 'transport' || e.faction === a.faction || e.engaged || !e.generals.length || !isHostile(s, a.faction, e.faction)) continue;
    const q = armyPos(e);
    if (Math.hypot(q.x - pos.x, q.y - pos.y) < CONVOY_INTERCEPT_DIST && rng.chance(CONVOY_INTERCEPT_P)) { convoySeized(s, a, e.faction, q.x, q.y); return; }
  }
  const dest = a.path[a.path.length - 1]!;
  if (s.cities[dest]!.owner !== a.faction) {
    retreatArmy(s, a);
    if (s.armies.includes(a)) { a.kind = 'transport'; a.noBattleUntil = 0; }
    else addLog(s, `${FACTIONS[a.faction]!.name}的运输队失去目的地，无处可归，物资散尽。`, 'bad', a.faction);
    return;
  }
  let remaining = CONVOY_SPEED;
  let guard = 0;
  while (remaining > 0 && guard++ < 8) {
    if (a.seg >= a.path.length - 1) { enterCity(s, a, a.path[a.path.length - 1]!); return; }
    const L = roadLength(a.path[a.seg]!, a.path[a.seg + 1]!);
    const need = (1 - a.t) * L;
    if (remaining < need) { a.t += remaining / L; return; }
    remaining -= need;
    a.seg++;
    a.t = 0;
    const node = a.path[a.seg]!;
    const owner = s.cities[node]!.owner;
    if (owner !== a.faction) { // 途中的城已易主：连人带货落入对方手中
      if (owner >= 0 && isHostile(s, a.faction, owner)) { s.cities[node]!.food += Math.round(a.cargo.food * 0.5); addLog(s, `${FACTIONS[a.faction]!.name}的运输队误入${cityDef(node).name}，被${FACTIONS[owner]!.name}扣下。`, 'bad', a.faction, node); removeArmy(s, a); return; }
      retreatArmy(s, a); if (s.armies.includes(a)) a.kind = 'transport'; return;
    }
    if (a.seg >= a.path.length - 1) { enterCity(s, a, node); return; }
  }
}

function convoySeized(s: GameState, a: ArmyState, by: number, x: number, y: number): void {
  const mine = ownerCities(s, by).sort((p, q) => Math.hypot(CITIES[p.id]!.x - x, CITIES[p.id]!.y - y) - Math.hypot(CITIES[q.id]!.x - x, CITIES[q.id]!.y - y))[0];
  const food = Math.round(a.cargo.food * 0.5);
  if (mine) mine.food += food;
  addLog(s, `${FACTIONS[a.faction]!.name}运往${cityDef(a.path[a.path.length - 1]!).name}的运输队（粮 ${a.cargo.food}、兵 ${a.cargo.reserve}）被${FACTIONS[by]!.name}截获，对方缴得粮草 ${food}。`, a.faction === s.player ? 'bad' : by === s.player ? 'good' : 'war', by);
  removeArmy(s, a);
}

/** 掉头返回最近的己方城池 */
export function retreatArmy(s: GameState, a: ArmyState, to?: number): void {
  const here = armyPos(a);
  let dest = to ?? -1;
  if (dest < 0 || s.cities[dest]!.owner !== a.faction) {
    let best = Infinity;
    for (const c of ownerCities(s, a.faction)) {
      const d = Math.hypot(CITIES[c.id]!.x - here.x, CITIES[c.id]!.y - here.y);
      if (d < best) { best = d; dest = c.id; }
    }
  }
  if (dest < 0) { disbandArmy(s, a); return; }
  if (a.seg >= a.path.length - 1 || a.t <= 0.0001) {
    const at = a.path[Math.min(a.seg, a.path.length - 1)]!;
    const p = at === dest ? [at] : shortestPath(at, dest) ?? [at, dest];
    a.path = p; a.seg = 0; a.t = 0;
  } else {
    const A = a.path[a.seg]!;
    const B = a.path[a.seg + 1]!;
    const rest = shortestPath(A, dest) ?? [A, dest];
    a.path = [B, ...rest];
    a.seg = 0;
    a.t = 1 - a.t;
  }
  a.kind = 'move';
  a.engaged = false;
  a.noBattleUntil = s.absDay + 4;
}

/** 无处可归时遣散：武将变为在野 */
function disbandArmy(s: GameState, a: ArmyState): void {
  const near = a.path[Math.min(a.seg, a.path.length - 1)]!;
  for (const id of a.generals) {
    const g = s.generals[id]!;
    if (g.status !== 'active') continue;
    g.armyId = -1; g.loc = near; g.faction = -1; g.status = 'free'; g.troops = 0;
  }
  s.armies = s.armies.filter((x) => x.id !== a.id);
}

function removeArmy(s: GameState, a: ArmyState): void {
  s.armies = s.armies.filter((x) => x.id !== a.id);
}

/** 仅供测试：让某支部队立即入城（触发送达记录） */
export function enterCityForTest(s: GameState, armyId: number, cityId: number): void {
  const a = s.armies.find((x) => x.id === armyId);
  if (a) enterCity(s, a, cityId);
}

function enterCity(s: GameState, a: ArmyState, cityId: number): void {
  const c = s.cities[cityId]!;
  for (const id of a.generals) {
    const g = s.generals[id]!;
    if (g.status !== 'active') continue;
    g.armyId = -1;
    g.loc = cityId;
    // 兵力超过上限的部分回补预备
  }
  c.food += a.cargo.food; c.reserve += a.cargo.reserve;
  if (a.cargo.food || a.cargo.reserve) {
    s.deliveries.push({ faction: a.faction, city: cityId, gold: 0, food: a.cargo.food, reserve: a.cargo.reserve, abs: s.absDay, army: a.id });
    if (s.deliveries.length > 300) s.deliveries.splice(0, s.deliveries.length - 300);
  }
  if (c.governor < 0) {
    const gs = a.generals.map((id) => s.generals[id]!).filter((g) => g.status === 'active');
    if (gs.length) c.governor = gs.sort((x, y) => y.zhi - x.zhi)[0]!.id;
  }
  removeArmy(s, a);
}

// ---------- 每日推进 ----------
export function stepArmies(s: GameState): PendingBattle[] {
  const pending: PendingBattle[] = [];
  const crng = s.armies.some((a) => a.kind === 'transport') ? rngOf(s) : null;
  for (const a of [...s.armies]) {
    if (a.engaged || !s.armies.includes(a)) continue;
    if (a.kind === 'transport') { stepConvoy(s, a, crng!); continue; }
    if (a.seg >= a.path.length - 1) {
      // 已处于路径终点（例如撤退到原地）：入城或原地遣散
      const at = a.path[a.path.length - 1]!;
      if (s.cities[at]!.owner === a.faction) enterCity(s, a, at); else retreatArmy(s, a);
      continue;
    }
    let remaining = armySpeed(s, a);
    let guard = 0;
    while (remaining > 0 && guard++ < 8) {
      if (a.seg >= a.path.length - 1) break;
      const L = roadLength(a.path[a.seg]!, a.path[a.seg + 1]!);
      const need = (1 - a.t) * L;
      if (remaining < need) {
        a.t += remaining / L;
        remaining = 0;
        break;
      }
      remaining -= need;
      a.seg++;
      a.t = 0;
      const node = a.path[a.seg]!;
      const isLast = a.seg >= a.path.length - 1;
      const owner = s.cities[node]!.owner;
      if (owner === a.faction) {
        if (isLast) { enterCity(s, a, node); break; }
        continue;
      }
      // 抵达非己方城池
      if (!isHostile(s, a.faction, owner)) {
        // 停战势力的城：不可入内，返回
        retreatArmy(s, a, a.origin);
        break;
      }
      const pb = arriveAtEnemyCity(s, a, node);
      if (pb) pending.push(pb);
      break;
    }
  }
  if (crng) saveRng(s, crng);
  // 野外遭遇
  const list = s.armies.filter((a) => !a.engaged && a.kind !== 'transport');
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const A = list[i]!;
      const B = list[j]!;
      if (A.engaged || B.engaged || A.faction === B.faction) continue;
      if (s.absDay < A.noBattleUntil || s.absDay < B.noBattleUntil) continue;
      if (!isHostile(s, A.faction, B.faction)) continue;
      const pa = armyPos(A);
      const pb = armyPos(B);
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 50) {
        A.engaged = true; B.engaged = true;
        pending.push({ kind: 'field', armyA: A.id, armyB: B.id });
      }
    }
  }
  return pending;
}

function defendersOf(s: GameState, c: CityState): GeneralState[] {
  return s.generals.filter((g) => g.status === 'active' && g.loc === c.id && g.armyId < 0 && g.faction === c.owner);
}

function arriveAtEnemyCity(s: GameState, a: ArmyState, node: number): PendingBattle | null {
  const c = s.cities[node]!;
  const defs = defendersOf(s, c);
  a.engaged = true;
  c.lastAttackedDay = s.absDay;
  if (defs.length === 0 && c.reserve < 200) {
    // 无人驻守：不战而下
    addLog(s, `${FACTIONS[a.faction]!.name}兵不血刃占领了${cityDef(node).name}。`, 'war', a.faction, node);
    captureCity(s, node, a);
    return null;
  }
  addLog(s, `${FACTIONS[a.faction]!.name}军抵达${cityDef(node).name}城下！`, 'war', a.faction, node);
  return { kind: 'siege', armyA: a.id, cityId: node };
}

// ---------- 战斗构建 ----------
function toBG(s: GameState, g: GeneralState, mates: number[] = []): BGeneral {
  const tm = traitMods(g.id);
  const bond = bondBonus(g.id, mates);
  return {
    id: g.id, name: g.name, wu: effWu(s, g), zhi: effZhi(s, g), lv: g.lv, maxHp: effMaxHp(s, g), maxMp: effMaxMp(s, g), unit: g.unit,
    troops: g.troops, formation: g.formation, skills: [...g.skills], spdBonus: itemBonus(s, g).spd,
    atkMul: bond + tm.atk, defMul: bond + tm.def, moraleBonus: tm.morale, mpRegen: tm.mpRegen,
  };
}

const MAX_PER_SIDE = 7;

function topUpDefenders(s: GameState, c: CityState, defs: GeneralState[]): void {
  for (const g of defs) {
    const cap = troopCap(s, g);
    if (g.troops < cap && c.reserve > 0) {
      if (g.troops === 0 && !unitAvailable(s, c, g, g.unit)) g.unit = 0;
      const take = Math.min(cap - g.troops, c.reserve);
      g.troops += take;
      c.reserve -= take;
    }
  }
}

/** 战场景致：由地形、所在地区与月份决定，天气与时辰取自战斗种子（不影响数值） */
export function battleLook(seed: number, terrain: Terrain, region: string, month: number): BattleLook {
  const winter = month >= 11 || month <= 2;
  const north = region === '霜川' || region === '曜川';
  const scenery: BattleLook['scenery'] = north && (winter || (region === '霜川' && (month === 3 || month === 10))) ? 'snow' : terrain;
  const a = hash32('w' + seed) % 100;
  const weather: BattleLook['weather'] = scenery === 'snow' ? (a < 45 ? 'snow' : a < 70 ? 'cloudy' : a < 85 ? 'wind' : 'clear')
    : a < 38 ? 'clear' : a < 60 ? 'cloudy' : a < 76 ? (winter ? 'fog' : 'rain') : a < 88 ? 'fog' : 'wind';
  const b = hash32('l' + seed) % 100;
  return { scenery, weather, light: b < 22 ? 'dawn' : b < 74 ? 'day' : 'dusk' };
}

export function buildSetup(s: GameState, pb: PendingBattle): BattleSetup {
  const rng = rngOf(s);
  const seed = rng.int(1, 2 ** 30);
  saveRng(s, rng);
  const A = armyOf(s, pb.armyA)!;
  const facA = A.faction;
  let gensA = A.generals.map((id) => s.generals[id]!).filter((g) => g.status === 'active');
  let facB: number;
  let gensB: GeneralState[];
  const kind: 'field' | 'siege' = pb.kind;
  let terrain = CITIES[A.path[Math.min(A.seg, A.path.length - 1)]!]!.terrain;
  let place = A.path[Math.min(A.seg, A.path.length - 1)]!;
  let title = '';
  let militiaTroops = 0;
  let cityName = '';
  let wall = 0;
  if (pb.kind === 'field') {
    const B = armyOf(s, pb.armyB!)!;
    facB = B.faction;
    gensB = B.generals.map((id) => s.generals[id]!).filter((g) => g.status === 'active');
    const pa = armyPos(A);
    let nearest = 0;
    let nd = Infinity;
    for (const c of CITIES) { const d = Math.hypot(c.x - pa.x, c.y - pa.y); if (d < nd) { nd = d; nearest = c.id; } }
    terrain = CITIES[nearest]!.terrain;
    place = nearest;
    title = `野战：${FACTIONS[facA]!.name} 对 ${FACTIONS[facB]!.name}`;
  } else {
    const c = s.cities[pb.cityId!]!;
    facB = c.owner;
    gensB = defendersOf(s, c);
    topUpDefenders(s, c, gensB);
    militiaTroops = gensB.length === 0 ? Math.min(c.reserve, 2500) : 0;
    terrain = CITIES[c.id]!.terrain;
    place = c.id;
    cityName = cityDef(c.id).name;
    wall = c.wall;
    title = `攻城：${FACTIONS[facA]!.name} 攻 ${cityName}`;
  }
  const sortP = (x: GeneralState[]) => x.sort((p, q) => generalPower(s, q) - generalPower(s, p)).slice(0, MAX_PER_SIDE);
  gensA = sortP(gensA);
  gensB = sortP(gensB);
  // 玩家方永远在左；若双方都不是玩家，攻方在左
  let swap = false;
  if (facB === s.player && facA !== s.player) swap = true;
  const idsA = gensA.map((g) => g.id);
  const idsB = gensB.map((g) => g.id);
  const sideA = { faction: facA, generals: gensA.map((g) => toBG(s, g, idsA)), player: facA === s.player };
  const bgB = gensB.map((g) => toBG(s, g, idsB));
  if (militiaTroops > 0) bgB.push({ id: -1, name: '守城民兵', wu: 50, zhi: 40, lv: 1, maxHp: 90, maxMp: 0, unit: 0, troops: militiaTroops, formation: 0, skills: [], spdBonus: 0 });
  const sideB = { faction: facB, generals: bgB, player: facB === s.player };
  const sides: [typeof sideA, typeof sideB] = swap ? [sideB, sideA] : [sideA, sideB];
  const setup: BattleSetup = { seed, kind, terrain, sides, title, look: battleLook(seed, terrain, CITIES[place]!.region, s.month) };
  if (sandboxOf(s)?.infMp) setup.freeSkills = true;
  if (kind === 'siege') setup.siege = { defenderSide: swap ? 0 : 1, wall, cityName };
  return setup;
}

export function personalityOf(f: number) {
  return FACTIONS[f]!.personality;
}

/** AI 之间或快速结算：构建→模拟→应用 */
export function autoResolve(s: GameState, pb: PendingBattle): string[] {
  const setup = buildSetup(s, pb);
  const b = new Battle(setup);
  const res = autoBattle(b, personalityOf(setup.sides[0].faction), personalityOf(setup.sides[1].faction), 0.2);
  return applyBattleResult(s, pb, setup, res);
}

// ---------- 战后结算 ----------
/** 胜方收治伤兵的比例 */
export const HEAL_RATE = 0.5;
export function applyBattleResult(s: GameState, pb: PendingBattle, setup: BattleSetup, res: BattleResult): string[] {
  const out: string[] = [];
  const rng = rngOf(s);
  s.stats.battles++;
  const winSide = res.winner;
  const winFac = setup.sides[winSide].faction;
  const A = armyOf(s, pb.armyA);
  const B = pb.armyB !== undefined ? armyOf(s, pb.armyB) : undefined;
  const siegeCity = pb.cityId !== undefined ? s.cities[pb.cityId]! : null;
  const sideOf = (gid: number): 0 | 1 => (setup.sides[0].generals.some((g) => g.id === gid) ? 0 : 1);
  const lootBase = Math.round(res.lost[1 - winSide as 0 | 1] * 0.5);
  // 经验与兵力
  let healed = 0;
  for (const gr of res.generals) {
    if (gr.id < 0) {
      // 民兵：消耗预备兵
      if (siegeCity) siegeCity.reserve = Math.max(0, siegeCity.reserve - Math.min(siegeCity.reserve, setup.sides.flatMap((x) => x.generals).find((x) => x.id < 0)?.troops ?? 0) + gr.troops);
      continue;
    }
    const g = s.generals[gr.id]!;
    const win = sideOf(gr.id) === winSide;
    const before = g.troops;
    g.troops = Math.max(0, Math.min(g.troops, gr.troops));
    // 胜方占住战场，可收治部分伤兵
    if (win && gr.state !== 'down') { const back = Math.round((before - g.troops) * HEAL_RATE); g.troops += back; healed += back; }
    g.kills += gr.kills;
    gainExp(s, g, (22 + gr.kills / 12 + gr.heroKills * 25 + (win ? 40 : 12)) * (1 + traitMods(g.id).exp));
  }
  // 俘虏判定
  const captured: GeneralState[] = [];
  const captorCity = (() => {
    if (siegeCity && winFac !== siegeCity.owner) return siegeCity.id;
    const own = ownerCities(s, winFac);
    if (!own.length) return siegeCity ? siegeCity.id : 0;
    const pos = A ? armyPos(A) : { x: 0, y: 0 };
    return own.sort((p, q) => Math.hypot(CITIES[p.id]!.x - pos.x, CITIES[p.id]!.y - pos.y) - Math.hypot(CITIES[q.id]!.x - pos.x, CITIES[q.id]!.y - pos.y))[0]!.id;
  })();
  for (const gr of res.generals) {
    if (sideOf(gr.id) === winSide || gr.id < 0) continue;
    const g = s.generals[gr.id]!;
    if (gr.state === 'down' && rng.chance(0.8) && !noLoss(s, g.faction)) captured.push(g);
  }
  // 战利品
  const winLoot = Math.max(0, lootBase);
  out.push(`${setup.title}：${FACTIONS[winFac]!.name}获胜（${res.reason === 'timeout' ? '对峙超时' : res.reason === 'retreat' ? '敌军撤退' : '歼灭'}），我方损兵 ${Math.round(res.lost[0])}，敌方损兵 ${Math.round(res.lost[1])}。`);
  if (healed > 0) out.push(`${FACTIONS[winFac]!.name}收治伤兵 ${healed} 人。`);
  const lootCity = s.cities[captorCity]!;
  if (lootCity.owner === winFac) { s.factions[winFac]!.treasury += winLoot; lootCity.food += Math.round(winLoot * 1.5); }
  // 城池或部队处理
  const winArmy = setup.sides[winSide].faction === A?.faction ? A : B;
  const loseArmy = winArmy === A ? B : A;
  if (pb.kind === 'field') {
    for (const arm of [A, B]) if (arm) { arm.engaged = false; arm.noBattleUntil = s.absDay + 5; }
    for (const g of captured) { captureGeneral(s, g, winFac, captorCity); out.push(`${g.name}被俘。`); }
    cleanArmy(s, A); cleanArmy(s, B);
    if (loseArmy && s.armies.includes(loseArmy)) retreatArmy(s, loseArmy, loseArmy.origin);
  } else if (siegeCity && A) {
    A.engaged = false;
    const attackersWon = winFac === A.faction;
    if (attackersWon) {
      for (const g of captured) { captureGeneral(s, g, winFac, siegeCity.id); out.push(`${g.name}被俘。`); }
      // 残余守将撤离
      cleanArmy(s, A);
      if (s.armies.includes(A) && A.generals.length) captureCity(s, siegeCity.id, A);
      else if (s.armies.includes(A)) removeArmy(s, A);
      out.push(`${FACTIONS[winFac]!.name}攻克了${cityDef(siegeCity.id).name}！`);
    } else {
      for (const g of captured) { captureGeneral(s, g, winFac, siegeCity.id); out.push(`${g.name}被俘。`); }
      cleanArmy(s, A);
      if (res.gateBroken) siegeCity.wall = Math.round(siegeCity.wall * 0.7);
      siegeCity.loyalty = Math.max(20, siegeCity.loyalty - 2);
      if (s.armies.includes(A)) retreatArmy(s, A, A.origin);
      out.push(`${cityDef(siegeCity.id).name}守军击退了来犯之敌。`);
    }
  }
  saveRng(s, rng);
  for (const line of out) addLog(s, line, 'war', winFac);
  checkFactions(s);
  return out;
}

function cleanArmy(s: GameState, a: ArmyState | undefined): void {
  if (!a || !s.armies.includes(a)) return;
  a.generals = a.generals.filter((id) => s.generals[id]!.status === 'active' && s.generals[id]!.armyId === a.id);
  if (a.generals.length === 0) removeArmy(s, a);
}

export function captureCity(s: GameState, cityId: number, a: ArmyState): void {
  const c = s.cities[cityId]!;
  const old = c.owner;
  const newOwner = a.faction;
  // 残余守将撤离
  const defenders = s.generals.filter((g) => g.status === 'active' && g.loc === cityId && g.armyId < 0 && g.faction === old);
  const escape = ownerCities(s, old).filter((x) => x.id !== cityId).sort((p, q) => cityDistance(p.id, cityId) - cityDistance(q.id, cityId))[0];
  for (const g of defenders) {
    if (escape) { g.loc = escape.id; g.troops = Math.round(g.troops * 0.45); }
    else captureGeneral(s, g, newOwner, cityId);
    if (c.governor === g.id) c.governor = -1;
  }
  // 被俘者（原敌方囚犯）处理
  for (const g of s.generals) {
    if (g.status === 'captive' && g.loc === cityId && g.captor === old) {
      if (g.faction === newOwner) { g.status = 'active'; g.captor = -1; addLog(s, `${g.name}被救出，重归麾下。`, 'good', newOwner); }
      else g.captor = newOwner;
    }
  }
  // 国库结算（须在易主前）：守方按该城份额损失，攻方得一半，其余散失
  const settle = settleCityLoss(s, cityId, newOwner);
  c.owner = newOwner;
  c.remit = []; c.hist = []; c.mode = 'self'; // 新占之城从占领当月起重新累计上缴
  c.reserve = Math.floor(c.reserve * 0.2);
  c.food = Math.round(c.food * 0.6);
  c.loyalty = 35;
  c.wall = Math.round(c.wall * 0.75);
  c.farm = Math.round(c.farm * 0.92);
  c.commerce = Math.round(c.commerce * 0.9);
  c.building = null;
  c.governor = -1;
  s.stats.captures++;
  s.captureLog.push({ by: newOwner, from: old, city: cityId, abs: s.absDay });
  if (s.captureLog.length > 400) s.captureLog.splice(0, s.captureLog.length - 400);
  enterCity(s, a, cityId);
  s.factions[old]!.hostility[newOwner] = (s.factions[old]!.hostility[newOwner] ?? 0) + 1;
  addLog(s, `${FACTIONS[newOwner]!.name}占领了${cityDef(cityId).name}。`, 'war', newOwner, cityId);
  if (settle.total > 0 || settle.last) addLog(s, lossLine(FACTIONS[old]!.name, FACTIONS[newOwner]!.name, settle), 'war', newOwner, cityId);
  checkFactions(s);
}

export { DAYS_PER_MONTH, NEIGHBORS };
