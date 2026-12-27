/** 任务托管：每月照着当前任务的未达成条件下达普通指令（与玩家可用的指令完全相同，不改动任何数值）。
 *  仅供无界面模拟与测试使用，用来证明任务目标在真实规则下可以达成。 */
import { CityState, GameState, GeneralState, QuestState } from './types';
import { Cond, StatKey, questDef } from '../data/quests';
import { captivesIn, effWu, effZhi, freeGeneralsIn, generalPower, generalsInCity, ownerCities, troopCap } from './world';
import { CmdResult, cityHarvest, cityUpkeep, cmdAssign, cmdCaptive, cmdTrain } from './economy';
import * as E from './economy';
import { payrollFloor } from './ai';
import { armyTroops, cmdTransport, dispatchArmy } from './campaign';
import { evalCond } from './quests';
import { cityDefense } from './ai';
import { truceActive } from './politics';
import { NEIGHBORS } from '../data/map';
import { cityDistance } from './world';

const gold = (s: GameState) => s.factions[s.player]!.treasury;
/** 托管者也像稳妥的玩家一样：花钱不动用军饷安全垫（国库是全国共用的，不守这条就会把全国军饷花光、逃兵） */
const spendable = (s: GameState) => gold(s) - payrollFloor(s, s.player, 0.5);
function guarded<A extends unknown[]>(f: (s: GameState, ...a: A) => CmdResult) {
  return (s: GameState, ...a: A): CmdResult => (spendable(s) > 200 ? f(s, ...a) : { ok: false, msg: '国库吃紧，保留军饷' });
}
const cmdBuild = guarded(E.cmdBuild);
const cmdDevelop = guarded(E.cmdDevelop);
const cmdHire = guarded(E.cmdHire);
const cmdRecruit = guarded(E.cmdRecruit);
const cmdRelief = guarded(E.cmdRelief);
const cmdReward = guarded(E.cmdReward);
const cmdSearch = guarded(E.cmdSearch);
const cmdTruce = guarded(E.cmdTruce);
const idle = (s: GameState, c: CityState) => generalsInCity(s, c.id, s.player).filter((g) => !g.acted);
const wise = (s: GameState, c: CityState) => idle(s, c).sort((a, b) => effZhi(s, b) - effZhi(s, a))[0];

function develop(s: GameState, key: StatKey, cities: CityState[], perCity = 3): void {
  for (const c of cities) for (let i = 0; i < perCity; i++) { const g = wise(s, c); if (!g || !cmdDevelop(s, c.id, g.id, key).ok) break; }
}

