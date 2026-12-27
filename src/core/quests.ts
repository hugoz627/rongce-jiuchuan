/** 任务引擎：主线、个人任务、军情任务。条件通过真实玩法状态判定，不存在“点一下领奖”。 */
import { CityState, GameState, QuestState } from './types';
import { absMonth, troopCap, addLog, captivesIn, cityDef, cityDistance, generalsInCity, ownerCities, rngOf, saveRng, effWu } from './world';
import { Cond, Eff, ENDINGS, Guard, QUESTS, QuestDef, R, SCENES, STORY_OF, SceneChoice, SceneDef, StatKey, TargetSel, questDef } from '../data/quests';
import { RUMORS } from '../data/story/rumors';
import { FACTIONS } from '../data/factions';
import { NEIGHBORS } from '../data/map';
import { armyTroops, dispatchArmy } from './campaign';
import { cityDefense } from './ai';
import { gainExp } from './generals';
import { handleOwnerChange } from './politics';
import { loreOf } from '../data/lore';
import { ITEMS } from '../data/items';
import { infRes } from './sandbox';
import { onJoined } from './cheats';

// ---------------- 前提判断 ----------------
export function truceOn(s: GameState, a: number, b: number): boolean { return (s.factions[a]?.truce[b] ?? 0) > absMonth(s); }

export function checkGuard(s: GameState, g: Guard): boolean {
  const me = s.player;
  switch (g.g) {
    case 'alive': return !!s.factions[g.f]?.alive;
    case 'mine': { const x = s.generals[g.gen]!; return x.status === 'active' && x.faction === me; }
    case 'dead': return s.generals[g.gen]!.status === 'dead';
    case 'own': return s.cities[g.city]!.owner === me;
    case 'holds': return s.cities[g.city]!.owner === g.f;
    case 'scenario': return s.scenarioId === g.id;
    case 'flag': return g.v === undefined ? !!s.story[g.name] : s.story[g.name] === g.v;
    case 'truce': return truceOn(s, me, g.f);
    case 'not': return !checkGuard(s, g.x);
  }
}
const allGuards = (s: GameState, gs: Guard[] | undefined) => (gs ?? []).every((g) => checkGuard(s, g));

// ---------------- 条件判定 ----------------
export interface CondView { text: string; ok: boolean; cur: number; need: number }

const STAT_NAME = { farm: '农业', commerce: '商业', wall: '城防', loyalty: '民忠' } as const;
const FAC_NAME = { barracks: '兵营', stable: '马厩', forge: '工坊', academy: '书院' } as const;

function cityOf(q: QuestState, c: number): number { return c < 0 ? (q.params.city ?? -1) : c; }
function factionOf(s: GameState, q: QuestState, f: number): number { return f === -2 ? (q.params.foe ?? s.cities[q.params.city ?? 0]!.owner) : f; }
export function playerCities(s: GameState) { return ownerCities(s, s.player); }

const myGens = (s: GameState) => s.generals.filter((g) => g.status === 'active' && g.faction === s.player);
export function totalTroops(s: GameState): number { return myGens(s).reduce((a, g) => a + g.troops, 0) + playerCities(s).reduce((a, c) => a + c.reserve, 0); }
const sumStat = (s: GameState, k: StatKey | 'food' | 'gold' | 'pop') => (k === 'gold' ? s.factions[s.player]!.treasury : playerCities(s).reduce((a, c) => a + c[k], 0));
const n0 = (v: number) => Math.round(v).toLocaleString('zh-CN');

