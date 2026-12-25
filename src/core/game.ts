/** 日历推进：把经营、AI、事件、行军组合起来。 */
import { GameState } from './types';
import { processMonth } from './economy';
import { runAI } from './ai';
import { processEvents } from './events';
import { PendingBattle, stepArmies, autoResolve } from './campaign';
import { checkFactions, ensureRuler } from './politics';
import { ownerCities, rngOf, saveRng } from './world';
import { SCENES } from '../data/quests';
import { finishScene, monthlyStory, tickQuests } from './quests';
import { applyFeuds, checkAmbitions } from './lore';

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
  if (s.quests.length) tickQuests(s);
  if (autopilot) autoScenes(s);
  if (newMonth || pending.length) checkFactions(s);
  return { pending, newMonth };
}

function monthlyStep(s: GameState, autopilot: boolean): void {
  s.stats.monthsPlayed++;
  const before = s.cities.map((c) => c.owner).join(',');
  processMonth(s);
  applyFeuds(s);
  checkAmbitions(s);
  for (const f of s.factions) {
    if (!f.alive) continue;
    ensureRuler(s, f.id);
    if (f.id !== s.player || autopilot) runAI(s, f.id, f.id === s.player ? { think: 1 } : {});
  }
  processEvents(s);
  monthlyStory(s);
  const after = s.cities.map((c) => c.owner).join(',');
  s.flags['stagnation'] = before === after && s.armies.length === 0 ? (s.flags['stagnation'] ?? 0) + 1 : before === after ? s.flags['stagnation'] ?? 0 : 0;
  void ownerCities;
}

/** 无界面：把所有待决战斗用自动战斗结算 */
export function resolveAllAuto(s: GameState, pending: PendingBattle[]): void {
  for (const pb of pending) autoResolve(s, pb);
}

/** 无界面：自动处理剧情抉择（随机选一项），用于模拟与测试 */
export function autoScenes(s: GameState): void {
  let guard = 0;
  while (s.pendingScenes.length && guard++ < 20) {
    const ps = s.pendingScenes.shift()!;
    const rng = rngOf(s);
    const sc = SCENES[ps.id];
    const choice = sc?.choices ? rng.pick(sc.choices).id : null;
    saveRng(s, rng);
    finishScene(s, ps.id, choice, ps.ctx);
  }
}
