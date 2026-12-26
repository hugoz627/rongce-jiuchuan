/** 世界状态创建与通用查询。 */
import { Rng } from './rng';
import {
  CityState, DAYS_PER_MONTH, Difficulty, FactionState, GameState, GeneralState, LogKind, SAVE_VERSION,
} from './types';
import { CITIES, NEIGHBORS } from '../data/map';
import { FACTIONS } from '../data/factions';
import { GENERALS } from '../data/generals';
import { ITEMS } from '../data/items';
import { SCENARIOS } from '../data/scenarios';
import { CAST } from '../data/lore';
import { UNITS } from '../data/units';

export const DIFFICULTY_INFO: Record<Difficulty, {
  name: string; aiIncome: number; aiThink: number; aiTroops: number; aiEarlyMonths: number; aiWallStart: number; aiWallSlope: number; aiRampStart: number; playerGold: number; desc: string; bonus: string[];
}> = {
  easy: {
    name: '平定', aiIncome: 0.85, aiThink: 0.6, aiTroops: 0.85, aiEarlyMonths: 30, aiWallStart: 0.45, aiWallSlope: 0.009, aiRampStart: 0.7, playerGold: 1.4,
    desc: '敌方经营迟缓：少量操作也能稳步领先。',
    bonus: ['敌方收入 ×0.85、开局兵力 ×0.85', '敌方每月约 70% 的城池会行动（出兵、调兵的思考概率 60%）', '敌方城防与编成兵力放开得最慢（约 2.5 年才不设限）', '你的开局国库 ×1.4'],
  },
  normal: {
    name: '逐鹿', aiIncome: 1, aiThink: 0.85, aiTroops: 1, aiEarlyMonths: 18, aiWallStart: 0.5, aiWallSlope: 0.0125, aiRampStart: 0.85, playerGold: 1,
    desc: '各方公平竞争：用好太守委任，就能与同规模的敌方持平。',
    bonus: ['敌方没有收入与兵力加成', '敌方每月约 95% 的城池会行动，与你把全部城交给太守“均衡”委任的效率相当', '开局头 1.5 年内，敌方的城防与编成兵力逐步放开，不会一上来就筑满、配满'],
  },
  hard: {
    name: '天劫', aiIncome: 1.25, aiThink: 1, aiTroops: 1.2, aiEarlyMonths: 12, aiWallStart: 0.55, aiWallSlope: 0.0145, aiRampStart: 0.9, playerGold: 0.85,
    desc: '敌方更富更勤，且更会择弱而攻：即使善用委任也有压力。',
    bonus: ['敌方收入 ×1.25、开局兵力 ×1.2', '敌方每月全部城池都会行动、更会择弱而攻（对玩家城池加分）', '敌方城防与编成兵力放开得最快（约 1 年）', '你的开局国库 ×0.85'],
  },
};

export const cityCap = (size: 'S' | 'M' | 'L') => (size === 'L' ? 1000 : size === 'M' ? 650 : 400);

export function cityDef(id: number) {
  return CITIES[id]!;
}
export function absMonth(s: GameState): number {
  return (s.year - s.startYear) * 12 + (s.month - 1);
}
export function rngOf(s: GameState): Rng {
  const r = new Rng(0);
  r.state = s.rngState;
  return r;
}
export function saveRng(s: GameState, r: Rng): void {
  s.rngState = r.state;
}
export function addLog(s: GameState, text: string, kind: LogKind = 'info', faction?: number, city?: number): void {
  s.log.push({ y: s.year, m: s.month, text, kind, faction, city });
  if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
}
/** 国库（全国通用的金钱） */
export const treasuryOf = (s: GameState, f: number): number => (f >= 0 ? s.factions[f]!.treasury : 0);

export function ownerCities(s: GameState, f: number): CityState[] {
  return s.cities.filter((c) => c.owner === f);
}
export function generalsInCity(s: GameState, cityId: number, faction?: number): GeneralState[] {
  return s.generals.filter((g) => g.status === 'active' && g.loc === cityId && g.armyId < 0 && (faction === undefined || g.faction === faction));
}
export function factionGenerals(s: GameState, f: number): GeneralState[] {
  return s.generals.filter((g) => g.status === 'active' && g.faction === f);
}
export function captivesIn(s: GameState, cityId: number): GeneralState[] {
  return s.generals.filter((g) => g.status === 'captive' && g.loc === cityId);
}
export function freeGeneralsIn(s: GameState, cityId: number): GeneralState[] {
  return s.generals.filter((g) => g.status === 'free' && g.loc === cityId);
}