export function evalCond(s: GameState, q: QuestState, c: Cond): CondView {
  const me = s.player;
  const mk = (ok: boolean, cur: number, need: number, text: string): CondView => ({ ok, cur, need, text });
  /** 总量型目标：gain 时以任务开始时的数值为基线 */
  const total = (name: string, cur: number, v: number, base: number | undefined, gain?: boolean) => {
    if (!gain) return mk(cur >= v, cur, v, `${name} ${n0(cur)}/${n0(v)}`);
    const d = cur - (base ?? 0);
    return mk(d >= v, Math.max(0, d), v, `${name}较受命时增加 ${n0(Math.max(0, d))}/${n0(v)}`);
  };
  switch (c.t) {
    case 'own': { const id = cityOf(q, c.city); const ok = id >= 0 && s.cities[id]!.owner === me; return mk(ok, ok ? 1 : 0, 1, `占有${id >= 0 ? cityDef(id).name : '目标城池'}`); }
    case 'cities': { const need = Math.min(s.cities.length, Math.max(c.n, c.plus ? (q.base.cities ?? 0) + c.plus : 0)); const n = playerCities(s).length; return mk(n >= need, n, need, `占有城池 ${n}/${need}`); }
    case 'citiesGain': { const need = (q.base.cities ?? 0) + c.n; const n = playerCities(s).length; return mk(n >= need, n, need, `城池增至 ${need} 座（现有 ${n}）`); }
    case 'ownSet': { const n = c.cities.filter((x) => s.cities[x]!.owner === me).length; return mk(n >= c.n, n, c.n, `占有${c.name} ${n}/${c.n}`); }
    case 'food': if (infRes(s, me)) return mk(true, c.v, c.v, '全国粮储 ∞'); return total('全国粮储', sumStat(s, 'food'), c.v, q.base.food, c.gain);
    case 'gold': if (infRes(s, me)) return mk(true, c.v, c.v, '全国金钱 ∞'); return total('全国金钱', sumStat(s, 'gold'), c.v, q.base.gold, c.gain);
    case 'pop': return total('全国人口', sumStat(s, 'pop'), c.v, q.base.pop, c.gain);
    case 'troops': if (infRes(s, me)) return mk(true, c.v, c.v, '全军兵力 ∞'); return total('全军兵力', totalTroops(s), c.v, q.base.troops, c.gain);
    case 'sum': return total(`全国${STAT_NAME[c.key]}总和`, sumStat(s, c.key), c.v, q.base['sum_' + c.key], c.gain);
    case 'stat': { const id = cityOf(q, c.city); const v = id >= 0 ? s.cities[id]![c.key] : 0; return mk(v >= c.v && s.cities[id]?.owner === me, Math.round(v), c.v, `${id >= 0 ? cityDef(id).name : '目标城池'}${STAT_NAME[c.key]} ${Math.round(v)}/${c.v}`); }
    case 'citiesStat': { const n = playerCities(s).filter((x) => x[c.key] >= c.v).length; return mk(n >= c.n, n, c.n, `${STAT_NAME[c.key]}≥${c.v} 的城池 ${n}/${c.n}`); }
    case 'allLoyalty': { const cs = playerCities(s); const v = cs.length ? Math.min(...cs.map((x) => x.loyalty)) : 0; return mk(cs.length > 0 && v >= c.v, Math.round(v), c.v, `各城最低民忠 ${Math.round(v)}/${c.v}`); }
    case 'troopsAt': { const id = cityOf(q, c.city); const v = id >= 0 && s.cities[id]!.owner === me ? generalsInCity(s, id, me).reduce((a, g) => a + g.troops, 0) + s.cities[id]!.reserve : 0; return mk(v >= c.v, v, c.v, `${id >= 0 ? cityDef(id).name : '目标城池'}驻军 ${v}/${c.v}`); }
    case 'recruited': { const g = s.generals[c.gen]!; const ok = g.status === 'active' && g.faction === me; return mk(ok, ok ? 1 : 0, 1, `${g.name}在我帐下`); }
    case 'gensGain': { const n = Math.max(0, myGens(s).length - (q.base.gens ?? 0)); return mk(n >= c.n, n, c.n, `新增武将 ${n}/${c.n}`); }
    case 'level': { const g = s.generals[c.gen]!; return mk(g.lv >= c.v, g.lv, c.v, `${g.name}等级 ${g.lv}/${c.v}`); }
    case 'kills': { const g = s.generals[c.gen]!; const v = g.kills - (q.base['kills' + c.gen] ?? 0); return mk(v >= c.n, v, c.n, `${g.name}累计击破 ${v}/${c.n}`); }
    case 'killsAll': { const v = s.generals.reduce((a, g) => a + (g.faction === me ? Math.max(0, g.kills - (q.base['kills' + g.id] ?? g.kills)) : 0), 0); return mk(v >= c.n, v, c.n, `全军累计击破 ${n0(v)}/${n0(c.n)}`); }
    case 'captured': { const f = c.from === -2 ? factionOf(s, q, -2) : c.from; const v = s.captureLog.filter((x) => x.abs >= q.startAbs && x.by === me && (f < 0 || x.from === f)).length; return mk(v >= c.n, v, c.n, `从${f >= 0 ? FACTIONS[f]!.name : '敌方'}夺城 ${v}/${c.n}`); }
    case 'fallen': { const f = c.f === -2 ? factionOf(s, q, -2) : c.f; const gone = !s.factions[f]!.alive; const v = gone ? c.n : s.captureLog.filter((x) => x.abs >= q.startAbs && x.from === f).length; return mk(v >= c.n, v, c.n, gone ? `${FACTIONS[f]!.name}已亡` : `${FACTIONS[f]!.name}失城 ${v}/${c.n}（不论谁取）`); }
    case 'othersWar': { const v = s.captureLog.filter((x) => x.abs >= q.startAbs && x.by !== me && x.from !== me).length; return mk(v >= c.n, v, c.n, `他国之间易手城池 ${v}/${c.n}`); }
    case 'captives': { const v = playerCities(s).reduce((a, x) => a + captivesIn(s, x.id).filter((g) => g.captor === me).length, 0); return mk(v >= c.n, v, c.n, `在押俘虏 ${v}/${c.n}`); }
    case 'truceWith': { const f = factionOf(s, q, c.faction); if (f === me || !s.factions[f]!.alive) return mk(true, 1, 1, f === me ? '该城已归我' : `${FACTIONS[f]!.name}已不复存在`); const ok = truceOn(s, me, f); return mk(ok, ok ? 1 : 0, 1, `与${FACTIONS[f]!.name}缔结停战`); }
    case 'truces': { const others = s.factions.filter((f) => f.alive && f.id !== me); const need = Math.min(c.n, others.length); const n = others.filter((f) => truceOn(s, me, f.id)).length; return mk(n >= need, n, need, `同时与 ${need} 家停战（现有 ${n}）`); }
    case 'govStat': { const g = s.generals[c.gen]!; let best = -1; for (const x of s.cities) if (x.governor === c.gen && x.owner === me) best = Math.max(best, x[c.key]); return mk(best >= c.v, Math.max(0, Math.round(best)), c.v, `${g.name}任太守之城${STAT_NAME[c.key]} ${Math.max(0, Math.round(best))}/${c.v}`); }
    case 'genAt': { const g = s.generals[c.gen]!; const id = cityOf(q, c.city); const ok = g.status === 'active' && g.faction === me && g.loc === id && s.cities[id]?.owner === me; return mk(ok, ok ? 1 : 0, 1, `${g.name}抵达${id >= 0 ? cityDef(id).name : '目标城池'}`); }
    case 'together': { const x = s.generals[c.a]!; const y = s.generals[c.b]!; const mine = [x, y].every((g) => g.status === 'active' && g.faction === me); const ok = mine && ((x.armyId >= 0 && x.armyId === y.armyId) || (x.loc >= 0 && x.loc === y.loc)); return mk(ok, ok ? 1 : 0, 1, `${x.name}与${y.name}同城或同军`); }
    case 'fac': { const n = playerCities(s).filter((x) => x.fac[c.kind] >= c.lv).length; return mk(n >= c.n, n, c.n, `${FAC_NAME[c.kind]}达 ${c.lv} 级的城池 ${n}/${c.n}`); }
    case 'delivered': { const id = cityOf(q, c.city); const recs = s.deliveries.filter((d) => d.abs >= q.startAbs && d.faction === me && d.city === id); const f = recs.reduce((a, d) => a + d.food, 0); const needF = c.food ?? 0; return mk(f >= needF, f, needF, `向${id >= 0 ? cityDef(id).name : '目标城池'}运入粮 ${f}/${needF}（城池界面“运输”，无需派武将）`); }
    case 'noThreat': { const id = cityOf(q, c.city); const threat = s.armies.some((a) => a.faction !== me && a.path[a.path.length - 1] === id && a.kind === 'attack'); const ok = !threat && s.absDay - q.startAbs >= c.afterDays; return mk(ok, ok ? 1 : 0, 1, `${id >= 0 ? cityDef(id).name : '目标城池'}不再受敌军威胁`); }
    case 'armyGone': { const gone = !s.armies.some((a) => a.id === q.params.army); const delivered = s.deliveries.some((d) => d.army === q.params.army); return mk(gone && !delivered, gone && !delivered ? 1 : 0, 1, '在运粮队抵达前将其击溃'); }
  }
}

