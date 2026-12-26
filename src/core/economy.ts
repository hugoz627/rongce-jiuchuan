/** 内政：月度结算与各项命令。全部为纯逻辑。 */
import { CITY_MODES, CityMode, CityState, Facilities, GameState, GeneralState } from './types';
import {
  addLog, absMonth, cityCap, cityDef, DIFFICULTY_INFO, effWu, effZhi, equipItem, factionGenerals,
  generalsInCity, ownerCities, rngOf, saveRng, troopCap, unitAvailable,
} from './world';
import { MAX_SKILLS, canLearn, gainExp, skillLearnCost } from './generals';
import { ITEMS } from '../data/items';
import { GENERALS } from '../data/generals';
import { recruitMod, traitMods } from './lore';
import { FACTIONS } from '../data/factions';
import { SKILLS } from '../data/skills';
import { UNITS } from '../data/units';
import { FORMATIONS } from '../data/formations';
import { ensureRuler, handleGeneralDeath } from './politics';
import { hasRes, infRes, instantBuild, markActed, spendRes } from './sandbox';
import { REMIT_MONTHS } from './treasury';
import { onJoined } from './cheats';

export const HIST_MONTHS = 6;

export interface CmdResult { ok: boolean; msg: string }
const fail = (msg: string): CmdResult => ({ ok: false, msg });
const good = (msg: string): CmdResult => ({ ok: true, msg });

export const COST = {
  develop: 120, reliefGold: 100, reliefFood: 400, wall: 140, recruit: 0.6, search: 80, recruitGeneral: 200, train: 60, reward: 200,
  buildBase: 700, truce: 600,
};

function actor(s: GameState, cityId: number, genId: number): { city: CityState; g: GeneralState } | string {
  const city = s.cities[cityId];
  const g = s.generals[genId];
  if (!city || !g) return '对象不存在';
  if (g.status !== 'active' || g.faction !== city.owner) return '该武将不属于此城所属势力';
  if (g.loc !== cityId || g.armyId >= 0) return `${g.name}不在城中`;
  if (g.acted) return `${g.name}本月已有任务`;
  return { city, g };
}

// ---------- 命令 ----------
export function cmdDevelop(s: GameState, cityId: number, genId: number, kind: 'farm' | 'commerce' | 'wall'): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  const cost = kind === 'wall' ? COST.wall : COST.develop;
  if (!hasRes(s, city, 'gold', cost)) return fail('金钱不足');
  const cap = cityCap(cityDef(cityId).size);
  if (city[kind] >= cap) return fail('已达到上限');
  const rng = rngOf(s);
  const stat = kind === 'wall' ? (effWu(s, g) + effZhi(s, g)) / 2 : effZhi(s, g);
  let gain = Math.round((10 + stat * 0.28) * rng.range(0.85, 1.2) * (city.governor === g.id ? 1.2 : 1));
  gain = Math.min(gain, cap - city[kind]);
  city[kind] += gain;
  spendRes(s, city, 'gold', cost);
  markActed(s, g);
  gainExp(s, g, 14);
  saveRng(s, rng);
  const nm = { farm: '农业', commerce: '商业', wall: '城防' }[kind];
  return good(`${g.name}主持${nm}，提升 ${gain}。`);
}

/** 征税：立刻征收一笔钱，代价是民忠下降 */
export function cmdTax(s: GameState, cityId: number, genId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  if (city.loyalty < 35) return fail('民心不稳，不宜再征税');
  const rng = rngOf(s);
  const gain = Math.round((city.commerce * 0.9 + city.pop / 150) * (0.7 + effZhi(s, g) / 200) * rng.range(0.9, 1.1));
  s.factions[city.owner]!.treasury += gain;
  city.loyalty = Math.max(10, city.loyalty - 6);
  markActed(s, g);
  gainExp(s, g, 8);
  saveRng(s, rng);
  return good(`${g.name}征收赋税 ${gain} 金，民忠下降。`);
}