// ---- 武将有效属性 ----
export function itemBonus(_s: GameState, g: GeneralState) {
  const b = { wu: 0, zhi: 0, hp: 0, mp: 0, spd: 0 };
  for (const id of g.items) {
    if (id < 0) continue;
    const it = ITEMS[id]!;
    b.wu += it.wu; b.zhi += it.zhi; b.hp += it.hp; b.mp += it.mp; b.spd += it.spd;
  }
  return b;
}
export const effWu = (s: GameState, g: GeneralState) => Math.min(130, g.wu + itemBonus(s, g).wu);
export const effZhi = (s: GameState, g: GeneralState) => Math.min(130, g.zhi + itemBonus(s, g).zhi);
export const effMaxHp = (s: GameState, g: GeneralState) => g.maxHp + itemBonus(s, g).hp;
export const effMaxMp = (s: GameState, g: GeneralState) => g.maxMp + itemBonus(s, g).mp;
/** 大国动员：占城超过 8 座后，每多一城统兵上限 +4%，至多 +80%（玩家与 AI 同一规则） */
export function mobilize(s: GameState, f: number): number {
  if (f < 0) return 1;
  let n = 0;
  for (const c of s.cities) if (c.owner === f) n++;
  return 1 + Math.min(0.8, Math.max(0, n - 8) * 0.04);
}
export const troopCap = (s: GameState, g: GeneralState) => Math.floor((500 + g.lv * 70 + Math.floor(effWu(s, g) * 2)) * mobilize(s, g.faction));
export function generalPower(s: GameState, g: GeneralState): number {
  return g.troops * (1 + (effWu(s, g) + effZhi(s, g)) / 300) + (effWu(s, g) + effZhi(s, g)) * 4;
}

export function unitAvailable(_s: GameState, city: CityState | null, g: GeneralState, unit: number): boolean {
  const u = UNITS[unit]!;
  if (g.lv < (u.req.lv ?? 0)) return false;
  if (!city) return (u.req.barracks ?? 0) <= 1 && !u.req.stable && !u.req.forge && !u.req.academy;
  const f = city.fac;
  return f.barracks >= (u.req.barracks ?? 0) && f.stable >= (u.req.stable ?? 0) && f.forge >= (u.req.forge ?? 0) && f.academy >= (u.req.academy ?? 0);
}

export function isHostile(s: GameState, a: number, b: number): boolean {
  if (a === b) return false;
  return !(s.factions[a]!.truce[b] !== undefined && s.factions[a]!.truce[b]! > absMonth(s));
}

export function capitalOf(s: GameState, f: number): CityState | undefined {
  const cs = ownerCities(s, f);
  const rank = { L: 3, M: 2, S: 1 } as const;
  return cs.sort((a, b) => rank[CITIES[b.id]!.size] - rank[CITIES[a.id]!.size] || a.id - b.id)[0];
}

export function expNeed(lv: number): number {
  return 60 + lv * 45;
}

// ---- 创建新游戏 ----
const SIZE_BASE = {
  L: { farm: 520, commerce: 540, wall: 420, pop: 90000, gold: 2600, food: 11000, reserve: 1500, fac: { barracks: 2, stable: 1, forge: 1, academy: 1 } },
  M: { farm: 340, commerce: 330, wall: 280, pop: 56000, gold: 1500, food: 7000, reserve: 1000, fac: { barracks: 2, stable: 1, forge: 0, academy: 0 } },
  S: { farm: 210, commerce: 190, wall: 200, pop: 32000, gold: 900, food: 4200, reserve: 550, fac: { barracks: 1, stable: 0, forge: 0, academy: 0 } },
} as const;

