import { createGame, generalsInCity, ownerCities } from '../src/core/world';
import { GameState } from '../src/core/types';

export function mkGame(scenario = 0, player = 0, seed = 1, difficulty: 'easy' | 'normal' | 'hard' = 'normal'): GameState {
  return createGame(scenario, player, difficulty, seed);
}
export function playerCity(s: GameState) {
  return ownerCities(s, s.player).find((c) => generalsInCity(s, c.id, s.player).length > 0)!;
}

export const treasury = (s: GameState, f: number = s.player): number => s.factions[f]!.treasury;
export const setTreasury = (s: GameState, n: number, f: number = s.player): void => { s.factions[f]!.treasury = n; };

/** 把当前版本写出的存档信封改回“城池各自存金”的旧格式（用于旧档升级测试） */
export function asOldFormat(env: any, goldPerCity = 100): void {
  for (const c of env.state.cities) { c.gold = goldPerCity; delete c.remit; delete c.hist; delete c.mode; }
  for (const f of env.state.factions) { delete f.treasury; delete f.floor; delete f.lossMonth; delete f.lossBase; delete f.lossSum; }
}
