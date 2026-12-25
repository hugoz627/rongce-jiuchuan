/** 兵种数据（全部原创设定）。数值为“单个士兵单位”的基准值。 */
export type UnitId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface UnitDef {
  id: UnitId;
  name: string;
  desc: string;
  hp: number;
  atk: number;
  def: number;
  spd: number; // px/s
  range: number; // px
  cd: number; // 攻击间隔（秒）
  splash: number; // 溅射半径
  pierce: number; // 无视防御比例
  siege: number; // 对城门倍率
  cost: number; // 每 100 名士兵的金钱
  counters: UnitId[]; // 克制
  req: { barracks?: number; stable?: number; forge?: number; academy?: number; lv?: number };
  ranged: boolean;
  cavalry: boolean;
  glyph: string;
}

export const UNITS: UnitDef[] = [
  { id: 0, name: '戍卫枪兵', desc: '长枪列阵，前后两排可同时刺击，专克骑兵冲锋。', hp: 100, atk: 11, def: 12, spd: 50, range: 31, cd: 1.0, splash: 0, pierce: 0, siege: 0.6, cost: 60, counters: [5, 6], req: { barracks: 1 }, ranged: false, cavalry: false, glyph: '枪' },
  { id: 1, name: '磐盾卫', desc: '重盾抵御箭矢与法术，推进缓慢。', hp: 130, atk: 8, def: 22, spd: 42, range: 16, cd: 1.0, splash: 0, pierce: 0, siege: 0.5, cost: 80, counters: [3, 4], req: { barracks: 1 }, ranged: false, cavalry: false, glyph: '盾' },
  { id: 2, name: '裂甲斧卒', desc: '巨斧劈甲，克制盾兵与枪阵。', hp: 100, atk: 15, def: 9, spd: 46, range: 16, cd: 1.1, splash: 0, pierce: 0.25, siege: 0.9, cost: 80, counters: [1, 0], req: { barracks: 2 }, ranged: false, cavalry: false, glyph: '斧' },
  { id: 3, name: '游猎弓手', desc: '远程轻射，压制斧卒与术士。', hp: 70, atk: 10, def: 5, spd: 48, range: 170, cd: 1.4, splash: 0, pierce: 0, siege: 0.3, cost: 70, counters: [2, 8], req: { barracks: 1 }, ranged: true, cavalry: false, glyph: '弓' },
  { id: 4, name: '穿云弩营', desc: '重弩贯甲，克制重骑与攻城器械。', hp: 75, atk: 16, def: 6, spd: 40, range: 190, cd: 2.2, splash: 0, pierce: 0.5, siege: 0.4, cost: 110, counters: [6, 7], req: { forge: 1 }, ranged: true, cavalry: false, glyph: '弩' },
  { id: 5, name: '追风轻骑', desc: '来去如风，专杀弓弩与术士。', hp: 95, atk: 12, def: 8, spd: 105, range: 16, cd: 0.9, splash: 0, pierce: 0, siege: 0.4, cost: 120, counters: [3, 4], req: { stable: 1 }, ranged: false, cavalry: true, glyph: '骑' },
  { id: 6, name: '玄铠重骑', desc: '人马具甲，碾压斧卒与盾阵。', hp: 160, atk: 17, def: 18, spd: 78, range: 18, cd: 1.0, splash: 0, pierce: 0, siege: 0.7, cost: 200, counters: [2, 1], req: { stable: 2, lv: 8 }, ranged: false, cavalry: true, glyph: '铠' },
  { id: 7, name: '崩城器械', desc: '撞车与投石，攻城利器，野战脆弱。', hp: 180, atk: 9, def: 14, spd: 30, range: 46, cd: 1.8, splash: 18, pierce: 0, siege: 5, cost: 180, counters: [0, 1], req: { forge: 2, lv: 5 }, ranged: false, cavalry: false, glyph: '车' },
  { id: 8, name: '焚天术士', desc: '以火法范围轰击，克制密集枪盾，惧怕骑兵。', hp: 60, atk: 14, def: 3, spd: 45, range: 140, cd: 2.4, splash: 42, pierce: 0.2, siege: 0.8, cost: 150, counters: [0, 1], req: { academy: 1, lv: 6 }, ranged: true, cavalry: false, glyph: '术' },
];

export const COUNTER_BONUS = 1.35;
export const COUNTER_PENALTY = 0.8;

/** 攻击方对防守方的相克倍率 */
export function counterMul(att: UnitId, def: UnitId): number {
  if (UNITS[att]!.counters.includes(def)) return COUNTER_BONUS;
  if (UNITS[def]!.counters.includes(att)) return COUNTER_PENALTY;
  return 1;
}
