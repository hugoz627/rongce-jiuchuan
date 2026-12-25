/** 任务引擎：主线、个人任务、军情任务。条件通过真实玩法状态判定，不存在“点一下领奖”。 */
import { GameState, QuestState } from './types';
import { absMonth, addLog, cityDef, generalsInCity, ownerCities, rngOf, saveRng, effWu } from './world';
import { Cond, Eff, QUESTS, QuestDef, SCENES, SceneChoice, questDef } from '../data/quests';
import { FACTIONS } from '../data/factions';
import { NEIGHBORS } from '../data/map';
import { armyTroops, dispatchArmy } from './campaign';
import { cityDefense } from './ai';
import { loreOf } from '../data/lore';
import { ITEMS } from '../data/items';


// ---------------- 条件判定 ----------------
export interface CondView { text: string; ok: boolean; cur: number; need: number }

function cityOf(q: QuestState, c: number): number { return c < 0 ? (q.params.city ?? -1) : c; }
function factionOf(s: GameState, q: QuestState, f: number): number { return f === -2 ? s.cities[q.params.city ?? 0]!.owner : f; }
export function playerCities(s: GameState) { return ownerCities(s, s.player); }

export function evalCond(s: GameState, q: QuestState, c: Cond): CondView {
  const me = s.player;
  const mk = (ok: boolean, cur: number, need: number, text: string): CondView => ({ ok, cur, need, text });
  switch (c.t) {
    case 'own': { const id = cityOf(q, c.city); const ok = id >= 0 && s.cities[id]!.owner === me; return mk(ok, ok ? 1 : 0, 1, `占有${id >= 0 ? cityDef(id).name : '目标城池'}`); }
    case 'cities': { const n = playerCities(s).length; return mk(n >= c.n, n, c.n, `占有城池 ${n}/${c.n}`); }
    case 'citiesGain': { const need = (q.base.cities ?? 0) + c.n; const n = playerCities(s).length; return mk(n >= need, n, need, `城池增至 ${need} 座（现有 ${n}）`); }
    case 'food': case 'gold': { const v = playerCities(s).reduce((a, x) => a + x[c.t], 0); return mk(v >= c.v, v, c.v, `全国${c.t === 'food' ? '粮储' : '金钱'} ${Math.round(v)}/${c.v}`); }
    case 'stat': { const id = cityOf(q, c.city); const v = id >= 0 ? s.cities[id]![c.key] : 0; const nm = { farm: '农业', commerce: '商业', wall: '城防', loyalty: '民忠' }[c.key]; return mk(v >= c.v && s.cities[id]?.owner === me, Math.round(v), c.v, `${cityDef(id).name}${nm} ${Math.round(v)}/${c.v}`); }
    case 'citiesStat': { const n = playerCities(s).filter((x) => x[c.key] >= c.v).length; const nm = { farm: '农业', commerce: '商业', wall: '城防' }[c.key]; return mk(n >= c.n, n, c.n, `${nm}≥${c.v} 的城池 ${n}/${c.n}`); }
    case 'allLoyalty': { const cs = playerCities(s); const v = cs.length ? Math.min(...cs.map((x) => x.loyalty)) : 0; return mk(cs.length > 0 && v >= c.v, Math.round(v), c.v, `各城最低民忠 ${Math.round(v)}/${c.v}`); }
    case 'troopsAt': { const id = cityOf(q, c.city); const v = id >= 0 ? generalsInCity(s, id, me).reduce((a, g) => a + g.troops, 0) + s.cities[id]!.reserve : 0; return mk(v >= c.v, v, c.v, `${cityDef(id).name}驻军 ${v}/${c.v}`); }
    case 'recruited': { const g = s.generals[c.gen]!; const ok = g.status === 'active' && g.faction === me; return mk(ok, ok ? 1 : 0, 1, `${g.name}加入我方`); }
    case 'kills': { const g = s.generals[c.gen]!; const v = g.kills - (q.base['kills' + c.gen] ?? 0); return mk(v >= c.n, v, c.n, `${g.name}累计击破 ${v}/${c.n}`); }
    case 'captured': { const v = s.captureLog.slice(q.base.cap ?? 0).filter((x) => x.by === me && (c.from < 0 || x.from === c.from)).length; return mk(v >= c.n, v, c.n, `从${c.from >= 0 ? FACTIONS[c.from]!.name : '敌方'}夺城 ${v}/${c.n}`); }
    case 'truceWith': { const f = factionOf(s, q, c.faction); const t = s.factions[me]!.truce[f]; const ok = t !== undefined && t > absMonth(s); return mk(ok, ok ? 1 : 0, 1, `与${FACTIONS[f]!.name}缔结停战`); }
    case 'govStat': { const g = s.generals[c.gen]!; let best = -1; for (const x of s.cities) if (x.governor === c.gen && x.owner === me) best = Math.max(best, x[c.key]); const nm = { wall: '城防', farm: '农业', commerce: '商业' }[c.key]; return mk(best >= c.v, Math.max(0, Math.round(best)), c.v, `${g.name}任太守之城${nm} ${Math.max(0, Math.round(best))}/${c.v}`); }
    case 'delivered': { const id = cityOf(q, c.city); const recs = s.deliveries.filter((d) => d.abs >= q.startAbs && d.faction === me && d.city === id); const f = recs.reduce((a, d) => a + d.food, 0); const go = recs.reduce((a, d) => a + d.gold, 0); const needF = c.food ?? 0; const needG = c.gold ?? 0; return mk(f >= needF && go >= needG, needF ? f : go, needF || needG, `向${cityDef(id).name}运入${needF ? `粮 ${f}/${needF}` : `金 ${go}/${needG}`}`); }
    case 'noThreat': { const id = cityOf(q, c.city); const threat = s.armies.some((a) => a.faction !== me && a.path[a.path.length - 1] === id && a.kind === 'attack'); const ok = !threat && s.absDay - q.startAbs >= c.afterDays; return mk(ok, ok ? 1 : 0, 1, `${cityDef(id).name}不再受敌军威胁`); }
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
  for (const e of effs) {
    switch (e.k) {
      case 'gold': case 'food': { const c = homeCity(s); if (c) c[e.k] = Math.max(0, c[e.k] + e.v); break; }
      case 'exp': { const g = s.generals[e.gen]!; if (g.status === 'active' && g.faction === me) { g.exp += e.v; } break; }
      case 'loyalty': { const g = s.generals[e.gen]!; if (g.status === 'active' && g.faction === me) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v)); break; }
      case 'allLoyalty': for (const g of s.generals) if (g.status === 'active' && g.faction === me) g.loyalty = Math.max(0, Math.min(100, g.loyalty + e.v)); break;
      case 'cityLoyalty': for (const c of playerCities(s)) c.loyalty = Math.max(5, Math.min(100, c.loyalty + e.v)); break;
      case 'item': {
        const loc = s.itemLoc[e.id]!;
        if (loc.t === 'x' || loc.t === 'c') { s.factions[me]!.stash.push(e.id); s.itemLoc[e.id] = { t: 's', id: me }; addLog(s, `获得宝物「${itemName(e.id)}」。`, 'good', me); }
        else if (loc.t === 's' && loc.id === me) { /* 已在库中 */ }
        else { const c = homeCity(s); if (c) c.gold += 1500; addLog(s, '宝物已被他人持有，改以 1500 金作为酬谢。', 'info', me); }
        break;
      }
      case 'flag': s.story[e.name] = e.v ?? 1; break;
      case 'start': startQuest(s, e.quest, ctx); break;
      case 'scene': s.pendingScenes.push({ id: e.id, ctx: { ...ctx } }); break;
      case 'leaveIf': {
        const g = s.generals[e.gen]!;
        if (g.status !== 'active' || g.faction !== me) break;
        if (g.loyalty < e.below) {
          g.faction = -1; g.status = 'free'; g.troops = 0;
          for (const c of s.cities) if (c.governor === g.id) c.governor = -1;
          addLog(s, `${g.name}心意已决，辞别而去。「${loreOf(g.id).lines.fall}」`, 'bad', me, g.loc);
        } else { g.loyalty = Math.max(0, g.loyalty + e.else); addLog(s, `${g.name}虽不赞同，仍选择留下（忠诚下降）。`, 'info', me); }
        break;
      }
      case 'truce': { const until = absMonth(s) + e.months; s.factions[me]!.truce[e.faction] = until; s.factions[e.faction]!.truce[me] = until; addLog(s, `与${FACTIONS[e.faction]!.name}缔结停战（${e.months} 个月）。`, 'event', me); break; }
      case 'warparty': warparty(s, e.from, ctx); break;
      case 'ending': { s.story.ending = { people: 1, power: 2, unfulfilled: 3 }[e.id] ?? 0; addLog(s, `【结局】${{ people: '与民休息', power: '霸业', unfulfilled: '遗令成空' }[e.id] ?? e.id}。`, 'event', me); break; }
    }
  }
}
const itemName = (id: number) => ITEMS[id]?.name ?? `宝物#${id}`;