export function createGame(scenarioId: number, player: number, difficulty: Difficulty, seed?: number): GameState {
  const sc = SCENARIOS[scenarioId]!;
  const rng = new Rng((seed ?? sc.seed) ^ 0x51ed);
  const letter = (c: string) => c.charCodeAt(0) - 65;
  const owners = sc.owners.split('').map(letter);
  const startGold: number[] = []; // 各城开局的“库银”，随即并入所属势力的国库（随机数的取用顺序与旧版一致）
  const cities: CityState[] = CITIES.map((cd) => {
    const b = SIZE_BASE[cd.size];
    const v = () => rng.range(0.85, 1.15);
    const c = {
      id: cd.id, owner: owners[cd.id]!, farm: Math.round(b.farm * v()), commerce: Math.round(b.commerce * v()), wall: Math.round(b.wall * v()),
      loyalty: rng.int(60, 80), pop: Math.round(b.pop * v()), food: 0, reserve: 0, fac: { ...b.fac }, governor: -1, building: null, lastAttackedDay: -999,
      remit: [], hist: [], mode: 'self' as const,
    };
    startGold[cd.id] = Math.round(b.gold * v());
    c.food = Math.round(b.food * v());
    c.reserve = Math.round(b.reserve * v());
    return c;
  });
  const factions: FactionState[] = FACTIONS.map((f) => ({
    id: f.id, alive: sc.factions.includes(f.id), ruler: f.ruler, isPlayer: f.id === player, truce: {}, stash: [], hostility: {}, grudge: 0,
    treasury: 0, floor: 0, lossMonth: -1, lossBase: 0, lossSum: 0,
  }));
  const generals: GeneralState[] = GENERALS.map((d) => ({
    id: d.id, name: d.name, faction: -1, loc: d.home, armyId: -1, status: 'hidden', captor: -1, lv: d.lv, exp: 0, wu: d.wu, zhi: d.zhi,
    maxHp: d.maxHp, maxMp: d.maxMp, loyalty: d.loyaltyBase, wuF: 0, zhiF: 0, grow: [d.grow[0], d.grow[1]], items: [-1, -1, -1],
    skills: [...d.skills], unit: d.unit, troops: 0, formation: 0, acted: false, age: d.age, kills: 0, searchedIn: d.home, ambitionDone: false,
  }));
  const state: GameState = {
    version: SAVE_VERSION, scenarioId, seed: seed ?? sc.seed, rngState: 1, difficulty, player,
    year: sc.year, month: 1, day: 1, absDay: 0, cities, generals, factions, armies: [], nextArmyId: 1,
    itemLoc: ITEMS.map(() => ({ t: 'x' as const, id: -1 })), log: [], firedEvents: [], flags: {}, pendingChoices: [], ending: null,
    stats: { battles: 0, captures: 0, monthsPlayed: 0 }, startYear: sc.year, yearLimit: sc.yearLimit,
    quests: [], pendingScenes: [], deliveries: [], captureLog: [], story: {},
  };
  // 君主入驻首府
  for (const f of sc.factions) {
    const cap = capitalOf(state, f)!;
    const r = generals[FACTIONS[f]!.ruler]!;
    r.faction = f; r.loc = cap.id; r.status = 'active'; r.loyalty = 100;
    cap.governor = r.id;
    startGold[cap.id] = Math.round(startGold[cap.id]! * 1.3);
  }
  // 其余武将：出身城池所属势力 70% 仕官，其余在野
  const count: Record<number, number> = {};
  for (const g of generals) {
    if (g.id < 10) continue;
    if (GENERALS[g.id]!.debut > 0) { g.status = 'unborn'; g.age = GENERALS[g.id]!.age; continue; }
    const city = cities[GENERALS[g.id]!.home]!;
    const f = city.owner;
    const serving = state.factions[f]!.alive && (count[f] ?? 0) < 12 && rng.chance(0.62);
    g.loc = city.id;
    if (serving) {
      g.faction = f; g.status = 'active'; count[f] = (count[f] ?? 0) + 1;
      g.loyalty = Math.min(100, GENERALS[g.id]!.loyaltyBase + 8);
    } else {
      g.status = rng.chance(0.4) ? 'free' : 'hidden';
    }
  }
  // 势力核心班底（样板人物）：固定归属，驻在离出身地最近的己方城池
  for (const [fk, ids] of Object.entries(CAST)) {
    const f = Number(fk);
    if (!state.factions[f]!.alive) continue;
    const own = ownerCities(state, f);
    for (const id of ids) {
      const g = generals[id]!;
      const home = GENERALS[id]!.home;
      const city = [...own].sort((a, b) => cityDistance(a.id, home) - cityDistance(b.id, home))[0]!;
      g.faction = f; g.status = 'active'; g.loc = city.id; g.loyalty = 92;
    }
  }
  // 每个势力至少 4 名武将：从在野者中补
  for (const f of sc.factions) {
    let guard = 0;
    while (factionGenerals(state, f).length < 4 && guard++ < 20) {
      const pool = generals.filter((g) => (g.status === 'free' || g.status === 'hidden') && g.id >= 10);
      pool.sort((a, b) => cityDistance(a.loc, capitalOf(state, f)!.id) - cityDistance(b.loc, capitalOf(state, f)!.id));
      const g = pool[0];
      if (!g) break;
      g.faction = f; g.status = 'active'; g.loc = capitalOf(state, f)!.id; g.loyalty = 75;
    }
  }
  // 兵力与太守
  for (const c of cities) {
    const gs = generalsInCity(state, c.id, c.owner);
    if (gs.length && c.governor < 0) c.governor = gs.sort((a, b) => b.zhi - a.zhi)[0]!.id;
    const isAi = c.owner !== player;
    const mult = isAi ? DIFFICULTY_INFO[difficulty].aiTroops : 1;
    for (const g of gs) {
      const cap = troopCap(state, g);
      const share = Math.floor(c.reserve / Math.max(1, gs.length - gs.indexOf(g)));
      const take = Math.min(share, Math.round(cap * rng.range(0.55, 0.8) * mult));
      g.troops = take;
      c.reserve -= take;
      const options = UNITS.filter((u) => unitAvailable(state, c, g, u.id));
      const pref = GENERALS[g.id]!.unit;
      g.unit = options.some((u) => u.id === pref) ? pref : options[0]!.id;
      g.formation = g.lv >= 4 && rng.chance(0.5) ? 2 : rng.chance(0.4) ? 1 : 0;
    }
  }
  // 近月记录从开局这一刻起算，选中他国城池时即可对照
  for (const c of cities) c.hist.push([c.reserve + generalsInCity(state, c.id, c.owner).reduce((a, g) => a + g.troops, 0), Math.round(c.wall)]);
  // 各城库银并入国库（玩家一方按难度折算开局资金）
  for (const c of cities) {
    if (c.owner < 0) continue;
    state.factions[c.owner]!.treasury += c.owner === player ? Math.round(startGold[c.id]! * DIFFICULTY_INFO[difficulty].playerGold) : startGold[c.id]!;
  }
  // 宝物：君主各持一件，余者散落于城池
  const order = ITEMS.map((i) => i.id).sort((a, b) => ITEMS[b]!.rarity - ITEMS[a]!.rarity);
  let oi = 0;
  const rulerIds = sc.factions.map((f) => FACTIONS[f]!.ruler);
  for (const rid of rulerIds) {
    const itemId = order[oi++]!;
    equipItem(state, generals[rid]!, itemId);
  }
  const rest = rng.shuffle(order.slice(oi));
  rest.forEach((itemId, i) => {
    if (i < 6) {
      const hold = generals.filter((g) => g.status === 'active' && g.faction >= 0 && g.id >= 10 && g.id % 7 === i % 7)[0];
      if (hold) { equipItem(state, hold, itemId); return; }
    }
    state.itemLoc[itemId] = { t: 'c', id: rng.int(0, 39) };
  });
  state.rngState = rng.state;
  addLog(state, `星历${sc.year}年，${sc.name}。${FACTIONS[player]!.name}踏上了逐鹿九川之路。`, 'info', player);
  return state;
}