/** 安民：开仓济贫、平抑粮价，提升民忠 */
export function cmdRelief(s: GameState, cityId: number, genId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  if (city.loyalty >= 100) return fail('民忠已满');
  if (!hasRes(s, city, 'gold', COST.reliefGold)) return fail('金钱不足');
  if (!hasRes(s, city, 'food', COST.reliefFood)) return fail('粮草不足');
  spendRes(s, city, 'gold', COST.reliefGold);
  spendRes(s, city, 'food', COST.reliefFood);
  const gain = 4 + effZhi(s, g) * 0.05 + (city.governor === g.id ? 2 : 0);
  city.loyalty = Math.min(100, city.loyalty + gain);
  markActed(s, g);
  gainExp(s, g, 12);
  return good(`${g.name}开仓安民，民忠升至 ${Math.round(city.loyalty)}。`);
}

export function cmdRecruit(s: GameState, cityId: number, genId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  const rng = rngOf(s);
  const n = Math.round((220 + effWu(s, g) * 3 + city.loyalty * 2) * rng.range(0.85, 1.15));
  const free = infRes(s, city.owner);
  const real = free ? n : Math.min(n, Math.floor(city.pop * 0.25));
  if (real < 50) return fail('人口不足，无法征兵');
  const cost = Math.round(real * COST.recruit);
  if (!hasRes(s, city, 'gold', cost)) return fail(`金钱不足（需要 ${cost}）`);
  if (!hasRes(s, city, 'food', real * 0.3)) return fail('粮草不足');
  spendRes(s, city, 'gold', cost);
  spendRes(s, city, 'food', Math.round(real * 0.3));
  if (!free) city.pop -= real;
  city.reserve += real;
  city.loyalty = Math.max(20, city.loyalty - real / 450);
  markActed(s, g);
  gainExp(s, g, 10);
  saveRng(s, rng);
  return good(`${g.name}征得新兵 ${real} 人。`);
}

export function cmdTrain(s: GameState, cityId: number, genId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  if (!hasRes(s, city, 'food', 100)) return fail('粮草不足');
  spendRes(s, city, 'food', 100);
  markActed(s, g);
  const ups = gainExp(s, g, 36 + g.lv);
  return good(`${g.name}操练部队${ups ? `，升至 ${g.lv} 级` : ''}。`);
}

export function cmdSearch(s: GameState, cityId: number, genId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  if (!hasRes(s, city, 'gold', COST.search)) return fail('金钱不足');
  spendRes(s, city, 'gold', COST.search);
  markActed(s, g);
  gainExp(s, g, 8);
  const rng = rngOf(s);
  const p = 0.3 + effZhi(s, g) * 0.004;
  let msg = `${g.name}四处探访，一无所获。`;
  if (rng.chance(p)) {
    const hidden = s.generals.filter((x) => x.status === 'hidden' && x.loc === cityId);
    const items = s.itemLoc.map((l, i) => ({ l, i })).filter((x) => x.l.t === 'c' && x.l.id === cityId);
    const roll = rng.next();
    if (hidden.length && (roll < 0.6 || !items.length)) {
      const h = rng.pick(hidden);
      h.status = 'free';
      msg = `${g.name}发现了在野的人才——${h.name}（武${h.wu} 智${h.zhi}）！可前往“登用”。`;
    } else if (items.length) {
      const it = rng.pick(items);
      s.factions[city.owner]!.stash.push(it.i);
      s.itemLoc[it.i] = { t: 's', id: city.owner };
      msg = `${g.name}寻得宝物「${ITEMS[it.i]!.name}」！`;
    } else {
      const gold = rng.int(150, 450);
      s.factions[city.owner]!.treasury += gold;
      msg = `${g.name}得到乡绅馈赠 ${gold} 金。`;
    }
  }
  saveRng(s, rng);
  return good(msg);
}

