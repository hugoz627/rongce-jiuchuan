/** 日历推进：把经营、AI、事件、行军组合起来。 */
import { GameState } from './types';
import { processMonth } from './economy';
import { runAI, runDelegates } from './ai';
import { runQuestPilot } from './questpilot';
import { processEvents } from './events';
import { PendingBattle, stepArmies, autoResolve } from './campaign';
import { checkFactions, ensureRuler, submitRemnants } from './politics';
import { ownerCities, rngOf, saveRng } from './world';
import { finishScene, resolveScene, monthlyStory, tickQuests } from './quests';
import { applyFeuds, checkAmbitions } from './lore';

export interface DayResult { pending: PendingBattle[]; newMonth: boolean }

/** 托管方式：true = 玩家势力由战略 AI 代管；'quest' = 另由任务托管按任务目标行事（均仅用于无界面模拟） */
export type Autopilot = boolean | 'quest';
export function advanceDay(s: GameState, autopilot: Autopilot = false, pick: Record<string, string> = {}): DayResult {
  if (s.ending) return { pending: [], newMonth: false };
  s.absDay++;
  s.day++;
  let newMonth = false;
  if (s.day > 30) {
    runDelegates(s); // 月末：委任的城池让当月仍空闲的武将自动做事（玩家亲自下的命令已先占用了武将）
    s.day = 1;
    s.month++;
    if (s.month > 12) { s.month = 1; s.year++; }
    newMonth = true;
    monthlyStep(s, autopilot);
  }
  const pending = stepArmies(s);
  if (s.quests.length) tickQuests(s);
  if (autopilot) autoScenes(s, pick);
  if (newMonth || pending.length) checkFactions(s);
  return { pending, newMonth };
}

function monthlyStep(s: GameState, autopilot: Autopilot): void {
  s.stats.monthsPlayed++;
  const before = s.cities.map((c) => c.owner).join(',');
  processMonth(s);
  applyFeuds(s);
  checkAmbitions(s);
  for (const f of s.factions) {
    if (!f.alive) continue;
    ensureRuler(s, f.id);
    if (f.id !== s.player) runAI(s, f.id, {});
    else if (autopilot) runAI(s, f.id, { think: autopilot === 'quest' ? runQuestPilot(s) : 1 });
  }
  processEvents(s);
  submitRemnants(s);
  monthlyStory(s);
  const after = s.cities.map((c) => c.owner).join(',');
  // 天下久无易手则诸侯思动：城池一个月未易主便累积一月（内线调兵不算打破僵局）
  s.flags['stagnation'] = before === after ? (s.flags['stagnation'] ?? 0) + 1 : 0;
  void ownerCities;
}

/** 无界面：把所有待决战斗用自动战斗结算 */
export function resolveAllAuto(s: GameState, pending: PendingBattle[]): void {
  for (const pb of pending) autoResolve(s, pb);
}

/** 无界面：自动处理剧情抉择（随机选一项，可用 pick 指定某场景的选择），用于模拟与测试 */
export function autoScenes(s: GameState, pick: Record<string, string> = {}): void {
  let guard = 0;
  while (s.pendingScenes.length && guard++ < 20) {
    const ps = s.pendingScenes.shift()!;
    const rng = rngOf(s);
    const sc = resolveScene(s, ps.id, ps.ctx);
    const choice = sc?.choices.length ? sc.choices.find((c) => c.id === pick[ps.id])?.id ?? rng.pick(sc.choices).id : null;
    saveRng(s, rng);
    finishScene(s, ps.id, choice, ps.ctx);
  }
}