export function questViews(s: GameState, q: QuestState): CondView[] {
  const d = questDef(q.def);
  if (d) {
    const v = d.objectives.map((c) => evalCond(s, q, c));
    if (d.alt?.length) v.push(...d.alt.map((c) => ({ ...evalCond(s, q, c), text: '或：' + evalCond(s, q, c).text })));
    return v;
  }
  const dd = dispatchView(s, q);
  return dd;
}

// ---------------- 效果 ----------------
type Ctx = Record<string, number>;
function homeCity(s: GameState) {
  const r = s.generals[s.factions[s.player]!.ruler]!;
  if (r.status === 'active' && r.loc >= 0 && s.cities[r.loc]!.owner === s.player) return s.cities[r.loc]!;
  return playerCities(s)[0];
}

export function applyEffects(s: GameState, effs: Eff[], ctx: Ctx = {}): void {
  const me = s.player;
  const mine = (id: number) => { const g = s.generals[id]!; return g.status === 'active' && g.faction === me ? g : null; };
  const target = () => (ctx.city !== undefined ? s.cities[ctx.city] : undefined);
  const fac = (f: number) => (f === -2 ? ctx.foe ?? target()?.owner ?? -1 : f);
  for (const e of effs) {
    switch (e.k) {
      case 'gold': {
        // 金钱进出国库；支出至多扣到 0
        const fs = s.factions[me]!;
        if (e.v >= 0) fs.treasury += e.v;
        else if (!infRes(s, me)) fs.treasury = Math.max(0, fs.treasury + e.v);
        break;
      }
      case 'food': case 'reserve': case 'pop': {
        // 支出若超过首府所存，依次从其他城池凑足；收入归首府
        const home = homeCity(s);
        if (!home) break;
        if (e.v >= 0) { home[e.k] += e.v; break; }
        if (e.k !== 'pop' && infRes(s, me)) break; // 体验模式：支出不扣
        let left = -e.v;
        for (const c of [home, ...playerCities(s).filter((x) => x.id !== home.id)]) { const t = Math.min(left, c[e.k]); c[e.k] -= t; left -= t; if (left <= 0) break; }
        break;
      }
      case 'exp': { const g = mine(e.gen); if (g) gainExp(s, g, e.v); break; }
      case 'loyalty': { const g = mine(e.gen); if (g) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v)); break; }
      case 'allLoyalty': for (const g of myGens(s)) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v)); break;
      case 'cityLoyalty': for (const c of playerCities(s)) c.loyalty = Math.max(5, Math.min(100, c.loyalty + e.v)); break;
      case 'homeStat': { const c = homeCity(s); if (c) c[e.key] = Math.max(0, Math.min(1000, c[e.key] + e.v)); break; }
      case 'item': {
        const loc = s.itemLoc[e.id]!;
        if (loc.t === 'x' || loc.t === 'c') { s.factions[me]!.stash.push(e.id); s.itemLoc[e.id] = { t: 's', id: me }; addLog(s, `获得宝物「${itemName(e.id)}」。`, 'good', me); }
        else if ((loc.t === 's' && loc.id === me) || (loc.t === 'g' && mine(loc.id))) { /* 已在我方手中 */ }
        else { s.factions[me]!.treasury += 1500; addLog(s, `「${itemName(e.id)}」已为他人所有，改以 1500 金酬谢。`, 'info', me); }
        break;
      }
      case 'flag': s.story[e.name] = e.v ?? 1; break;
      case 'start': startQuest(s, e.quest, {}); break;
      case 'scene': s.pendingScenes.push({ id: e.id, ctx: { ...ctx } }); break;
      case 'leaveIf': {
        const g = mine(e.gen);
        if (!g) break;
        const isRuler = s.factions[me]!.ruler === g.id;
        if (g.loyalty < e.below && !isRuler) {
          const at = g.loc >= 0 ? g.loc : homeCity(s)?.id ?? 0;
          for (const a of s.armies) a.generals = a.generals.filter((x) => x !== g.id);
          s.armies = s.armies.filter((a) => a.kind === 'transport' || a.generals.length > 0);
          g.faction = -1; g.status = 'free'; g.troops = 0; g.armyId = -1; g.loc = at;
          for (const c of s.cities) if (c.governor === g.id) c.governor = -1;
          addLog(s, `${g.name}心意已决，辞别而去。`, 'bad', me, at);
        } else { g.loyalty = Math.max(0, g.loyalty + e.else); addLog(s, `${g.name}虽不赞同，仍选择留下（忠诚下降）。`, 'info', me); }
        break;
      }
      case 'join': {
        const g = s.generals[e.gen]!;
        const c = homeCity(s);
        if (!c || (g.status !== 'free' && g.status !== 'hidden')) break;
        g.status = 'active'; g.faction = me; g.loc = c.id; g.armyId = -1; g.captor = -1; g.loyalty = Math.max(75, g.loyalty);
        onJoined(s, g);
        addLog(s, `${g.name}前来投效。`, 'good', me, c.id);
        break;
      }
      case 'rally': {
        // 离首府最近的在野武将带旧部来投；按距离、编号排序，不掷骰
        const c = homeCity(s);
        if (!c) break;
        const near = s.generals.filter((g) => g.id >= 10 && (g.status === 'free' || g.status === 'hidden')).sort((a, b) => cityDistance(a.loc, c.id) - cityDistance(b.loc, c.id) || a.id - b.id).slice(0, e.n);
        for (const g of near) { g.status = 'active'; g.faction = me; g.loc = c.id; g.armyId = -1; g.captor = -1; g.loyalty = Math.max(80, g.loyalty); g.troops = Math.min(e.troops, troopCap(s, g)); onJoined(s, g); }
        if (near.length) addLog(s, `${near.map((g) => g.name).join('、')}带旧部来投。`, 'good', me, c.id);
        break;
      }
      case 'handOver': {
        const g = s.generals[e.gen]!;
        const to = e.to === -1 ? me : e.to;
        const c = to === me ? homeCity(s) : ownerCities(s, to)[0];
        if (!c || !s.factions[to]!.alive || g.status === 'dead' || g.status === 'unborn' || (g.status === 'active' && g.faction === to) || s.factions.some((f) => f.alive && f.ruler === g.id)) break;
        for (const a of s.armies) a.generals = a.generals.filter((x) => x !== g.id);
        s.armies = s.armies.filter((a) => a.kind === 'transport' || a.generals.length > 0);
        for (const x of s.cities) if (x.governor === g.id) x.governor = -1;
        g.status = 'active'; g.faction = to; g.loc = c.id; g.armyId = -1; g.captor = -1; g.troops = 0; g.loyalty = Math.max(80, g.loyalty);
        if (to === me) onJoined(s, g);
        addLog(s, `${g.name}被送往${FACTIONS[to]!.name}。`, 'event', me, c.id);
        break;
      }
      case 'truce': {
        const f = fac(e.faction);
        if (f < 0 || f === me || !s.factions[f]?.alive) break;
        const until = Math.max(absMonth(s) + e.months, s.factions[me]!.truce[f] ?? 0);
        s.factions[me]!.truce[f] = until; s.factions[f]!.truce[me] = until;
        addLog(s, `与${FACTIONS[f]!.name}缔结停战（${e.months} 个月）。`, 'event', me);
        break;
      }
      case 'breakTruce': { const f = fac(e.faction); if (f >= 0 && f !== me && s.factions[f]) { s.factions[me]!.truce[f] = 0; s.factions[f]!.truce[me] = 0; } break; }
      case 'warparty': warparty(s, e.from, ctx); break;
      case 'incite': incite(s, e.a, e.b, ctx); break;
      case 'discord': { const f = fac(e.f); for (const g of s.generals) if (g.status === 'active' && g.faction === f && s.factions[f]!.ruler !== g.id) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v)); break; }
      case 'sap': { const c = target(); if (c && c.owner !== me) { c.food = Math.floor(c.food * (1 - e.food)); c.reserve = Math.floor(c.reserve * (1 - e.reserve)); addLog(s, `${cityDef(c.id).name}夜中起火，粮草与军心俱乱。`, 'war', me, c.id); } break; }
      case 'buyCity': {
        const c = target();
        if (!c || c.owner === me) break;
        if (!infRes(s, me) && sumStat(s, 'gold') < e.price) { addLog(s, '金钱不足，赎城之议作罢。', 'bad', me); break; }
        applyEffects(s, [{ k: 'gold', v: -e.price }], ctx);
        const old = c.owner;
        if (!infRes(s, me)) s.factions[old]!.treasury += e.price; // 赎城的价款进卖方的国库
        handleOwnerChange(s, c.id, me);
        addLog(s, `以 ${e.price} 金赎得${cityDef(c.id).name}，${FACTIONS[old]!.name}守军撤出。`, 'event', me, c.id);
        break;
      }
      case 'ending': { const d = ENDINGS[e.id]; s.story.ending = d?.code ?? 0; s.story['end_' + e.id] = 1; addLog(s, `【结局】${STORY_OF[me]?.name ? `《${STORY_OF[me]!.name}》` : ''}${d?.name ?? e.id}。`, 'event', me); break; }
    }
  }
}
const itemName = (id: number) => ITEMS[id]?.name ?? `宝物#${id}`;