/** 登用在野武将（需要一名执行武将） */
export function cmdHire(s: GameState, cityId: number, genId: number, targetId: number): CmdResult {
  const a = actor(s, cityId, genId);
  if (typeof a === 'string') return fail(a);
  const { city, g } = a;
  const t = s.generals[targetId];
  if (!t || t.status !== 'free' || t.loc !== cityId) return fail('对方不在此城');
  if (!hasRes(s, city, 'gold', COST.recruitGeneral)) return fail('金钱不足');
  spendRes(s, city, 'gold', COST.recruitGeneral);
  markActed(s, g);
  const rng = rngOf(s);
  const fp = FACTIONS[city.owner]!.personality;
  const ruler = s.generals[s.factions[city.owner]!.ruler]!;
  const p = Math.max(0.1, Math.min(0.92, 0.42 + (effZhi(s, g) - t.zhi) * 0.004 + (fp.recruit - 0.5) * 0.3 + (ruler.zhi - 60) * 0.002 + (100 - t.loyalty) * 0.0015));
  const okk = rng.chance(p);
  saveRng(s, rng);
  if (!okk) return good(`${t.name}婉拒了${g.name}的邀请，或许下月可再试。`);
  joinFaction(s, t, city.owner, cityId);
  gainExp(s, g, 12);
  return good(`${t.name}应邀加入，成为帐下一员！`);
}

export function joinFaction(s: GameState, t: GeneralState, f: number, cityId: number): void {
  t.faction = f; t.status = 'active'; t.loc = cityId; t.captor = -1; t.loyalty = Math.max(60, Math.min(85, t.loyalty));
  t.acted = true;
  addLog(s, `${t.name}加入了${FACTIONS[f]!.name}。`, 'good', f, cityId);
  onJoined(s, t);
}

export function cmdReward(s: GameState, cityId: number, targetId: number, what: { gold?: number; item?: number }): CmdResult {
  const city = s.cities[cityId]!;
  const t = s.generals[targetId];
  if (!t || t.status !== 'active' || t.faction !== city.owner || t.loc !== cityId) return fail('对象不在此城');
  if (what.item !== undefined) {
    const f = s.factions[city.owner]!;
    if (!f.stash.includes(what.item)) return fail('库中没有此宝物');
    equipItem(s, t, what.item);
    t.loyalty = Math.min(100, t.loyalty + 6 + ITEMS[what.item]!.rarity * 3);
    return good(`赐予${t.name}「${ITEMS[what.item]!.name}」，忠诚上升。`);
  }
  const gold = what.gold ?? COST.reward;
  if (!hasRes(s, city, 'gold', gold)) return fail('金钱不足');
  if (t.loyalty >= 100) return fail('忠诚已满');
  spendRes(s, city, 'gold', gold);
  t.loyalty = Math.min(100, t.loyalty + Math.round((gold / 25) * traitMods(t.id).reward));
  return good(`赏赐${t.name} ${gold} 金，忠诚升至 ${Math.round(t.loyalty)}。`);
}

export function cmdGovernor(s: GameState, cityId: number, genId: number): CmdResult {
  const city = s.cities[cityId]!;
  const g = s.generals[genId];
  if (!g || g.status !== 'active' || g.faction !== city.owner || g.loc !== cityId) return fail('该武将不在此城');
  city.governor = genId;
  return good(`${g.name}出任${cityDef(cityId).name}太守。`);
}

export function cmdAssign(s: GameState, cityId: number, genId: number, unit: number, troops: number, formation: number): CmdResult {
  const city = s.cities[cityId]!;
  const g = s.generals[genId];
  if (!g || g.status !== 'active' || g.loc !== cityId || g.armyId >= 0 || g.faction !== city.owner) return fail('该武将不在此城');
  if (!unitAvailable(s, city, g, unit)) return fail('当前设施或等级不足以编成该兵种');
  const f = FORMATIONS[formation];
  if (!f || !(g.lv >= (f.req.lv ?? 0) || (f.req.zhi !== undefined && g.zhi >= f.req.zhi))) return fail('该阵形尚未解锁');
  const cap = troopCap(s, g);
  const want = Math.max(0, Math.min(troops, cap));
  if (unit !== g.unit && g.troops > 0) {
    city.reserve += g.troops; // 换兵种需先解散
    g.troops = 0;
  }
  g.unit = unit;
  g.formation = formation;
  const cur = g.troops;
  if (want > cur) {
    const take = infRes(s, city.owner) ? want - cur : Math.min(want - cur, city.reserve);
    city.reserve = Math.max(0, city.reserve - take);
    g.troops += take;
  } else {
    city.reserve += cur - want;
    g.troops = want;
  }
  return good(`${g.name}统率 ${g.troops} 名${UNITS[unit]!.name}，列${f.name}。`);
}

