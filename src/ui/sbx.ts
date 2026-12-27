/** 体验模式的界面辅助：无限资源显示为 ∞。 */
import { GameState } from '../core/types';
import { infRes, instantBuild, sandboxOf } from '../core/sandbox';
import { fmt } from './dom';

/** 资源数字的显示：体验模式下我方资源写作 ∞ */
export const resTxt = (s: GameState, owner: number, n: number): string => (infRes(s, owner) ? '∞' : fmt(n));
export const isSandbox = (s: GameState): boolean => !!sandboxOf(s);
export const costTxt = (s: GameState, owner: number, label: string): string => (instantBuild(s, owner) ? '免费' : label);
/** 兵力显示：体验模式下预备兵为 ∞，写作“编成兵力+∞” */
export const troopTxt = (s: GameState, owner: number, inUnits: number, reserve: number): string => (infRes(s, owner) ? `${fmt(inUnits)}+∞` : fmt(inUnits + reserve));