/** 故事兵：让指定势力真实地派一支军队攻向我方最近的城池（会触发真实战斗，受 AI 与局势影响） */
function warparty(s: GameState, from: number, ctx: Ctx): void {
  const me = s.player;
  const mine = playerCities(s);
  if (!s.factions[from]?.alive || !mine.length) { ctx.city = mine[0]?.id ?? 0; return; }
  let best: { a: number; b: number; d: number } | null = null;
  for (const a of ownerCities(s, from)) {
    if (generalsInCity(s, a.id, from).length === 0) continue;
    for (const b of mine) { const d = Math.hypot(cityDef(a.id).x - cityDef(b.id).x, cityDef(a.id).y - cityDef(b.id).y); if (!best || d < best.d) best = { a: a.id, b: b.id, d }; }
  }
  if (!best) { ctx.city = mine[0]!.id; return; }
  ctx.city = best.b;
  const gens = generalsInCity(s, best.a, from).sort((x, y) => effWu(s, y) - effWu(s, x)).slice(0, 4);
  const city = s.cities[best.a]!;
  city.food += 6000;
  for (const g of gens) g.troops = Math.max(g.troops, 900);
  s.factions[from]!.truce[me] = 0; s.factions[me]!.truce[from] = 0;
  const r = dispatchArmy(s, best.a, gens.map((g) => g.id), best.b);
  if (r.ok && r.army) {
    ctx.army = r.army.id;
    addLog(s, `${FACTIONS[from]!.name}的大军自${cityDef(best.a).name}出发，兵锋直指${cityDef(best.b).name}！`, 'war', from, best.b);
  }
}

