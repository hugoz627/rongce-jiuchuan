/** 剧情与任务的声明式类型。数据写在 src/data/story/*.ts，由 core/quests.ts 解释执行。 */

export type CityRef = number; // >=0 城池 id；-1 表示任务参数 params.city
export type StatKey = 'farm' | 'commerce' | 'wall';

/** 前提判断：用于台词、选项、场景改道与任务改道，保证三个剧本、人物存亡变化时剧情仍说得通 */
export type Guard =
  | { g: 'alive'; f: number } // 势力存续
  | { g: 'mine'; gen: number } // 武将在我帐下
  | { g: 'dead'; gen: number }
  | { g: 'own'; city: number } // 城池归我
  | { g: 'holds'; f: number; city: number } // 某势力占有某城
  | { g: 'scenario'; id: number }
  | { g: 'flag'; name: string; v?: number }
  | { g: 'truce'; f: number }
  | { g: 'not'; x: Guard };

export type Cond =
  | { t: 'own'; city: CityRef }
  | { t: 'cities'; n: number; plus?: number } // plus：且较任务开始时至少再多 plus 座
  | { t: 'citiesGain'; n: number }
  | { t: 'ownSet'; cities: number[]; n: number; name: string } // 占有某组城池中的 n 座
  | { t: 'food' | 'gold'; v: number; gain?: boolean } // gain：在任务开始时的基础上再增加 v
  | { t: 'pop'; v: number; gain?: boolean }
  | { t: 'troops'; v: number; gain?: boolean } // 全军（含预备兵）
  | { t: 'sum'; key: StatKey; v: number; gain?: boolean } // 全国某项总和
  | { t: 'stat'; city: CityRef; key: StatKey | 'loyalty'; v: number }
  | { t: 'citiesStat'; key: StatKey; v: number; n: number }
  | { t: 'allLoyalty'; v: number }
  | { t: 'troopsAt'; city: CityRef; v: number }
  | { t: 'recruited'; gen: number }
  | { t: 'gensGain'; n: number } // 新增武将数
  | { t: 'level'; gen: number; v: number }
  | { t: 'kills'; gen: number; n: number }
  | { t: 'killsAll'; n: number } // 我方全体武将合计
  | { t: 'captured'; from: number; n: number } // 自任务开始起，从某势力夺城数（-1 任意，-2 为任务目标势力）
  | { t: 'fallen'; f: number; n: number } // 自任务开始起，某势力失城数（不论谁取）
  | { t: 'othersWar'; n: number } // 自任务开始起，他国之间易手的城池数
  | { t: 'captives'; n: number } // 正关押的俘虏
  | { t: 'truceWith'; faction: number } // -2 = 该任务目标城的现任城主
  | { t: 'truces'; n: number } // 同时维持的停战数
  | { t: 'govStat'; gen: number; key: StatKey; v: number }
  | { t: 'genAt'; gen: number; city: CityRef }
  | { t: 'together'; a: number; b: number } // 两人同在一城或同在一军
  | { t: 'fac'; kind: 'barracks' | 'stable' | 'forge' | 'academy'; lv: number; n: number }
  | { t: 'delivered'; city: CityRef; food?: number; gold?: number }
  | { t: 'noThreat'; city: CityRef; afterDays: number }
  | { t: 'armyGone' };

export type Eff =
  | { k: 'gold' | 'food' | 'reserve' | 'pop'; v: number }
  | { k: 'exp'; gen: number; v: number }
  | { k: 'loyalty'; gen: number; v: number }
  | { k: 'allLoyalty'; v: number } // 全体武将
  | { k: 'cityLoyalty'; v: number } // 全部己方城池民忠
  | { k: 'homeStat'; key: StatKey; v: number } // 首府某项
  | { k: 'item'; id: number }
  | { k: 'flag'; name: string; v?: number }
  | { k: 'start'; quest: string }
  | { k: 'scene'; id: string }
  | { k: 'leaveIf'; gen: number; below: number; else: number }
  | { k: 'join'; gen: number } // 在野或未露面的人物来投
  | { k: 'rally'; n: number; troops: number } // 离首府最近的 n 员在野武将各带旧部来投
  | { k: 'handOver'; gen: number; to: number } // 送还/交出某人给某势力（-1 = 我方）
  | { k: 'truce'; faction: number; months: number } // -2 = 目标城主
  | { k: 'breakTruce'; faction: number }
  | { k: 'warparty'; from: number } // -2 = 离我最近的敌对势力
  | { k: 'incite'; a: number; b: number } // 离间：使 a 真实出兵攻 b（不可行时自动另择一对相邻势力）
  | { k: 'discord'; f: number; v: number } // 某势力全体武将忠诚变化
  | { k: 'sap'; food: number; reserve: number } // 奇袭：目标城粮草、预备兵按比例受损（0~1）
  | { k: 'buyCity'; price: number } // 出资赎买目标城（真实易主）
  | { k: 'ending'; id: string };