export function cityDistance(a: number, b: number): number {
  const ca = CITIES[a]!;
  const cb = CITIES[b]!;
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

// ---- 装备 ----
export function equipItem(s: GameState, g: GeneralState, itemId: number): boolean {
  const it = ITEMS[itemId]!;
  const slot = it.slot === 'weapon' ? 0 : it.slot === 'mount' ? 1 : 2;
  const old = g.items[slot]!;
  if (old >= 0) {
    // 旧物放入势力库
    if (g.faction >= 0) { s.factions[g.faction]!.stash.push(old); s.itemLoc[old] = { t: 's', id: g.faction }; }
    else s.itemLoc[old] = { t: 'x', id: -1 };
  }
  // 从原位置移除
  const loc = s.itemLoc[itemId]!;
  if (loc.t === 's') {
    const st = s.factions[loc.id]!.stash;
    const idx = st.indexOf(itemId);
    if (idx >= 0) st.splice(idx, 1);
  } else if (loc.t === 'g') {
    const og = s.generals[loc.id]!;
    for (let i = 0; i < 3; i++) if (og.items[i] === itemId) og.items[i] = -1;
  }
  g.items[slot] = itemId;
  s.itemLoc[itemId] = { t: 'g', id: g.id };
  return true;
}
export function unequipItem(s: GameState, g: GeneralState, slot: number): void {
  const id = g.items[slot]!;
  if (id < 0) return;
  g.items[slot] = -1;
  if (g.faction >= 0) { s.factions[g.faction]!.stash.push(id); s.itemLoc[id] = { t: 's', id: g.faction }; }
}

export { NEIGHBORS, DAYS_PER_MONTH };