/** 令某势力真实地派兵攻向指定势力最近的城池。返回部队与目标。 */
function storyArmy(s: GameState, from: number, to: number): { army: number; city: number } | null {
  let best: { a: number; b: number; d: number } | null = null;
  const theirs = ownerCities(s, to);
  for (const a of ownerCities(s, from)) {
    if (generalsInCity(s, a.id, from).length === 0) continue;
    for (const b of theirs) { const d = cityDistance(a.id, b.id); if (!best || d < best.d) best = { a: a.id, b: b.id, d }; }
  }
  if (!best) return null;
  const gens = generalsInCity(s, best.a, from).sort((x, y) => effWu(s, y) - effWu(s, x)).slice(0, 4);
  s.cities[best.a]!.food += 6000;
  for (const g of gens) g.troops = Math.max(g.troops, 900);
  s.factions[from]!.truce[to] = 0; s.factions[to]!.truce[from] = 0;
  const r = dispatchArmy(s, best.a, gens.map((g) => g.id), best.b);
  if (!r.ok || !r.army) return null;
  addLog(s, `${FACTIONS[from]!.name}的兵马自${cityDef(best.a).name}出发，直指${cityDef(best.b).name}！`, 'war', from, best.b);
  return { army: r.army.id, city: best.b };
}

function nearestFoe(s: GameState): number {
  const home = homeCity(s);
  if (!home) return -1;
  const c = s.cities.filter((x) => x.owner !== s.player && generalsInCity(s, x.id, x.owner).length > 0).sort((a, b) => cityDistance(a.id, home.id) - cityDistance(b.id, home.id))[0];
  return c ? c.owner : -1;
}

