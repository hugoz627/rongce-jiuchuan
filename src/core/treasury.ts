/** 国库：全国通用的金钱。各城每月把收入上缴国库；城破时守方按该城“份额”损失一部分，攻方得到其中一半，其余散于战乱。
 *  玩家与 AI 同一规则。所有结算用整数，守方损失 = 攻方所得 + 散失，守恒。 */
import { CityState, GameState } from './types';
import { absMonth, capitalOf, ownerCities } from './world';

/** 城破：国库按份额损失的比例 */
export const LOSS_RATE = 0.6;
/** 首府失守：额外再损失国库的这一比例 */
export const CAPITAL_EXTRA = 0.1;
/** 单次城破至多损失国库的这一比例 */
export const SINGLE_CAP = 0.35;
/** 同一个月内连失多城，合计至多损失月初国库的这一比例 */
export const MONTH_CAP = 0.6;
/** 损失中归攻方的比例，其余视为战乱散失 */
export const LOOT_SHARE = 0.5;
/** 收入记录保留月数 */
export const REMIT_MONTHS = 12;

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** 各城在国库中的权重：近 12 个月月均上缴；新占的城只有占领以来的记录；一点记录也没有的按商业折算 */
export function cityWeights(s: GameState, f: number): Map<number, number> {
  const cs = ownerCities(s, f);
  let sumRemit = 0;
  let sumComm = 0;
  for (const c of cs) if (c.remit.length) { sumRemit += avg(c.remit); sumComm += c.commerce; }
  const perCommerce = sumComm > 0 && sumRemit > 0 ? sumRemit / sumComm : 0.5;
  const w = new Map<number, number>();
  for (const c of cs) w.set(c.id, c.remit.length ? avg(c.remit) : c.commerce * perCommerce);
  return w;
}

/** 某城的份额（0~1）：近 12 个月上缴收入占全国的比例 */
export function cityShare(s: GameState, cityId: number): number {
  const c = s.cities[cityId]!;
  if (c.owner < 0) return 0;
  const w = cityWeights(s, c.owner);
  let total = 0;
  for (const v of w.values()) total += v;
  return total > 0 ? w.get(cityId)! / total : 1 / Math.max(1, w.size);
}

/** 首府：君主所在的己方城；君主不在城中则取最大的城 */
export function capitalCity(s: GameState, f: number): CityState | undefined {
  const r = s.generals[s.factions[f]!.ruler];
  if (r && r.status === 'active' && r.faction === f && r.loc >= 0 && s.cities[r.loc]!.owner === f) return s.cities[r.loc];
  return capitalOf(s, f);
}

export interface LossCalc { share: number; loss: number; gain: number; scatter: number; capital: boolean; last: boolean }

/** 假如此城此刻失守，守方将损失多少（只计算，不改动状态）。last=true 时另有“剩余国库的一半归攻方”未计入。 */
export function calcCityLoss(s: GameState, cityId: number): LossCalc {
  const c = s.cities[cityId]!;
  const f = c.owner;
  if (f < 0) return { share: 0, loss: 0, gain: 0, scatter: 0, capital: false, last: false };
  const fs = s.factions[f]!;
  const T = Math.max(0, Math.floor(fs.treasury));
  const share = cityShare(s, cityId);
  const capital = capitalCity(s, f)?.id === cityId;
  let loss = Math.floor(T * share * LOSS_RATE) + (capital ? Math.floor(T * CAPITAL_EXTRA) : 0);
  loss = Math.min(loss, Math.floor(T * SINGLE_CAP));
  const m = absMonth(s);
  const base = fs.lossMonth === m ? fs.lossBase : T;
  const used = fs.lossMonth === m ? fs.lossSum : 0;
  loss = Math.max(0, Math.min(loss, Math.floor(base * MONTH_CAP) - used, T));
  const gain = Math.floor(loss * LOOT_SHARE);
  return { share, loss, gain, scatter: loss - gain, capital, last: ownerCities(s, f).length === 1 };
}

export interface LossResult extends LossCalc { restToAttacker: number; restScatter: number; total: number; totalGain: number; totalScatter: number }

/** 城破时的国库结算：守方扣除、攻方得其一半、其余散失；失去最后一城则剩余国库一半归攻方、其余消失。须在城池易主之前调用。 */
export function settleCityLoss(s: GameState, cityId: number, attacker: number): LossResult {
  const c = s.cities[cityId]!;
  const f = c.owner;
  const calc = calcCityLoss(s, cityId);
  const res: LossResult = { ...calc, restToAttacker: 0, restScatter: 0, total: calc.loss, totalGain: calc.gain, totalScatter: calc.scatter };
  if (f < 0 || f === attacker) return res;
  const fs = s.factions[f]!;
  const m = absMonth(s);
  if (fs.lossMonth !== m) { fs.lossMonth = m; fs.lossBase = Math.max(0, Math.floor(fs.treasury)); fs.lossSum = 0; }
  fs.treasury -= calc.loss;
  fs.lossSum += calc.loss;
  s.factions[attacker]!.treasury += calc.gain;
  if (calc.last) {
    const rest = Math.max(0, Math.floor(fs.treasury));
    res.restToAttacker = Math.floor(rest * LOOT_SHARE);
    res.restScatter = rest - res.restToAttacker;
    fs.treasury = 0;
    s.factions[attacker]!.treasury += res.restToAttacker;
    res.totalGain += res.restToAttacker;
    res.totalScatter += res.restScatter;
    res.total += rest;
  }
  return res;
}

export const fmtGold = (n: number) => Math.round(n).toLocaleString('zh-CN');
/** 战报：写清守方损失多少、攻方得到多少、散失多少 */
export function lossLine(oldName: string, newName: string, r: LossResult): string {
  const tail = r.last ? `；失去最后一城，剩余国库 ${fmtGold(r.restToAttacker + r.restScatter)} 金，一半归${newName}，一半散尽` : '';
  return `${oldName}国库损失 ${fmtGold(r.total)} 金（该城份额 ${(r.share * 100).toFixed(1)}%${r.capital ? '，首府失守' : ''}）：${newName}缴获 ${fmtGold(r.totalGain)} 金，${fmtGold(r.totalScatter)} 金散于战乱${tail}。`;
}