// ---------------- 启动与结算 ----------------
export function startQuest(s: GameState, defId: string, ctx: Ctx = {}): QuestState | null {
  const d = questDef(defId);
  if (!d) return null;
  if (s.quests.some((q) => q.def === defId && q.status === 'active')) return null;
  const params = { ...ctx };
  if (params.city === undefined && d.city !== undefined) params.city = d.city;
  const q: QuestState = {
    id: defId + '#' + s.quests.length, def: defId, layer: d.layer, status: 'active', startAbs: s.absDay, deadlineAbs: d.days > 0 ? s.absDay + d.days : 0, endAbs: 0, params,
    base: { cities: playerCities(s).length, cap: s.captureLog.length }, title: d.title, desc: d.desc.replace('{city}', params.city !== undefined ? cityDef(params.city).name : '边城'),
  };
  for (const g of s.generals) q.base['kills' + g.id] = g.kills;
  s.quests.push(q);
  addLog(s, `【任务】${d.title}`, 'event', s.player);
  // 目标已达成的情况（例如目标城池已归我）立刻判定
  if (d.onStart) applyEffects(s, d.onStart, params);
  return q;
}

function finish(s: GameState, q: QuestState, ok: boolean, def?: QuestDef): void {
  q.status = ok ? 'done' : 'failed';
  q.endAbs = s.absDay;
  q.result = ok ? def?.doneText ?? q.result : def?.failText ?? q.result;
  addLog(s, `【任务${ok ? '完成' : '失败'}】${q.title}${q.result ? '：' + q.result : ''}`, ok ? 'good' : 'bad', s.player);
  if (def) applyEffects(s, ok ? def.onDone : def.onFail, q.params);
}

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
      const okAll = d.objectives.every((c) => evalCond(s, q, c).ok) || (d.alt?.some((c) => evalCond(s, q, c).ok) ?? false);
      if (okAll) { finish(s, q, true, d); continue; }
      if (q.deadlineAbs && s.absDay >= q.deadlineAbs) finish(s, q, false, d);
      continue;
    }
    tickDispatch(s, q);
  }
}

// ---------------- 剧情场景 ----------------
export function sceneOf(id: string) { return SCENES[id]; }
export function finishScene(s: GameState, id: string, choiceId: string | null, ctx: Ctx): SceneChoice | null {
  const sc = SCENES[id];
  if (!sc) return null;
  if (sc.choices && sc.choices.length) {
    const ch = sc.choices.find((c) => c.id === choiceId) ?? sc.choices[0]!;
    addLog(s, `【抉择】${sc.title}：${ch.label}`, 'event', s.player);
    applyEffects(s, ch.effects, { ...ctx });
    return ch;
  }
  if (sc.effects) applyEffects(s, sc.effects, { ...ctx });
  return null;
}

// ---------------- 自动启动（主线 / 个人 / 军情） ----------------
export function hasMainLine(s: GameState): boolean { return s.player === 2 && s.factions[2]!.alive; }

export function monthlyStory(s: GameState): void {
  const me = s.player;
  if (!s.factions[me]!.alive) return;
  if (hasMainLine(s)) {
    if (!s.story.started) { s.story.started = 1; s.pendingScenes.push({ id: 'prologue', ctx: {} }); }
    for (const d of QUESTS) {
      if (d.layer !== 'personal' || d.faction !== me) continue;
      if (s.story['p_' + d.id]) continue;
      if (s.absDay - 0 < (d.startAfterDays ?? 0)) continue;
      const g = d.requires !== undefined ? s.generals[d.requires]! : null;
      if (g && !(g.status === 'active' && g.faction === me)) continue;
      if (d.requiresFaction !== undefined && !s.factions[d.requiresFaction]?.alive) continue;
      s.story['p_' + d.id] = 1;
      startQuest(s, d.id, {});
    }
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
      if (a.faction === me || a.kind !== 'move' || a.cargo.food < 1200 || !hostile(a.faction) || hasDx(s, 'supply', a.id)) continue;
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
    if (rich && poor && rich.id !== poor.id && rich.food >= 6000) newDx(s, 'convoy', 60, { city: poor.id }, `运粮：接济${names(poor.id)}`, `${names(poor.id)}存粮只剩 ${Math.round(poor.food)}，驻军将断炊。请从他城向其运入至少 2000 石粮草（出征/调动页可附带物资）。`);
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
  const reward = (gold: number, exp = 0) => { const c = homeCity(s); if (c) c.gold += gold; if (exp) for (const g of s.generals) if (g.status === 'active' && g.faction === me && g.armyId < 0) g.exp += exp; };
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

