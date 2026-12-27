/** 体验模式：玩家一侧的各项“作弊式”便利开关。全部只对玩家势力生效，且只在 state.sandbox 存在时才起作用。
 *  无限资源并不真的把数值改成无穷大：核心里只是“不检查、不扣除”，界面显示为 ∞，因此不会溢出或产生 NaN。 */
import { GameState, SandboxOpts } from './types';

export const SANDBOX_LABELS: Array<[keyof Omit<SandboxOpts, 'on' | 'temp'>, string, string, boolean]> = [
  ['infRes', '金钱、粮草、预备兵无限', '只对你的势力生效；界面显示为“∞”，不影响敌方。', true],
  ['infActions', '武将每月行动次数不限', '同一名武将本月可重复执行内政命令。', true],
  ['instant', '设施立即建成，学技能不受限', '建设不花钱、不等待；学技能不看等级与费用（仍需空余技能位）。', true],
  ['fastMarch', '行军加速', '我方部队行军速度提高到 4 倍。', true],
  ['infMp', '战斗技力无限、技能无冷却', '只对我方武将生效。', true],
  ['autoMax', '新加入的武将自动满级', '登用、招降、来投的武将一入帐就升到等级上限（已在帐下的不受影响，可用“一键满级”）。', true],
  ['noAttack', '敌方不主动进攻', '敌国不会向你的城池出兵（他们之间仍会交战）。', false],
  ['noLoss', '我方武将不会阵亡或被俘', '战败、城破、寿终都不会失去武将。', false],
];

export function defaultSandbox(temp = false): SandboxOpts {
  return { on: true, infRes: true, infActions: true, instant: true, fastMarch: true, infMp: true, autoMax: true, noAttack: false, noLoss: false, temp };
}

export const sandboxOf = (s: GameState): SandboxOpts | null => (s.sandbox?.on ? s.sandbox : null);
const mine = (s: GameState, faction: number) => faction === s.player;

export const infRes = (s: GameState, faction: number): boolean => !!sandboxOf(s)?.infRes && mine(s, faction);
export const infActions = (s: GameState, faction: number): boolean => !!sandboxOf(s)?.infActions && mine(s, faction);
export const instantBuild = (s: GameState, faction: number): boolean => !!sandboxOf(s)?.instant && mine(s, faction);
export const fastMarch = (s: GameState, faction: number): boolean => !!sandboxOf(s)?.fastMarch && mine(s, faction);
export const noAttack = (s: GameState): boolean => !!sandboxOf(s)?.noAttack;
export const noLoss = (s: GameState, faction: number): boolean => !!sandboxOf(s)?.noLoss && mine(s, faction);

/** 进入体验模式：复制整份状态（不改动原状态），打开全部默认开关 */
export function sandboxCopy(s: GameState, opts?: Partial<SandboxOpts>): GameState {
  const c = JSON.parse(JSON.stringify(s)) as GameState;
  c.sandbox = { ...defaultSandbox(), ...opts, on: true };
  return c;
}

// ---- 命令里用到的小工具 ----
import { CityState, GeneralState } from './types';
export const markActed = (s: GameState, g: GeneralState): void => { g.acted = !infActions(s, g.faction); };
/** 金钱取自国库，粮草取自该城 */
export const hasRes = (s: GameState, c: CityState, k: 'gold' | 'food', n: number): boolean => infRes(s, c.owner) || (k === 'gold' ? s.factions[c.owner]!.treasury >= n : c.food >= n);
export const spendRes = (s: GameState, c: CityState, k: 'gold' | 'food', n: number): void => {
  if (infRes(s, c.owner)) return;
  if (k === 'gold') s.factions[c.owner]!.treasury -= n; else c.food -= n;
};