/** 故事兵：让指定势力（-2 或已亡时取最近的邻国）来犯，结果取决于真实战斗 */
function warparty(s: GameState, from: number, ctx: Ctx): void {
  const mine = playerCities(s);
  let f = from;
  if (f < 0 || f === s.player || !s.factions[f]?.alive) f = nearestFoe(s);
  ctx.city = homeCity(s)?.id ?? mine[0]?.id ?? 0;
  if (f < 0 || !mine.length) return;
  ctx.foe = f;
  const r = storyArmy(s, f, s.player);
  if (r) { ctx.city = r.city; ctx.army = r.army; }
}

/** 离间：a 出兵攻 b。a/b 不可用时，另择一对相邻的他国。 */
function incite(s: GameState, a: number, b: number, ctx: Ctx): void {
  const me = s.player;
  const ok = (f: number) => f >= 0 && f !== me && !!s.factions[f]?.alive;
  const pairs: Array<[number, number]> = [];
  if (ok(a) && ok(b) && a !== b) pairs.push([a, b]);
  const score = new Map<string, number>();
  for (const c of s.cities) for (const n of NEIGHBORS[c.id]!) { const o = s.cities[n]!.owner; if (c.owner !== o && ok(c.owner) && ok(o)) { const pref = (c.owner === a || o === b ? 2 : 0) + (c.owner === b || o === a ? 1 : 0); score.set(c.owner + ',' + o, pref); } }
  for (const [k] of [...score.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))) { const [x, y] = k.split(',').map(Number); pairs.push([x!, y!]); }
  for (const [x, y] of pairs) {
    const r = storyArmy(s, x, y);
    if (r) { ctx.fa = x; ctx.fb = y; ctx.inciteCity = r.city; return; }
  }
}

// ---------------- 启动与结算 ----------------
export function pickTarget(s: GameState, t: TargetSel): number {
  const me = s.player;
  const home = homeCity(s)?.id ?? 0;
  const near = (a: CityState, b: CityState) => cityDistance(a.id, home) - cityDistance(b.id, home);
  const mine = playerCities(s);
  const foes = s.cities.filter((c) => c.owner !== me);
  switch (t.mode) {
    case 'enemy': {
      const pref = (t.prefer ?? []).find((c) => s.cities[c]!.owner !== me && (t.f === undefined || s.cities[c]!.owner === t.f || !s.factions[t.f]!.alive));
      if (pref !== undefined) return pref;
      if (t.f !== undefined) { const c = foes.filter((x) => x.owner === t.f).sort(near)[0]; if (c) return c.id; }
      return [...foes].sort(near)[0]?.id ?? home;
    }
    case 'weakEnemy': {
      const adj = foes.filter((c) => NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner === me));
      return (adj.length ? adj : foes).sort((a, b) => cityDefense(s, a) - cityDefense(s, b))[0]?.id ?? home;
    }
    case 'own': return (t.prefer ?? []).find((c) => s.cities[c]!.owner === me) ?? home;
    case 'ownFar': return [...mine].filter((c) => c.id !== home).sort((a, b) => near(b, a))[0]?.id ?? home;
  }
}

const facName = (f: number | undefined) => (f !== undefined && f >= 0 ? FACTIONS[f]!.name : '敌国');
export function fillText(t: string, p: Ctx): string {
  return t.replace(/\{city\}/g, p.city !== undefined ? cityDef(p.city).name : '边城').replace(/\{foe\}/g, facName(p.foe)).replace(/\{fa\}/g, facName(p.fa)).replace(/\{fb\}/g, facName(p.fb));
}

export function startQuest(s: GameState, defId: string, ctx: Ctx = {}, depth = 0): QuestState | null {
  const d = questDef(defId);
  if (!d) return null;
  const rd = depth < 4 ? d.redirect?.find((r) => allGuards(s, r.when)) : undefined;
  if (rd) return startQuest(s, rd.quest, ctx, depth + 1);
  if (s.quests.some((q) => q.def === defId && q.status === 'active')) return null;
  const params: Ctx = { ...ctx };
  if (d.target) params.city = pickTarget(s, d.target);
  if (params.city === undefined && d.city !== undefined) params.city = d.city;
  if (params.foe === undefined && params.city !== undefined && s.cities[params.city]!.owner !== s.player) params.foe = s.cities[params.city]!.owner;
  // 受命时的效果（来犯之敌、离间等）先行结算，任务参数取其结果
  if (d.onStart) applyEffects(s, d.onStart.filter((e) => e.k !== 'scene'), params);
  const base: Record<string, number> = {
    cities: playerCities(s).length, cap: s.captureLog.length, food: sumStat(s, 'food'), gold: sumStat(s, 'gold'), pop: sumStat(s, 'pop'), troops: totalTroops(s), gens: myGens(s).length,
    sum_farm: sumStat(s, 'farm'), sum_commerce: sumStat(s, 'commerce'), sum_wall: sumStat(s, 'wall'),
  };
  for (const g of s.generals) base['kills' + g.id] = g.kills;
  const q: QuestState = {
    id: defId + '#' + s.quests.length, def: defId, layer: d.layer, status: 'active', startAbs: s.absDay, deadlineAbs: d.days > 0 ? s.absDay + d.days : 0, endAbs: 0, params,
    base, title: fillText(d.title, params), desc: fillText(d.desc, params),
  };
  s.quests.push(q);
  addLog(s, `【任务】${q.title}`, 'event', s.player);
  if (d.onStart) applyEffects(s, d.onStart.filter((e) => e.k === 'scene'), params);
  return q;
}

function finish(s: GameState, q: QuestState, ok: boolean, def?: QuestDef): void {
  q.status = ok ? 'done' : 'failed';
  q.endAbs = s.absDay;
  const rt = ok ? def?.doneText : def?.failText;
  if (rt) q.result = fillText(rt, q.params);
  addLog(s, `【任务${ok ? '完成' : '失败'}】${q.title}${q.result ? '：' + q.result : ''}`, ok ? 'good' : 'bad', s.player);
  if (def) applyEffects(s, ok ? def.onDone : def.onFail, q.params);
}