export function cmdBuild(s: GameState, cityId: number, kind: keyof Facilities): CmdResult {
  const city = s.cities[cityId]!;
  if (city.building) return fail('已有设施在建造');
  const lvl = city.fac[kind];
  if (lvl >= 3) return fail('已达最高等级');
  const size = cityDef(cityId).size;
  if (size === 'S' && lvl >= 2) return fail('小城最多建到 2 级');
  const cost = COST.buildBase * (lvl + 1);
  const nm = { barracks: '兵营', stable: '马厩', forge: '工坊', academy: '书院' }[kind];
  if (instantBuild(s, city.owner)) { city.fac[kind]++; return good(`${nm}（${lvl + 1}级）立即建成。`); }
  if (!hasRes(s, city, 'gold', cost)) return fail(`金钱不足（需要 ${cost}）`);
  spendRes(s, city, 'gold', cost);
  city.building = { kind, months: 3 };
  return good(`开始修建${nm}（${lvl + 1}级），需要 3 个月。`);
}

export function cmdLearn(s: GameState, genId: number, skillId: number): CmdResult {
  const g = s.generals[genId]!;
  const city = s.cities[g.loc];
  if (!city || city.owner !== g.faction || g.armyId >= 0) return fail('武将需在本方城中');
  const free = instantBuild(s, g.faction);
  const c = canLearn(g, skillId, free);
  if (!c.ok) return fail(c.why);
  const cost = skillLearnCost(skillId);
  if (!free && !hasRes(s, city, 'gold', cost)) return fail(`金钱不足（需要 ${cost}）`);
  if (!free) spendRes(s, city, 'gold', cost);
  g.skills.push(skillId);
  return good(`${g.name}习得「${SKILLS[skillId]!.name}」。`);
}
export const learnLimit = MAX_SKILLS;

export function cmdCaptive(s: GameState, cityId: number, genId: number, action: 'recruit' | 'release' | 'execute'): CmdResult {
  const city = s.cities[cityId]!;
  const t = s.generals[genId];
  if (!t || t.status !== 'captive' || t.loc !== cityId || t.captor !== city.owner) return fail('该俘虏不在此城');
  const rng = rngOf(s);
  if (action === 'execute') {
    const wasRuler = s.factions.some((f) => f.ruler === t.id);
    handleGeneralDeath(s, t, '被处决');
    // 处决令敌方武将离心、己方仁名受损
    for (const g of factionGenerals(s, city.owner)) g.loyalty = Math.max(20, g.loyalty - (wasRuler ? 3 : 1));
    saveRng(s, rng);
    return good(`${t.name}被处决。`);
  }
  if (action === 'release') {
    const from = t.faction;
    t.status = 'active';
    t.captor = -1;
    if (from >= 0 && s.factions[from]!.alive) {
      const home = s.cities.filter((c) => c.owner === from).sort((a, b) => Math.hypot(cityDef(a.id).x - cityDef(cityId).x, cityDef(a.id).y - cityDef(cityId).y) - Math.hypot(cityDef(b.id).x - cityDef(cityId).x, cityDef(b.id).y - cityDef(cityId).y))[0];
      t.loc = home ? home.id : cityId;
      t.loyalty = Math.min(100, t.loyalty + 10);
      ensureRuler(s, from);
    } else {
      t.status = 'free'; t.faction = -1;
    }
    saveRng(s, rng);
    return good(`释放了${t.name}。`);
  }
  // 招降
  const rulerSelf = s.factions.some((f) => f.ruler === t.id && f.alive);
  const fp = FACTIONS[city.owner]!.personality;
  const ruler = s.generals[s.factions[city.owner]!.ruler]!;
  let p = 0.55 + (ruler.zhi - 60) * 0.003 - (t.loyalty - 60) * 0.008 + (fp.mercy - 0.5) * 0.2 + recruitMod(s, t, city.owner);
  if (rulerSelf) p -= 0.35;
  p = Math.max(0.05, Math.min(0.9, p));
  if (rng.chance(p)) {
    saveRng(s, rng);
    joinFaction(s, t, city.owner, cityId);
    return good(`${t.name}被你的诚意打动，归顺了！`);
  }
  t.loyalty = Math.min(100, t.loyalty + 2);
  saveRng(s, rng);
  return good(`${t.name}宁死不降（可再次劝降）。`);
}

