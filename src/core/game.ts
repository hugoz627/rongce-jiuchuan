/** 日历推进：把经营、AI、事件、行军组合起来。 */
import { GameState } from './types';
import { processMonth } from './economy';
import { runAI } from './ai';
import { processEvents } from './events';
import { PendingBattle, stepArmies, autoResolve } from './campaign';
import { checkFactions, ensureRuler } from './politics';
import { ownerCities } from './world';

export interface DayResult { pending: PendingBattle[]; newMonth: boolean }

/** autopilot：玩家势力也由 AI 托管（用于无界面模拟） */
export function advanceDay(s: GameState, autopilot = false): DayResult {
  if (s.ending) return { pending: [], newMonth: false };
  s.absDay++;
  s.day++;
  let newMonth = false;
  if (s.day > 30) {
    s.day = 1;
    s.month++;
    if (s.month > 12) { s.month = 1; s.year++; }
    newMonth = true;
    monthlyStep(s, autopilot);
  }
  const pending = stepArmies(s);
  if (newMonth || pending.length) checkFactions(s);
  return { pending, newMonth };
}

function monthlyStep(s: GameState, autopilot: boolean): void {
  s.stats.monthsPlayed++;
  const before = s.cities.map((c) => c.owner).join(',');
  processMonth(s);
  for (const f of s.factions) {
    if (!f.alive) continue;
    ensureRuler(s, f.id);
    if (f.id !== s.player || autopilot) runAI(s, f.id, f.id === s.player ? { think: 1 } : {});
  }
  processEvents(s);
  const after = s.cities.map((c) => c.owner).join(',');
  s.flags['stagnation'] = before === after && s.armies.length === 0 ? (s.flags['stagnation'] ?? 0) + 1 : before === after ? s.flags['stagnation'] ?? 0 : 0;
  void ownerCities;
}

/** 无界面：把所有待决战斗用自动战斗结算 */
export function resolveAllAuto(s: GameState, pending: PendingBattle[]): void {
  for (const pb of pending) autoResolve(s, pb);
}
