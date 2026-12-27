/** 游戏状态类型：全部为可 JSON 序列化的纯数据。 */
export type Difficulty = 'easy' | 'normal' | 'hard';
export type GeneralStatus = 'active' | 'captive' | 'free' | 'dead' | 'hidden' | 'unborn';

export interface Facilities {
  barracks: number; // 兵营 1-3
  stable: number; // 马厩 0-3
  forge: number; // 工坊 0-3
  academy: number; // 书院 0-3
}

/** 太守委任方式：亲自管理 / 均衡 / 重农商 / 重军备 / 重城防 */
export type CityMode = 'self' | 'balanced' | 'econ' | 'military' | 'wall';
export const CITY_MODES: Array<[CityMode, string, string]> = [
  ['self', '亲自管理', '全部由你下令；本月还有空闲武将时会提醒。'],
  ['balanced', '均衡', '空闲武将按与敌方相同的决策逻辑，农、商、兵、防兼顾。'],
  ['econ', '重农商', '优先开发农业与商业、建书院；前线仍会保留基本城防。'],
  ['military', '重军备', '优先征兵、编成、练兵与修兵营马厩工坊。'],
  ['wall', '重城防', '优先修筑城防并补足守军，适合前线与要塞。'],
];

export interface CityState {
  id: number;
  owner: number;
  farm: number;
  commerce: number;
  wall: number;
  loyalty: number; // 民忠
  pop: number;
  food: number;
  reserve: number; // 预备兵（未编入武将）
  fac: Facilities;
  governor: number; // 太守，-1 无
  building: { kind: keyof Facilities; months: number } | null;
  lastAttackedDay: number;
  remit: number[]; // 近 12 个月上缴国库的收入（最新在后；围城当月记 0）
  hist: Array<[number, number]>; // 近 6 个月月末的 [城中兵力, 城防]，供对照对方增长
  mode: CityMode; // 委任方式（只对玩家的城有意义）
}

export interface GeneralState {
  id: number;
  name: string;
  faction: number; // -1 在野
  loc: number; // 所在城池；行军中为 -1
  armyId: number; // 所在部队，-1 无
  status: GeneralStatus;
  captor: number; // 被俘时的俘获势力
  lv: number;
  exp: number;
  wu: number;
  zhi: number;
  maxHp: number;
  maxMp: number;
  loyalty: number;
  wuF: number; // 成长累计小数
  zhiF: number;
  grow: [number, number];
  items: [number, number, number]; // 武器 坐骑 宝物，-1 无
  skills: number[];
  unit: number;
  troops: number;
  formation: number;
  acted: boolean;
  age: number;
  kills: number;
  searchedIn: number; // 在野武将位于哪座城（用于搜索）
  ambitionDone: boolean; // 个人志向是否已达成
}

export interface FactionState {
  id: number;
  alive: boolean;
  ruler: number;
  isPlayer: boolean;
  truce: Record<number, number>; // 对某势力停战到绝对月份
  stash: number[]; // 持有的未装备宝物
  hostility: Record<number, number>;
  lastRulerDeath?: number;
  grudge: number;
  treasury: number; // 国库：全国通用的金钱
  floor: number; // 保底金额：委任的城不会把国库花到这个数以下
  lossMonth: number; // 城破损失的当月记录（月内合计上限用）
  lossBase: number;
  lossSum: number;
}

export type ArmyKind = 'attack' | 'move' | 'transport';

export interface ArmyState {
  id: number;
  faction: number;
  generals: number[];
  path: number[];
  seg: number; // 当前所在边起点索引
  t: number; // 0..1 边上的进度
  kind: ArmyKind;
  cargo: { gold: number; food: number; reserve: number };
  origin: number;
  engaged: boolean; // 已被战斗锁定
  noBattleUntil: number; // 绝对日，之前不会再触发遭遇战
}

export type LogKind = 'info' | 'war' | 'event' | 'econ' | 'good' | 'bad';
export interface LogEntry {
  y: number;
  m: number;
  text: string;
  kind: LogKind;
  faction?: number;
  city?: number;
}

export type EndingKind = 'victory' | 'defeat' | 'timeup' | 'unified-by-other';
export interface Ending {
  kind: EndingKind;
  winner: number;
  year: number;
  month: number;
  text: string;
}

export interface PendingChoice {
  eventId: string;
  title: string;
  text: string;
  options: Array<{ label: string; id: string }>;
  ctx: Record<string, number>;
}

/** 任务实例（主线 / 个人 / 军情）。文本在创建时按局势解析并存档。 */
export interface QuestState {
  id: string; // 实例 id（军情任务带序号）
  def: string; // 定义 id
  layer: 'main' | 'personal' | 'dispatch';
  status: 'active' | 'done' | 'failed';
  startAbs: number;
  deadlineAbs: number; // 0 表示无时限
  endAbs: number;
  params: Record<string, number>;
  base: Record<string, number>; // 开始时的基线（击破数、占城数等）
  title: string;
  desc: string;
  result?: string;
}

export interface DeliveryRecord { faction: number; city: number; gold: number; food: number; reserve: number; abs: number; army: number }
export interface CaptureRecord { by: number; from: number; city: number; abs: number }
export interface PendingScene { id: string; ctx: Record<string, number> }

/** 体验模式开关（只对玩家势力生效）；缺省 / on=false 即正式游戏 */
export interface SandboxOpts {
  on: boolean;
  infRes: boolean; // 金钱、粮草、预备兵无限
  infActions: boolean; // 武将每月行动次数不限
  instant: boolean; // 设施立即建成、学技能不受等级和费用限制
  fastMarch: boolean; // 行军加速
  infMp: boolean; // 战斗中技力无限、技能无冷却
  noAttack: boolean; // 敌方不主动进攻
  noLoss: boolean; // 我方武将不会阵亡或被俘
  autoMax?: boolean; // 新加入的武将自动满级（缺省视为开启）
  temp: boolean; // “直接体验”临时局：不进自动存档
}

export interface GameState {
  version: number;
  scenarioId: number;
  seed: number;
  rngState: number;
  difficulty: Difficulty;
  player: number;
  year: number;
  month: number;
  day: number; // 当月第几天 1..30
  absDay: number;
  cities: CityState[];
  generals: GeneralState[];
  factions: FactionState[];
  armies: ArmyState[];
  nextArmyId: number;
  itemLoc: Array<{ t: 'g' | 's' | 'c' | 'x'; id: number }>;
  log: LogEntry[];
  firedEvents: string[];
  flags: Record<string, number>;
  pendingChoices: PendingChoice[];
  ending: Ending | null;
  stats: { battles: number; captures: number; monthsPlayed: number };
  startYear: number;
  yearLimit: number;
  quests: QuestState[];
  pendingScenes: PendingScene[];
  deliveries: DeliveryRecord[];
  captureLog: CaptureRecord[];
  story: Record<string, number>; // 剧情标记与选择（独立于 flags，便于旧档升级）
  sandbox?: SandboxOpts; // 体验模式；正式游戏没有此字段
}

export const DAYS_PER_MONTH = 30;
export const SAVE_VERSION = 4;