/** 外交：赠礼求和，成功则一段时间内互不攻伐 */
export function cmdTruce(s: GameState, fromFaction: number, toFaction: number, cityId: number): CmdResult {
  const city = s.cities[cityId]!;
  if (city.owner !== fromFaction) return fail('不是本方城池');
  if (!s.factions[toFaction]!.alive) return fail('对方已灭亡');
  if (!hasRes(s, city, 'gold', COST.truce)) return fail(`金钱不足（需要 ${COST.truce}）`);
  const rng = rngOf(s);
  const me = ownerPower(s, fromFaction);
  const them = ownerPower(s, toFaction);
  const fp = FACTIONS[toFaction]!.personality;
  const p = Math.max(0.1, Math.min(0.85, 0.5 + (them / Math.max(1, me) - 1) * 0.15 - fp.aggr * 0.35 + 0.15));
  spendRes(s, city, 'gold', COST.truce);
  if (rng.chance(p)) {
    const until = absMonth(s) + 12;
    s.factions[fromFaction]!.truce[toFaction] = until;
    s.factions[toFaction]!.truce[fromFaction] = until;
    saveRng(s, rng);
    return good(`${FACTIONS[toFaction]!.name}接受了礼物，双方约定停战一年。`);
  }
  saveRng(s, rng);
  return good(`${FACTIONS[toFaction]!.name}收下了礼物，却拒绝停战。`);
}

// ---------- 委任与批量命令 ----------
export function cmdSetMode(s: GameState, cityId: number, mode: CityMode): CmdResult {
  const city = s.cities[cityId];
  if (!city || city.owner !== s.player) return fail('不是本方城池');
  if (!CITY_MODES.some((m) => m[0] === mode)) return fail('没有这种委任方式');
  city.mode = mode;
  const nm = CITY_MODES.find((m) => m[0] === mode)![1];
  return good(mode === 'self' ? `${cityDef(cityId).name}改由你亲自管理。` : `${cityDef(cityId).name}委任太守，方式：${nm}。每月末空闲的武将会自动做事。`);
}
export function cmdSetFloor(s: GameState, floor: number): CmdResult {
  const v = Math.max(0, Math.min(1e7, Math.round(Number.isFinite(floor) ? floor : 0)));
  s.factions[s.player]!.floor = v;
  return good(`国库保底金额设为 ${v}：委任的城不会把国库花到这个数以下。`);
}

/** 亲自管理的城池中，本月还没有行动的在城武将 */
export function idleGenerals(s: GameState, f: number = s.player): GeneralState[] {
  return s.generals.filter((g) => g.status === 'active' && g.faction === f && g.loc >= 0 && g.armyId < 0 && !g.acted && s.cities[g.loc]!.owner === f && s.cities[g.loc]!.mode === 'self');
}

export type BatchKind = 'farm' | 'commerce' | 'wall' | 'recruit' | 'train' | 'relief';
export const BATCH_LABELS: Record<BatchKind, string> = { farm: '开发农业', commerce: '开发商业', wall: '修筑城防', recruit: '征兵', train: '练兵', relief: '安民' };

/** 本城全部空闲武将都执行同一项命令；钱不够、已达上限等造成的失败自动停下 */
export function cmdBatch(s: GameState, cityId: number, kind: BatchKind): CmdResult {
  const city = s.cities[cityId];
  if (!city || city.owner !== s.player) return fail('不是本方城池');
  const idle = generalsInCity(s, cityId, city.owner).filter((g) => !g.acted);
  if (!idle.length) return fail('本城没有空闲武将');
  const order = [...idle].sort((a, b) => (kind === 'recruit' || kind === 'train' ? effWu(s, b) - effWu(s, a) : effZhi(s, b) - effZhi(s, a)));
  let n = 0;
  let last = '';
  for (const g of order) {
    const r = kind === 'recruit' ? cmdRecruit(s, cityId, g.id) : kind === 'train' ? cmdTrain(s, cityId, g.id) : kind === 'relief' ? cmdRelief(s, cityId, g.id) : cmdDevelop(s, cityId, g.id, kind);
    if (!r.ok) { last = r.msg; break; }
    n++;
  }
  if (n === 0) return fail(last || '无法执行');
  return good(`本城 ${n} 名空闲武将执行了“${BATCH_LABELS[kind]}”${n < order.length ? `（其余 ${order.length - n} 人因“${last}”未执行）` : ''}。`);
}