/** 最早结算日：新写的主线章节默认至少经过两个月（见 mkQuest），避免章节刚开始便结束 */
export const minDaysOf = (d: QuestDef): number => d.minDays ?? 0;

export function tickQuests(s: GameState): void {
  for (const q of s.quests) {
    if (q.status !== 'active') continue;
    const d = questDef(q.def);
    if (d) {
      if (d.holdCity) {
        const own = evalCond(s, q, d.objectives[0]!).ok;
        const clear = evalCond(s, q, { t: 'noThreat', city: -1, afterDays: 20 }).ok;
        if (!own) { finish(s, q, false, d); continue; }
        if (clear || s.absDay >= q.deadlineAbs) { finish(s, q, true, d); continue; }
        continue;
      }
      if (d.keep) { if (s.absDay >= q.deadlineAbs) finish(s, q, d.objectives.every((c) => evalCond(s, q, c).ok), d); continue; }
      const okAll = d.objectives.every((c) => evalCond(s, q, c).ok) || (d.alt?.some((c) => evalCond(s, q, c).ok) ?? false);
      if (okAll && s.absDay - q.startAbs >= minDaysOf(d)) { finish(s, q, true, d); continue; }
      if (q.deadlineAbs && s.absDay >= q.deadlineAbs) finish(s, q, false, d);
      continue;
    }
    tickDispatch(s, q);
  }
}

// ---------------- 剧情场景 ----------------
export interface SceneView { id: string; title: string; banner?: string; lines: Array<{ who: number; text: string }>; choices: SceneChoice[]; def: SceneDef }

/** 旁白点名的写法：{@编号?在帐下时的文字|已离开时的文字} */
const presence = (s: GameState, t: string) => t.replace(/\{@(\d+)\?([^|}]*)\|([^}]*)\}/g, (_, id, a, b) => (checkGuard(s, { g: 'mine', gen: Number(id) }) ? a : b));

/** 按当前局势确定实际演出的场景：改道、台词与选项的取舍、发言人是否仍在帐中 */
export function resolveScene(s: GameState, id: string, ctx: Ctx = {}): SceneView | null {
  let sc = SCENES[id];
  for (let i = 0; sc && i < 6; i++) { const a = sc.alt?.find((x) => allGuards(s, x.when)); if (!a) break; sc = SCENES[a.id]; }
  if (!sc) return null;
  const me = s.player;
  const ruler = s.factions[me]!.ruler;
  const founder = FACTIONS[me]!.ruler;
  const lines: SceneView['lines'] = [];
  for (const l of sc.lines) {
    if (l.if && !allGuards(s, l.if)) continue;
    let who = l.who;
    if (who === R || who === founder) who = ruler;
    else if (who >= 0) {
      const g = s.generals[who]!;
      if (l.ext ? g.status === 'dead' || g.status === 'unborn' : !(g.status === 'active' && g.faction === me)) continue;
    }
    lines.push({ who, text: fillText(presence(s, l.text), ctx) });
  }
  if (!lines.length) lines.push({ who: -1, text: fillText(sc.title, ctx) }); // 发言人都已不在帐下时，以旁白顶上，免得对话界面无句可演而卡住
  return { id: sc.id, title: fillText(sc.title, ctx), banner: sc.banner, lines, choices: (sc.choices ?? []).filter((c) => allGuards(s, c.if)), def: sc };
}

export function finishScene(s: GameState, id: string, choiceId: string | null, ctx: Ctx): SceneChoice | null {
  const v = resolveScene(s, id, ctx);
  if (!v) return null;
  if (v.choices.length) {
    const ch = v.choices.find((c) => c.id === choiceId) ?? v.choices[0]!;
    addLog(s, `【抉择】${v.title}：${ch.label}`, 'event', s.player);
    applyEffects(s, ch.effects, { ...ctx });
    return ch;
  }
  if (v.def.effects) applyEffects(s, v.def.effects, { ...ctx });
  return null;
}

// ---------------- 自动启动（主线 / 个人 / 军情 / 传闻） ----------------
export function hasMainLine(s: GameState): boolean { return !!STORY_OF[s.player] && s.factions[s.player]!.alive; }

export function monthlyStory(s: GameState): void {
  const me = s.player;
  if (!s.factions[me]!.alive) return;
  if (hasMainLine(s)) {
    if (!s.story.started) { s.story.started = 1; s.pendingScenes.push({ id: STORY_OF[me]!.prologue, ctx: {} }); }
    for (const d of QUESTS) {
      if (d.layer !== 'personal' || d.faction !== me || s.story['p_' + d.id]) continue;
      if (s.absDay < (d.startAfterDays ?? 0)) continue;
      if (d.requires !== undefined && !checkGuard(s, { g: 'mine', gen: d.requires })) continue;
      if (d.requiresFaction !== undefined && !s.factions[d.requiresFaction]?.alive) continue;
      if (!allGuards(s, d.when)) continue;
      s.story['p_' + d.id] = 1;
      startQuest(s, d.id, {});
    }
  }
  for (const r of RUMORS) {
    if (s.story['r_' + r.id] || s.absDay < r.day || s.absDay > r.day + 720 || r.about.includes(me)) continue;
    if (!r.about.every((f) => s.factions[f]!.alive) || !allGuards(s, r.when)) continue;
    s.story['r_' + r.id] = 1;
    addLog(s, `【传闻】${r.text}`, 'info', -1);
    break; // 每月至多一条
  }
  generateDispatch(s);
}

// ================= 军情任务 =================
export type DispatchKind = 'relief' | 'supply' | 'holdline' | 'convoy' | 'recruit' | 'retake' | 'muster';
export const DISPATCH_NAMES: Record<DispatchKind, string> = { relief: '援救', supply: '断粮', holdline: '限期守城', convoy: '运粮', recruit: '招揽', retake: '夺回', muster: '备战' };