/** 先顾家：前线城池兵力不足邻敌时优先征兵编成，再谈任务 */
function secure(s: GameState): void {
  const me = s.player;
  for (const c of ownerCities(s, me)) {
    const foes = NEIGHBORS[c.id]!.map((n) => s.cities[n]!).filter((x) => x.owner !== me && !truceActive(s, me, x.owner));
    if (!foes.length) continue;
    const threat = Math.max(...foes.map((x) => cityDefense(s, x)), s.armies.filter((a) => a.faction !== me && a.path[a.path.length - 1] === c.id).reduce((a, x) => a + armyTroops(s, x), 0) * 1.3);
    for (let i = 0; i < 2 && cityDefense(s, c) < threat * 1.1; i++) { const g = idle(s, c).sort((a, b) => effWu(s, b) - effWu(s, a))[0]; if (!g || gold(s) < 350 || (!sustainable(s, c) && !besieged(s, c.id)) || !E.cmdRecruit(s, c.id, g.id).ok) break; }
    for (const g of generalsInCity(s, c.id, me)) if (c.reserve > 0) cmdAssign(s, c.id, g.id, g.unit, troopCap(s, g), g.formation);
  }
}
/** 年产可支年耗，或存粮充裕 */
const sustainable = (s: GameState, c: CityState) => (cityHarvest(c, 6) + cityHarvest(c, 10)) > cityUpkeep(s, c).food * 11 || c.food > cityUpkeep(s, c).food * 14;
/** 后勤：每城至少一人镇守，缺粮之城由余粮之城接济 */
function logistics(s: GameState): void {
  const me = s.player;
  const mine = ownerCities(s, me);
  const months = (c: CityState) => c.food / Math.max(40, cityUpkeep(s, c).food);
  const coming = (id: number) => s.armies.some((a) => a.faction === me && a.path[a.path.length - 1] === id);
  for (const c of mine) {
    const here = generalsInCity(s, c.id, me);
    const empty = here.length === 0;
    const hungry = months(c) < 4 && c.food < 3000;
    if ((!empty && !hungry) || coming(c.id)) continue;
    const from = mine.filter((x) => x.id !== c.id && !besieged(s, x.id) && generalsInCity(s, x.id, me).length >= 2 && (empty || months(x) > 8)).sort((a, b) => (hungry ? b.food - a.food : generalsInCity(s, b.id, me).length - generalsInCity(s, a.id, me).length))[0];
    if (from) { const g = generalsInCity(s, from.id, me).filter((x) => !x.acted || empty).sort((a, b) => a.troops - b.troops)[0]; if (g) dispatchArmy(s, from.id, [g.id], c.id, { food: Math.max(0, Math.floor((from.food - cityUpkeep(s, from).food * 6) * 0.5)) }); }
    else if (hungry && here.length >= 4 && !besieged(s, c.id)) {
      const to = mine.filter((x) => x.id !== c.id && months(x) > 6).sort((a, b) => b.food - a.food)[0];
      if (to) dispatchArmy(s, c.id, here.sort((a, b) => b.troops - a.troops).slice(0, 2).map((g) => g.id), to.id);
    }
  }
  // 产粮养不起现有兵马时，先务农
  for (const c of mine) if (!sustainable(s, c)) for (let i = 0; i < 4; i++) { const g = wise(s, c); if (!g || !cmdDevelop(s, c.id, g.id, 'farm').ok) break; }
  for (const c of mine) if (c.loyalty < 50 && c.food > 800) { const g = wise(s, c); if (g) cmdRelief(s, c.id, g.id); }
}
const besieged = (s: GameState, id: number) => s.armies.some((a) => a.faction !== s.player && a.kind === 'attack' && a.path[a.path.length - 1] === id);

function attack(s: GameState, target: number, lead = -1): void {
  const me = s.player;
  const t = s.cities[target]!;
  if (t.owner === me || truceActive(s, me, t.owner)) return;
  if (s.armies.some((a) => a.faction === me && a.kind === 'attack' && a.path[a.path.length - 1] === target)) return;
  const mine = ownerCities(s, me);
  const near = mine.filter((c) => NEIGHBORS[c.id]!.includes(target)).sort((a, b) => cityDefense(s, b) - cityDefense(s, a));
  const base = near[0] ?? [...mine].sort((a, b) => cityDistance(a.id, target) - cityDistance(b.id, target))[0];
  if (!base || besieged(s, base.id)) return;
  const here = generalsInCity(s, base.id, me);
  for (const g of here) if (base.reserve > 0) cmdAssign(s, base.id, g.id, g.unit, troopCap(s, g), g.formation);
  const ready = here.filter((g) => g.troops >= 250).sort((a, b) => (b.id === lead ? 1e9 : 0) - (a.id === lead ? 1e9 : 0) || generalPower(s, b) - generalPower(s, a));
  // 留守：足以抵挡其余邻敌一半兵力，与战略 AI 同一标准
  const threat = Math.max(0, ...NEIGHBORS[base.id]!.map((n) => s.cities[n]!).filter((x) => x.id !== target && x.owner !== me && !truceActive(s, me, x.owner)).map((x) => cityDefense(s, x)));
  const go = ready.slice(0, 7);
  const kept = () => cityDefense(s, base) - go.reduce((a, g) => a + generalPower(s, g), 0);
  while (go.length > 1 && (go.length === here.length || kept() < threat * 0.5)) go.pop();
  const force = go.reduce((a, g) => a + generalPower(s, g), 0);
  const need = (cityDefense(s, t) * (1 + t.wall / 900) + 100) * 1.1;
  if (go.length && force >= need) { dispatchArmy(s, base.id, go.map((g) => g.id), target); return; }
  // 兵力不足：征兵，并从后方集结
  for (const g of idle(s, base).slice(0, 2)) cmdRecruit(s, base.id, g.id);
  let moved = 0;
  for (const c of mine) {
    if (c.id === base.id || moved >= 2 || besieged(s, c.id)) continue;
    const gs = generalsInCity(s, c.id, me).filter((g) => g.troops > 200).sort((a, b) => b.troops - a.troops);
    const keep = NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner !== me && !truceActive(s, me, s.cities[n]!.owner)) ? 2 : 1;
    const send = gs.slice(0, Math.max(0, generalsInCity(s, c.id, me).length - keep));
    if (send.length && dispatchArmy(s, c.id, send.map((g) => g.id), base.id).ok) moved++;
  }
}