export function ownerPower(s: GameState, f: number): number {
  let p = 0;
  for (const g of s.generals) if (g.faction === f && g.status === 'active') p += g.troops;
  for (const c of s.cities) if (c.owner === f) p += c.reserve + c.commerce * 0.5;
  return p;
}

// ---------- 月度结算 ----------
export function cityIncome(s: GameState, c: CityState): number {
  const f = c.owner;
  const diff = f >= 0 && !s.factions[f]!.isPlayer ? DIFFICULTY_INFO[s.difficulty].aiIncome : 1;
  return Math.round((c.commerce * 0.5 + c.pop / 260) * (0.5 + c.loyalty / 200) * diff);
}
export function cityUpkeep(s: GameState, c: CityState): { gold: number; food: number } {
  let troops = c.reserve;
  for (const g of generalsInCity(s, c.id, c.owner)) troops += g.troops;
  return { gold: Math.round(troops * 0.09), food: Math.round(troops * 0.12) };
}
export function cityHarvest(c: CityState, month: number): number {
  const base = month === 10 ? 8 : month === 6 ? 4 : 0;
  return Math.round(c.farm * base * (0.6 + c.loyalty / 250));
}

/** 本月被围：近 30 日内遭到攻城，则这个月该城不上缴收入（仍可从国库支出） */
export const cityBesieged = (s: GameState, c: CityState): boolean => c.lastAttackedDay > s.absDay - 30;

/** 月度军饷与欠饷逃散：军饷由国库统一支付；不足时按缺口比例在各城同比例逃散，不会让某一座城独自背锅 */
function payMilitary(s: GameState, f: number, cs: CityState[], income: number): void {
  const fs = s.factions[f]!;
  fs.treasury += income;
  if (infRes(s, f)) return; // 体验模式：军饷不扣
  let upkeep = 0;
  for (const c of cs) upkeep += cityUpkeep(s, c).gold;
  if (fs.treasury >= upkeep) { fs.treasury -= upkeep; return; }
  const d = upkeep > 0 ? (upkeep - fs.treasury) / upkeep : 0; // 缺口占军饷的比例（0~1）
  s.flags['short' + f] = (s.flags['short' + f] ?? 0) + 1; // 记欠饷次数（模拟与测试用）
  fs.treasury = 0;
  const keep = 1 - 0.05 * d; // 全额欠饷时与旧版一致：每月逃散 5%
  for (const c of cs) {
    c.reserve = Math.floor(c.reserve * keep);
    for (const g of generalsInCity(s, c.id, f)) g.troops = Math.floor(g.troops * keep);
    c.loyalty = Math.max(15, c.loyalty - 1.5 * d);
  }
  if (f === s.player) addLog(s, `国库告急，军饷缺口 ${Math.round(d * 100)}%，各城士兵按比例逃散 ${(5 * d).toFixed(1)}%！`, 'bad', f);
}