function activeDispatch(s: GameState) { return s.quests.filter((q) => q.layer === 'dispatch' && q.status === 'active'); }
/** 同类同目标：进行中，或 240 日内刚结束过，都不再重复发布 */
function hasDx(s: GameState, kind: string, key: number): boolean {
  return s.quests.some((q) => q.def === 'dx_' + kind && (q.params.city === key || q.params.gen === key || q.params.army === key) && (q.status === 'active' || s.absDay - q.endAbs < 240));
}

function newDx(s: GameState, kind: DispatchKind, days: number, params: Record<string, number>, title: string, desc: string): QuestState {
  const q: QuestState = { id: `dx_${kind}#${s.quests.length}`, def: 'dx_' + kind, layer: 'dispatch', status: 'active', startAbs: s.absDay, deadlineAbs: s.absDay + days, endAbs: 0, params, base: { cities: playerCities(s).length }, title, desc };
  s.quests.push(q);
  s.story['cd_' + kind] = s.absDay + 60;
  addLog(s, `【军情】${title}`, 'war', s.player);
  return q;
}

export function generateDispatch(s: GameState): void {
  const me = s.player;
  if (activeDispatch(s).length >= 3 || s.absDay < 60) return;
  if (s.quests.filter((q) => q.layer === 'dispatch').length > 200) return;
  const ready = (k: DispatchKind) => (s.story['cd_' + k] ?? 0) <= s.absDay;
  const mine = playerCities(s);
  const rng = rngOf(s);
  const names = (c: number) => cityDef(c).name;
  const hostile = (f: number) => f !== me && (s.factions[f]!.truce[me] ?? 0) <= absMonth(s);
  // 1 援救
  if (ready('relief')) {
    for (const a of s.armies) {
      if (a.faction === me || a.kind !== 'attack' || !hostile(a.faction)) continue;
      const dest = a.path[a.path.length - 1]!;
      const c = s.cities[dest]!;
      if (c.owner !== me || hasDx(s, 'relief', dest)) continue;
      const tr = armyTroops(s, a);
      if (tr < cityDefense(s, c) * 0.5) continue;
      newDx(s, 'relief', 60, { city: dest, army: a.id }, `援救：守住${names(dest)}`, `${FACTIONS[a.faction]!.name}军约 ${Math.round(tr)} 兵正向${names(dest)}逼近。可调兵增援、修缮城防或迎击于野外，守住此城。`);
      break;
    }
  }
  // 2 断粮：截击向其城池运粮的敌军
  if (ready('supply') && activeDispatch(s).length < 3) {
    for (const a of s.armies) {
      if (a.faction === me || (a.kind !== 'move' && a.kind !== 'transport') || a.cargo.food < 1200 || !hostile(a.faction) || hasDx(s, 'supply', a.id)) continue;
      const dest = a.path[a.path.length - 1]!;
      newDx(s, 'supply', 50, { army: a.id, city: dest, food: a.cargo.food }, `断粮：截击${FACTIONS[a.faction]!.name}运粮队`, `${FACTIONS[a.faction]!.name}的一支运粮队（载粮 ${a.cargo.food}）正赶往${names(dest)}。在它抵达前将其击溃，可挫其兵锋。`);
      break;
    }
  }
  // 3 限期守城
  if (ready('holdline') && activeDispatch(s).length < 3) {
    for (const c of mine) {
      const hs = NEIGHBORS[c.id]!.map((n) => s.cities[n]!).filter((n) => n.owner !== me && hostile(n.owner));
      if (hs.length < 2 || hasDx(s, 'holdline', c.id)) continue;
      const threat = hs.reduce((t, n) => t + cityDefense(s, n), 0);
      if (threat < cityDefense(s, c) * 1.2) continue;
      newDx(s, 'holdline', 90, { city: c.id }, `限期守城：${names(c.id)}`, `${names(c.id)}三面受敌，邻近敌城合计兵力远胜于我。请在三个月内不使其失守。`);
      break;
    }
  }
  // 4 运粮
  if (ready('convoy') && activeDispatch(s).length < 3) {
    const rich = [...mine].sort((a, b) => b.food - a.food)[0];
    const poor = mine.filter((c) => c.food < 2500 && generalsInCity(s, c.id, me).reduce((t, g) => t + g.troops, 0) >= 600 && !hasDx(s, 'convoy', c.id))[0];
    if (rich && poor && rich.id !== poor.id && rich.food >= 6000) newDx(s, 'convoy', 60, { city: poor.id }, `运粮：接济${names(poor.id)}`, `${names(poor.id)}存粮只剩 ${Math.round(poor.food)}，驻军将断炊。请从他城向其运入至少 2000 石粮草（城池界面“运输”，无需派武将）。`);
  }
  // 5 招揽
  if (ready('recruit') && activeDispatch(s).length < 3) {
    const g = s.generals.find((x) => x.status === 'free' && x.loc >= 0 && s.cities[x.loc]!.owner === me && !hasDx(s, 'recruit', x.id));
    if (g) newDx(s, 'recruit', 90, { gen: g.id, city: g.loc }, `招揽：${g.name}`, `${g.name}（武${g.wu} 智${g.zhi}）现身于${names(g.loc)}。其人${loreOf(g.id).traits.join('、')}。请在三个月内登用，免得被他国捷足先登。`);
  }
  // 6 夺回
  if (ready('retake') && activeDispatch(s).length < 3) {
    const lost = [...s.captureLog].reverse().find((r) => r.from === me && s.absDay - r.abs <= 40 && s.cities[r.city]!.owner !== me && !hasDx(s, 'retake', r.city));
    if (lost) newDx(s, 'retake', 150, { city: lost.city }, `夺回：${names(lost.city)}`, `${names(lost.city)}不久前陷落。请在五个月内将其夺回，以安军心。`);
  }
  // 7 备战
  if (ready('muster') && activeDispatch(s).length < 3) {
    for (const c of mine) {
      const hs = NEIGHBORS[c.id]!.map((n) => s.cities[n]!).filter((n) => n.owner !== me && hostile(n.owner));
      if (!hs.length || hasDx(s, 'muster', c.id)) continue;
      const mx = Math.max(...hs.map((n) => cityDefense(s, n)));
      const have = generalsInCity(s, c.id, me).reduce((t, g) => t + g.troops, 0) + c.reserve;
      if (mx > have * 1.3 && have < 6000) { const need = Math.round(Math.min(7000, mx * 0.8) / 100) * 100; newDx(s, 'muster', 60, { city: c.id, need }, `备战：充实${names(c.id)}`, `${names(c.id)}邻近敌城兵势正盛，请在两个月内使该城驻军与预备兵达到 ${need}。`); break; }
    }
  }
  saveRng(s, rng);
}

