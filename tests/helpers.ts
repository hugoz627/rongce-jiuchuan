import { createGame, generalsInCity, ownerCities } from '../src/core/world';
import { GameState } from '../src/core/types';

export function mkGame(scenario = 0, player = 0, seed = 1, difficulty: 'easy' | 'normal' | 'hard' = 'normal'): GameState {
  return createGame(scenario, player, difficulty, seed);
}
export function playerCity(s: GameState) {
  return ownerCities(s, s.player).find((c) => generalsInCity(s, c.id, s.player).length > 0)!;
}