export function processMonth(s: GameState): void {
  const rng = rngOf(s);
  // 1. 各城收入上缴国库，军饷从国库统一支付
  for (const fs of s.factions) {
    if (!fs.alive) continue;
    const cs = ownerCities(s, fs.id);
    let income = 0;
    for (const c of cs) {
      const inc = cityBesieged(s, c) ? 0 : cityIncome(s, c);
      income += inc;
      c.remit.push(inc);
      if (c.remit.length > REMIT_MONTHS) c.remit.splice(0, c.remit.length - REMIT_MONTHS);
    }
    payMilitary(s, fs.id, cs, income);
  }
  // 2. 各城粮草、人口、民忠、设施
  for (const c of s.cities) {
    if (c.owner < 0 || !s.factions[c.owner]!.alive) continue;
    const diff = !s.factions[c.owner]!.isPlayer ? DIFFICULTY_INFO[s.difficulty].aiIncome : 1;
    const up = cityUpkeep(s, c);
    const free = infRes(s, c.owner); // 体验模式：军粮不扣
    c.food += Math.round(cityHarvest(c, s.month) * diff);
    if (!free) c.food -= up.food;
    if (c.food < 0) {
      c.food = 0;
      // 缺粮逃兵
      c.reserve = Math.floor(c.reserve * 0.92);
      for (const g of generalsInCity(s, c.id, c.owner)) g.troops = Math.floor(g.troops * 0.92);
      c.loyalty = Math.max(15, c.loyalty - 3);
      if (c.owner === s.player) addLog(s, `${cityDef(c.id).name}粮草告罄，士兵逃散！`, 'bad', c.owner, c.id);
    }
    const popCap = 22000 + c.farm * 120;
    c.pop = Math.min(popCap, Math.round(c.pop * (1 + 0.004 * (c.loyalty / 100))));
    if (c.pop > popCap) c.pop = popCap;
    const target = c.governor >= 0 ? 72 : 60;
    c.loyalty += Math.max(-1, Math.min(1.2, (target - c.loyalty) * 0.05));
    c.loyalty = Math.max(10, Math.min(100, c.loyalty));
    if (c.building) {
      c.building.months--;
      if (c.building.months <= 0) {
        c.fac[c.building.kind]++;
        if (c.owner === s.player) addLog(s, `${cityDef(c.id).name}的设施建成了。`, 'good', c.owner, c.id);
        c.building = null;
      }
    }
    // 回复预备兵上限处理：避免数值爆炸
    c.reserve = Math.max(0, Math.round(c.reserve));
    c.farm = Math.min(c.farm, cityCap(cityDef(c.id).size));
    // 月末记一笔兵力与城防，供对照对方近几个月的变化
    c.hist.push([c.reserve + generalsInCity(s, c.id, c.owner).reduce((a, g) => a + g.troops, 0), Math.round(c.wall)]);
    if (c.hist.length > HIST_MONTHS) c.hist.splice(0, c.hist.length - HIST_MONTHS);
  }
  // 武将
  for (const g of s.generals) {
    g.acted = false;
    if (g.status === 'active') {
      g.loyalty += (62 - g.loyalty) * 0.01;
      if (s.factions[g.faction]?.ruler === g.id) g.loyalty = 100;
      // 低忠诚叛离
      if (g.loyalty < 30 && g.id !== s.factions[g.faction]!.ruler && g.armyId < 0 && rng.chance(0.06)) {
        const from = g.faction;
        g.faction = -1;
        g.status = 'free';
        g.troops = 0;
        s.cities.forEach((c) => { if (c.governor === g.id) c.governor = -1; });
        addLog(s, `${g.name}对${FACTIONS[from]!.name}心灰意冷，离去了。`, 'bad', from, g.loc);
      }
    } else if (g.status === 'captive') {
      g.loyalty = Math.max(0, g.loyalty - 0.3);
    }
  }
  // 新年：增龄与寿终
  if (s.month === 1) {
    for (const g of s.generals) {
      if (g.status === 'dead') continue;
      if (g.status === 'unborn') {
        const d = GENERALS[g.id]!.debut;
        if (s.year - s.startYear >= d) {
          g.status = rng.chance(0.5) ? 'free' : 'hidden';
          g.loc = rng.int(0, 39);
          g.searchedIn = g.loc;
          if (g.status === 'free') addLog(s, `${g.name}初出茅庐，现身于${cityDef(g.loc).name}。`, 'event', -1, g.loc);
        }
        continue;
      }
      g.age++;
      if (g.age >= 66 && rng.chance((g.age - 64) * 0.03)) {
        const wasActive = g.status === 'active';
        if (wasActive || g.status === 'captive' || g.status === 'free') {
          handleGeneralDeath(s, g, g.age > 70 ? '寿终正寝' : '染疾病逝');
        }
      }
    }
  }
  saveRng(s, rng);
}

