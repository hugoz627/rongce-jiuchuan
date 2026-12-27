/** 体验模式的“一键”便利：满级、补兵、补忠诚。只在体验模式可用，核心函数自身也会拒绝正式局。 */
import { GameState, GeneralState } from './types';
import type { CmdResult } from './economy';
import { MAX_LEVEL, gainExp } from './generals';
import { effMaxHp, effMaxMp, expNeed, troopCap } from './world';
import { sandboxOf } from './sandbox';

const fail = (msg: string): CmdResult => ({ ok: false, msg });
const REFUSE = '只有体验模式可用。';

/** 我方可被升级的武将：在我方麾下（含行军途中），被俘、在野、他国的不算 */
export const mineGenerals = (s: GameState): GeneralState[] => s.generals.filter((g) => g.status === 'active' && g.faction === s.player);

/** 直接升到等级上限：用与正常升级完全相同的逐级结算（成长累计、体力技力、统兵上限都由等级推出），不占行动次数 */
export function levelToMax(s: GameState, g: GeneralState): number {
  let ups = 0;
  while (g.lv < MAX_LEVEL) ups += gainExp(s, g, Math.max(1, expNeed(g.lv) - g.exp), true);
  return ups;
}

function summary(label: string, before: number[], gens: GeneralState[]): CmdResult {
  const ups = gens.reduce((a, g, i) => a + (g.lv - before[i]!), 0);
  const n = gens.filter((g, i) => g.lv > before[i]!).length;
  return { ok: true, msg: n ? `${label}：${n} 人升到 ${MAX_LEVEL} 级（共提升 ${ups} 级），体力技力补满。` : `${label}：没有可升级的武将（都已满级）。` };
}

export function cmdMaxLevel(s: GameState, genId: number): CmdResult {
  if (!sandboxOf(s)) return fail(REFUSE);
  const g = s.generals[genId];
  if (!g || g.status !== 'active' || g.faction !== s.player) return fail('只能给我方武将升级');
  if (g.lv >= MAX_LEVEL) return fail(`${g.name}已是 ${MAX_LEVEL} 级`);
  const b = g.lv;
  levelToMax(s, g);
  return { ok: true, msg: `${g.name}由 ${b} 级升到 ${g.lv} 级（体力 ${effMaxHp(s, g)}、技力 ${effMaxMp(s, g)}，统兵上限 ${troopCap(s, g)}）。` };
}

/** cityId 缺省为全国；给出则只升该城中的武将 */
export function cmdMaxLevelAll(s: GameState, cityId?: number): CmdResult {
  if (!sandboxOf(s)) return fail(REFUSE);
  const gens = mineGenerals(s).filter((g) => cityId === undefined || (g.loc === cityId && g.armyId < 0));
  const before = gens.map((g) => g.lv);
  for (const g of gens) levelToMax(s, g);
  return summary(cityId === undefined ? '全国武将满级' : '本城武将满级', before, gens);
}

/** 全国兵力补满：按（可能已提高的）统兵上限补足，兵种与阵形不变 */
export function cmdFillTroops(s: GameState): CmdResult {
  if (!sandboxOf(s)) return fail(REFUSE);
  let n = 0; let add = 0;
  for (const g of mineGenerals(s)) {
    const cap = troopCap(s, g);
    if (g.troops < cap) { add += cap - g.troops; g.troops = cap; n++; }
  }
  return n ? { ok: true, msg: `${n} 名武将的兵力补满，共补 ${add.toLocaleString('zh-CN')} 人（兵种、阵形不变）。` } : { ok: true, msg: '兵力都已补满。' };
}

export function cmdFillLoyalty(s: GameState): CmdResult {
  if (!sandboxOf(s)) return fail(REFUSE);
  let n = 0;
  for (const g of mineGenerals(s)) if (g.loyalty < 100) { g.loyalty = 100; n++; }
  return { ok: true, msg: n ? `${n} 名武将的忠诚补满。` : '忠诚都已满。' };
}

/** 全国是否还有未满级的我方武将（按钮置灰用） */
export const anyBelowMax = (s: GameState, cityId?: number): boolean => mineGenerals(s).some((g) => g.lv < MAX_LEVEL && (cityId === undefined || (g.loc === cityId && g.armyId < 0)));

/** 新加入的武将自动满级（体验开关“autoMax”，默认开启）；各处武将加入我方时调用 */
export function onJoined(s: GameState, g: GeneralState): void {
  const sb = sandboxOf(s);
  if (sb && sb.autoMax !== false && g.status === 'active' && g.faction === s.player) levelToMax(s, g);
}