/** 分兵就食：一城囤将过多、粮草吃紧时，把人分到各城，免得断粮激起民怨 */
function disperse(s: GameState): void {
  const me = s.player; const mine = ownerCities(s, me);
  if (mine.length < 2) return;
  const fair = Math.ceil(mine.reduce((a, c) => a + generalsInCity(s, c.id, me).length, 0) / mine.length) + 1;
  for (const c of mine) {
    const here = generalsInCity(s, c.id, me);
    if (here.length <= fair || besieged(s, c.id)) continue;
    const to = mine.filter((x) => x.id !== c.id && generalsInCity(s, x.id, me).length < fair && !s.armies.some((a) => a.faction === me && a.path[a.path.length - 1] === x.id)).sort((a, b) => generalsInCity(s, a.id, me).length - generalsInCity(s, b.id, me).length);
    let pool = here.filter((g) => c.governor !== g.id).sort((a, b) => b.troops - a.troops);
    for (const x of to) { const n = Math.min(3, pool.length, here.length - fair); if (n <= 0) break; if (dispatchArmy(s, c.id, pool.slice(0, n).map((g) => g.id), x.id).ok) pool = pool.slice(n); }
  }
}

/** 沿途可攻的下一座城：目标不相邻时，先取通往它的路上最近的敌城 */
function step(s: GameState, target: number): number {
  const me = s.player;
  if (NEIGHBORS[target]!.some((n) => s.cities[n]!.owner === me)) return target;
  const adj = adjacent(s);
  return adj.sort((a, b) => cityDistance(a.id, target) - cityDistance(b.id, target) || cityDefense(s, a) - cityDefense(s, b))[0]?.id ?? target;
}
const adjacent = (s: GameState, ok: (c: CityState) => boolean = () => true) => s.cities.filter((c) => c.owner !== s.player && !truceActive(s, s.player, c.owner) && NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner === s.player) && ok(c));
const weakest = (s: GameState, ok?: (c: CityState) => boolean) => adjacent(s, ok).sort((a, b) => cityDefense(s, a) - cityDefense(s, b))[0];

function seekTruce(s: GameState, f: number): void {
  if (truceActive(s, s.player, f) || !s.factions[f]!.alive) return;
  const mine = ownerCities(s, s.player);
  for (let i = 0; i < 2 && mine.length && spendable(s) >= 900; i++) {
    cmdTruce(s, s.player, f, mine[0]!.id);
    if (truceActive(s, s.player, f)) return;
  }
}

/** 遣一人（可附带物资）往某城 */
function send(s: GameState, to: number, gen: GeneralState | undefined, food = 0): void {
  const me = s.player;
  if (gen) { if (gen.armyId < 0 && gen.loc >= 0 && gen.loc !== to && s.cities[gen.loc]!.owner === me) dispatchArmy(s, gen.loc, [gen.id], to, { food: Math.min(food, Math.max(0, s.cities[gen.loc]!.food - 600)) }); return; }
  const from = ownerCities(s, me).filter((c) => c.id !== to && generalsInCity(s, c.id, me).length > 0).sort((a, b) => b.food - a.food)[0];
  if (!from) return;
  const g = generalsInCity(s, from.id, me).sort((a, b) => a.troops - b.troops)[0]!;
  dispatchArmy(s, from.id, [g.id], to, { food: Math.min(food, Math.max(0, from.food - g.troops * 0.2 - 100)) });
}