/** 任务目标城的选择方式：优先名单，其次按规则另择，保证“目标已归我”或“势力已亡”时仍有去处 */
export type TargetSel =
  | { mode: 'enemy'; prefer?: number[]; f?: number }
  | { mode: 'own'; prefer?: number[] }
  | { mode: 'ownFar' } // 离首府最远的己方城
  | { mode: 'weakEnemy' }; // 相邻敌城中守备最弱者

export interface QuestDef {
  id: string;
  layer: 'main' | 'personal';
  faction: number;
  title: string;
  desc: string; // 可用 {city} {foe} {fa} {fb}
  objectives: Cond[]; // 全部满足
  alt?: Cond[]; // 满足任一也算完成
  redirect?: Array<{ when: Guard[]; quest: string }>; // 前提不成立时改走另一任务
  city?: number; // 默认目标城池（写入任务参数 city）
  target?: TargetSel;
  holdCity?: boolean; // 守城型：到期且仍持有为成功；敌军撤离且过 20 日可提前成功
  minDays?: number; // 最早结算日：条件虽已具备，也须经得起这段时间
  keep?: boolean; // 坚持型：只在到期之日核验
  days: number;
  startAfterDays?: number; // 个人任务：开局后第几天自动开始
  requires?: number; // 需要该武将在我方
  requiresFaction?: number; // 需要该势力存活
  when?: Guard[]; // 个人任务的其他前提
  onStart?: Eff[];
  onDone: Eff[];
  onFail: Eff[];
  doneText: string;
  failText: string;
}

export interface SceneLine {
  who: number; // 武将 id；-1 旁白；-2 我方现任君主
  text: string;
  ext?: boolean; // 帐外之人（来使、来信）：只要在世便可发言
  if?: Guard[];
}
export interface SceneChoice { id: string; label: string; hint: string; effects: Eff[]; if?: Guard[] }
export interface SceneDef {
  id: string;
  title: string;
  lines: SceneLine[];
  choices?: SceneChoice[];
  effects?: Eff[];
  banner?: string;
  alt?: Array<{ when: Guard[]; id: string }>; // 前提不成立时改演另一场景
}
export interface EndingDef { id: string; faction: number; code: 1 | 2 | 3; name: string }
export interface FactionStory {
  faction: number;
  name: string; // 主线名
  theme: string; // 一句话主题，用于选势力页
  prologue: string;
  scenes: SceneDef[];
  quests: QuestDef[];
  endings: EndingDef[];
}

export const N = -1; // 旁白
export const R = -2; // 我方现任君主

type MkQ = Partial<QuestDef> & Pick<QuestDef, 'id' | 'layer' | 'title' | 'desc' | 'objectives' | 'days' | 'doneText' | 'failText'>;
export const mkQuest = (faction: number) => (q: MkQ): QuestDef => ({ faction, onDone: [], onFail: [], ...(faction !== 2 && q.layer === 'main' && !q.holdCity ? { minDays: 60 } : {}), ...q });

/** 场景速写：lines 为 [发言人, 文本, 附加] */
type LineTuple = [number, string] | [number, string, Omit<SceneLine, 'who' | 'text'>];
export function scene(id: string, title: string, lines: LineTuple[], extra: Partial<Omit<SceneDef, 'id' | 'title' | 'lines'>> = {}): SceneDef {
  return { id, title, lines: lines.map(([who, text, x]) => ({ who, text, ...x })), ...extra };
}
export const not = (x: Guard): Guard => ({ g: 'not', x });
export const alive = (f: number): Guard => ({ g: 'alive', f });
export const mine = (gen: number): Guard => ({ g: 'mine', gen });
export const own = (city: number): Guard => ({ g: 'own', city });
export const go = (id: string): Eff => ({ k: 'scene', id });
export const begin = (quest: string): Eff => ({ k: 'start', quest });
export const flag = (name: string, v = 1): Eff => ({ k: 'flag', name, v });