function dispatchView(s: GameState, q: QuestState): CondView[] {
  const kind = q.def.slice(3) as DispatchKind;
  const me = s.player;
  const city = q.params.city ?? -1;
  const mk = (ok: boolean, cur: number, need: number, text: string): CondView => ({ ok, cur, need, text });
  switch (kind) {
    case 'relief': case 'holdline': {
      const own = s.cities[city]!.owner === me;
      if (kind === 'relief') { const threat = s.armies.some((a) => a.faction !== me && a.path[a.path.length - 1] === city && a.kind === 'attack'); return [mk(own, own ? 1 : 0, 1, `不使${cityDef(city).name}失守`), mk(!threat, threat ? 0 : 1, 1, '敌军退去或被击溃')]; }
      return [mk(own, own ? 1 : 0, 1, `在期限前守住${cityDef(city).name}`)];
    }
    case 'supply': return [evalCond(s, q, { t: 'armyGone' })];
    case 'convoy': return [evalCond(s, q, { t: 'delivered', city, food: 2000 })];
    case 'recruit': return [evalCond(s, q, { t: 'recruited', gen: q.params.gen! })];
    case 'retake': return [evalCond(s, q, { t: 'own', city })];
    case 'muster': return [evalCond(s, q, { t: 'troopsAt', city, v: q.params.need! })];
  }
}

function tickDispatch(s: GameState, q: QuestState): void {
  const kind = q.def.slice(3) as DispatchKind;
  const me = s.player;
  const city = q.params.city ?? -1;
  const views = dispatchView(s, q);
  const reward = (gold: number, exp = 0) => { s.factions[me]!.treasury += gold; if (exp) for (const g of s.generals) if (g.status === 'active' && g.faction === me && g.armyId < 0) g.exp += exp; };
  const penalize = (cl: number) => { for (const c of playerCities(s)) c.loyalty = Math.max(5, c.loyalty - cl); };
  const done = (txt: string, gold: number, exp = 0) => { q.result = txt; q.status = 'done'; q.endAbs = s.absDay; reward(gold, exp); addLog(s, `【任务完成】${q.title}：${txt}（赏金 ${gold}）`, 'good', me); };
  const fail = (txt: string, cl = 3) => { q.result = txt; q.status = 'failed'; q.endAbs = s.absDay; penalize(cl); addLog(s, `【任务失败】${q.title}：${txt}`, 'bad', me); };
  const expired = s.absDay >= q.deadlineAbs;
  switch (kind) {
    case 'relief':
      if (s.cities[city]!.owner !== me) return fail('城池失陷', 6);
      if (views[1]!.ok && s.absDay - q.startAbs >= 2) return done('敌军已退，城池无恙', 900, 40);
      if (expired) return fail('久未解围，军心不稳', 2);
      return;
    case 'holdline':
      if (s.cities[city]!.owner !== me) return fail('城池失陷', 6);
      if (expired) return done('撑过了期限', 1200, 60);
      return;
    case 'supply':
      if (s.deliveries.some((d) => d.army === q.params.army)) return fail('运粮队已安然抵达', 2);
      if (views[0]!.ok) return done('运粮队被击溃，敌军粮道告急', Math.round((q.params.food ?? 1500) * 0.4), 50);
      if (expired) return fail('错过了截击的时机', 1);
      return;
    case 'convoy':
      if (views[0]!.ok) return done('粮草已运抵，守军安心', 700, 20);
      if (expired) { for (const g of generalsInCity(s, city, me)) g.troops = Math.floor(g.troops * 0.93); return fail('粮草未能及时送到，士兵逃散', 4); }
      return;
    case 'recruit': {
      const g = s.generals[q.params.gen!]!;
      if (views[0]!.ok) return done(`${g.name}归入麾下`, 500, 30);
      if (g.status !== 'free') return fail(`${g.name}已另投他人`, 0);
      if (expired) return fail(`${g.name}离去，未能招揽`, 0);
      return;
    }
    case 'retake':
      if (views[0]!.ok) { s.cities[city]!.loyalty = Math.min(100, s.cities[city]!.loyalty + 15); return done('失地收复', 1000, 60); }
      if (expired) return fail('未能收复，士气低落', 3);
      return;
    case 'muster':
      if (views[0]!.ok) return done('兵力已集结', 600, 20);
      if (expired) return fail('备战不及', 2);
      return;
  }
}

// ---------------- 地图标记 ----------------
export function questTargets(s: GameState): { cities: number[]; armies: number[] } {
  const cities = new Set<number>(); const armies = new Set<number>();
  for (const q of s.quests) {
    if (q.status !== 'active') continue;
    if (q.params.city !== undefined && q.params.city >= 0) cities.add(q.params.city);
    const d = questDef(q.def);
    if (d) for (const c of [...d.objectives, ...(d.alt ?? [])]) if ('city' in c && c.city >= 0) cities.add(c.city);
    if (q.params.army !== undefined && s.armies.some((a) => a.id === q.params.army)) armies.add(q.params.army);
  }
  return { cities: [...cities], armies: [...armies] };
}