/** 用“运输”把粮草送往某城（不派武将）：从存粮最多、且有己方道路相通的城池发运 */
function ship(s: GameState, to: number, food: number): void {
  const from = ownerCities(s, s.player).filter((c) => c.id !== to).sort((a, b) => b.food - a.food);
  for (const c of from) {
    const give = Math.min(food, Math.max(0, c.food - cityUpkeep(s, c).food * 4));
    if (give >= Math.min(food, 600) && cmdTransport(s, c.id, to, { food: give }).ok) return;
  }
}

function pursue(s: GameState, q: QuestState, c: Cond): void {
  const me = s.player;
  const mine = ownerCities(s, me);
  const city = q.params.city ?? -1;
  const at = (x: number) => (x === -1 ? city : x);
  switch (c.t) {
    case 'food': develop(s, 'farm', mine, 2); break;
    case 'gold': develop(s, 'commerce', mine, 2); break;
    case 'sum': develop(s, c.key, mine); break;
    case 'citiesStat': develop(s, c.key, mine.filter((x) => x[c.key] < c.v).sort((a, b) => b[c.key] - a[c.key]).slice(0, c.n + 1), 4); break;
    case 'stat': { const id = at(c.city); if (id >= 0 && c.key !== 'loyalty') develop(s, c.key, mine.filter((x) => x.id === id), 4); break; }
    case 'allLoyalty': disperse(s); for (const x of mine) if (x.loyalty < c.v + 3) { let any = false; for (let i = 0; i < 6 && x.loyalty < c.v + 3 && x.food > cityUpkeep(s, x).food * 2; i++) { const g = wise(s, x); if (!g || !cmdRelief(s, x.id, g.id).ok) break; any = true; } if (any) continue; if (!generalsInCity(s, x.id, me).length) send(s, x.id, undefined, 1500); } break;
    case 'troops': for (const x of mine) for (const g of idle(s, x).sort((a, b) => effWu(s, b) - effWu(s, a)).slice(0, 2)) cmdRecruit(s, x.id, g.id); break;
    case 'troopsAt': { const id = at(c.city); for (const x of mine.filter((y) => y.id === id)) for (const g of idle(s, x)) cmdRecruit(s, x.id, g.id); break; }
    case 'fac': { const cand = mine.filter((x) => x.fac[c.kind] < c.lv && !x.building).sort((a, b) => b.fac[c.kind] - a.fac[c.kind]); if (mine.filter((x) => x.building?.kind === c.kind).length < c.n) for (const x of cand) if (cmdBuild(s, x.id, c.kind).ok) break; break; }
    case 'gensGain': case 'captives': case 'recruited':
      for (const x of mine) {
        if (c.t !== 'captives') for (const p of captivesIn(s, x.id).filter((g) => g.captor === me)) cmdCaptive(s, x.id, p.id, 'recruit');
        for (const f of freeGeneralsIn(s, x.id)) { const g = wise(s, x); if (g) cmdHire(s, x.id, g.id, f.id); }
        if (s.generals.some((g) => g.status === 'hidden' && g.loc === x.id)) { const g = wise(s, x); if (g) cmdSearch(s, x.id, g.id); }
      }
      if (c.t === 'captives') { const w = weakest(s); if (w) attack(s, w.id); }
      break;
    case 'level': { const g = s.generals[c.gen]!; if (g.loc >= 0 && !g.acted && g.faction === me) cmdTrain(s, g.loc, g.id); break; }
    case 'kills': { const g = s.generals[c.gen]!; if (g.faction !== me || g.loc < 0) break; const foes = NEIGHBORS[g.loc]!.map((n) => s.cities[n]!).filter((x) => x.owner !== me && !truceActive(s, me, x.owner)); if (foes.length) attack(s, foes.sort((a, b) => cityDefense(s, a) - cityDefense(s, b))[0]!.id, g.id); else { const w = weakest(s); const b = w && NEIGHBORS[w.id]!.find((n) => s.cities[n]!.owner === me); if (b !== undefined) send(s, b, g); } break; }
    case 'killsAll': case 'cities': case 'citiesGain': { const w = weakest(s); if (w) attack(s, w.id); break; }
    case 'ownSet': { const w = weakest(s, (x) => c.cities.includes(x.id)) ?? weakest(s); if (w) attack(s, w.id); break; }
    case 'own': { const id = at(c.city); if (id >= 0 && s.cities[id]!.owner !== me) attack(s, step(s, id)); break; }
    case 'captured': { const f = c.from; if (f >= 0) { const w = weakest(s, (x) => x.owner === f); if (w) attack(s, w.id); else { const t = ownerCities(s, f).sort((a, b) => Math.min(...mine.map((m) => cityDistance(m.id, a.id))) - Math.min(...mine.map((m) => cityDistance(m.id, b.id))))[0]; if (t) attack(s, step(s, t.id)); } } else { const w = weakest(s); if (w) attack(s, w.id); } break; }
    case 'truceWith': seekTruce(s, c.faction === -2 ? s.cities[city]?.owner ?? me : c.faction); break;
    case 'truces': { let need = c.n - s.factions.filter((f) => f.alive && f.id !== me && truceActive(s, me, f.id)).length; for (const f of s.factions.filter((x) => x.alive && x.id !== me && !truceActive(s, me, x.id))) { if (need <= 0) break; seekTruce(s, f.id); if (truceActive(s, me, f.id)) need--; } break; }
    case 'genAt': { const id = at(c.city); const g = s.generals[c.gen]!; if (g.faction === me) send(s, id, g, 1500); break; }
    case 'delivered': { const id = at(c.city); if (!s.armies.some((a) => a.faction === me && (a.kind === 'move' || a.kind === 'transport') && a.path[a.path.length - 1] === id && a.cargo.food > 0)) ship(s, id, c.food ?? 0); break; }
    case 'govStat': develop(s, c.key, mine.filter((x) => x.governor === c.gen), 4); break;
    case 'together': { const a = s.generals[c.a]!; const b = s.generals[c.b]!; if (a.loc >= 0 && b.loc >= 0) send(s, a.loc, b); break; }
    default: break; // othersWar / fallen / noThreat 等：等待局势
  }
}

/** 返回托管者当月的积极程度：攒钱、攒粮期间让常规 AI 少花钱 */
export function runQuestPilot(s: GameState): number {
  let think = 1;
  logistics(s);
  secure(s);
  const act = s.quests.filter((q) => q.status === 'active' && questDef(q.def)).sort((a, b) => (questDef(a.def)!.layer === 'main' ? 0 : 1) - (questDef(b.def)!.layer === 'main' ? 0 : 1));
  for (const q of act) {
    const d = questDef(q.def)!;
    const main = d.layer === 'main';
    const unmet = d.objectives.filter((c) => !evalCond(s, q, c).ok);
    for (const c of unmet) { pursue(s, q, c); if (main && (c.t === 'gold' || c.t === 'fac' || c.t === 'allLoyalty')) think = 0.25; else if (main && (c.t === 'truces' || c.t === 'truceWith' || c.t === 'food')) think = Math.min(think, 0.6); }
    // 主目标久攻不下时，兼顾替代途径
    if (main && d.alt && unmet.length && s.absDay - q.startAbs > d.days * 0.4) for (const c of d.alt) if (c.t !== 'gold') pursue(s, q, c);
  }
  // 守成类终章：条件齐备后也不轻举妄动
  if (act.some((q) => { const d = questDef(q.def)!; return d.layer === 'main' && d.objectives.some((c) => c.t === 'allLoyalty') && !d.objectives.some((c) => c.t === 'cities' && c.plus); })) think = Math.min(think, 0.35);
  // 留住主线人物
  for (const c of ownerCities(s, s.player)) for (const g of generalsInCity(s, c.id, s.player)) if (g.loyalty < 65 && spendable(s) > 700) cmdReward(s, c.id, g.id, { gold: 300 });
  return think;
}
