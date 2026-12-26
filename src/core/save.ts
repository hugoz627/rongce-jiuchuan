/** 存档：序列化、校验与槽位存取。坏档返回错误而不抛出。 */
import { GameState, SAVE_VERSION } from './types';
import { hash32 } from './rng';
import { CITIES } from '../data/map';
import { GENERALS } from '../data/generals';
import { FACTIONS } from '../data/factions';
import { ITEMS } from '../data/items';

export const SAVE_MAGIC = 'rongce-jiuchuan-save';
export interface SaveMeta { savedAt: number; year: number; month: number; faction: number; scenarioId: number; cities: number; label: string; sandbox?: boolean }
export interface SaveEnvelope { magic: string; version: number; checksum: number; meta: SaveMeta; state: GameState }
export type LoadResult = { ok: true; state: GameState; meta: SaveMeta } | { ok: false; error: string };

export function checksum(state: GameState): number {
  return hash32(JSON.stringify(state));
}

export function makeMeta(state: GameState, label = ''): SaveMeta {
  return {
    savedAt: Date.now(), year: state.year, month: state.month, faction: state.player, scenarioId: state.scenarioId,
    cities: state.cities.filter((c) => c.owner === state.player).length, label, sandbox: !!state.sandbox?.on,
  };
}

export function serialize(state: GameState, label = ''): string {
  const env: SaveEnvelope = { magic: SAVE_MAGIC, version: SAVE_VERSION, checksum: checksum(state), meta: makeMeta(state, label), state };
  return JSON.stringify(env);
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function validateState(st: any, version: number = SAVE_VERSION): string | null {
  if (!st || typeof st !== 'object') return '存档内容为空';
  if (!Array.isArray(st.cities) || st.cities.length !== CITIES.length) return '城池数据缺失或数量不符';
  if (!Array.isArray(st.generals) || st.generals.length !== GENERALS.length) return '武将数据缺失或数量不符';
  if (!Array.isArray(st.factions) || st.factions.length !== FACTIONS.length) return '势力数据缺失或数量不符';
  for (const k of ['quests', 'pendingScenes', 'deliveries', 'captureLog']) if (st[k] !== undefined && !Array.isArray(st[k])) return `任务数据损坏（${k}）`;
  if (!Array.isArray(st.armies) || !Array.isArray(st.log) || !Array.isArray(st.itemLoc) || st.itemLoc.length !== ITEMS.length) return '存档结构不完整';
  if (st.sandbox !== undefined && (typeof st.sandbox !== 'object' || st.sandbox === null)) return '体验模式数据损坏';
  if (!isNum(st.year) || !isNum(st.month) || !isNum(st.day) || !isNum(st.rngState) || !isNum(st.player)) return '时间或随机数数据损坏';
  if (st.player < 0 || st.player >= FACTIONS.length) return '玩家势力无效';
  for (const c of st.cities) {
    for (const k of version < 4 ? ['farm', 'commerce', 'wall', 'loyalty', 'pop', 'gold', 'food', 'reserve'] : ['farm', 'commerce', 'wall', 'loyalty', 'pop', 'food', 'reserve']) if (!isNum(c?.[k])) return `城池数据异常（${c?.id}）`;
    if (!isNum(c.owner) || c.owner >= FACTIONS.length) return '城池归属异常';
  }
  if (version >= 4) for (const f of st.factions) if (!isNum(f?.treasury)) return `国库数据异常（${f?.id}）`;
  for (const g of st.generals) {
    for (const k of ['lv', 'wu', 'zhi', 'troops', 'loyalty', 'unit']) if (!isNum(g?.[k])) return `武将数据异常（${g?.name}）`;
    if (!Array.isArray(g.items) || !Array.isArray(g.skills)) return `武将装备数据异常（${g?.name}）`;
  }
  return null;
}

export function deserialize(text: string): LoadResult {
  let env: any;
  try {
    env = JSON.parse(text);
  } catch {
    return { ok: false, error: '存档文件不是有效的 JSON，可能已损坏。' };
  }
  if (!env || env.magic !== SAVE_MAGIC) return { ok: false, error: '这不是《戎策九川》的存档文件。' };
  if (!isNum(env.version)) return { ok: false, error: '存档缺少版本号。' };
  if (env.version > SAVE_VERSION) return { ok: false, error: `存档版本（v${env.version}）高于当前游戏版本（v${SAVE_VERSION}），请升级游戏后再读取。` };
  if (env.version < 1) return { ok: false, error: '存档版本过旧，无法读取。' };
  const bad = validateState(env.state, env.version);
  if (bad) return { ok: false, error: `存档已损坏：${bad}` };
  if (checksum(env.state) !== env.checksum) return { ok: false, error: '存档校验失败，文件可能被修改或损坏。' };
  const state = migrate(env.state as GameState, env.version);
  return { ok: true, state, meta: env.meta as SaveMeta };
}

/** 版本迁移：v1 → v2 增加任务、剧情、羁绊相关字段，旧档读入后本势力主线会从序章开始；v2 → v3 增加体验模式（旧档即正式游戏，无需补字段）。 */
function migrate(state: GameState, from: number): GameState {
  const st = state as any;
  if (from < 2) {
    st.quests = Array.isArray(st.quests) ? st.quests : [];
    st.pendingScenes = Array.isArray(st.pendingScenes) ? st.pendingScenes : [];
    st.deliveries = Array.isArray(st.deliveries) ? st.deliveries : [];
    st.captureLog = Array.isArray(st.captureLog) ? st.captureLog : [];
    st.story = st.story && typeof st.story === 'object' ? st.story : {};
    for (const g of st.generals) if (typeof g.ambitionDone !== 'boolean') g.ambitionDone = false;
    for (const a of st.armies) if (typeof a.noBattleUntil !== 'number') a.noBattleUntil = 0;
  }
  if (from < 4) {
    // v3 → v4：各城金钱合并进所属势力的国库（总额不变）；新增份额记录、近月兵力记录与委任方式
    for (const f of st.factions) { f.treasury = 0; f.floor = 0; f.lossMonth = -1; f.lossBase = 0; f.lossSum = 0; }
    for (const c of st.cities) {
      if (c.owner >= 0 && st.factions[c.owner]) st.factions[c.owner].treasury += Math.max(0, Math.round(c.gold));
      delete c.gold;
      c.remit = []; c.hist = []; c.mode = 'self';
    }
    for (const a of st.armies) if (a.cargo && a.cargo.gold) { const f = st.factions[a.faction]; if (f) f.treasury += Math.round(a.cargo.gold); a.cargo.gold = 0; } // 在途的押运金钱一并并入国库
  }
  // 名单在返工中整体换过：旧档一律以现行名册为准，避免旧名与新设定对不上
  for (const g of st.generals) g.name = GENERALS[g.id]!.name;
  state.version = SAVE_VERSION;
  return state;
}

// ---- 槽位存取（localStorage 抽象，便于测试注入） ----
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const SLOT_IDS = ['1', '2', '3', '4', '5', 'auto', 'auto2'] as const;
/** 体验存档位：与正式存档位互不相通 */
export const SANDBOX_SLOT_IDS = ['x1', 'x2', 'x3', 'xauto'] as const;
export const isSandboxSlot = (slot: string) => slot.startsWith('x');
const key = (slot: string) => `rongce.save.${slot}`;

export function writeSlot(kv: KV, slot: string, state: GameState, label = ''): { ok: boolean; error?: string } {
  if (isSandboxSlot(slot) !== !!state.sandbox?.on) return { ok: false, error: state.sandbox?.on ? '体验模式的局面只能存入体验存档位，不会覆盖正式存档。' : '正式游戏不能存入体验存档位。' };
  try {
    kv.setItem(key(slot), serialize(state, label));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: '保存失败：' + (e as Error).message };
  }
}
export function readSlot(kv: KV, slot: string): LoadResult | null {
  const t = kv.getItem(key(slot));
  if (t === null) return null;
  return deserialize(t);
}
export function slotMeta(kv: KV, slot: string): { meta?: SaveMeta; error?: string } | null {
  const t = kv.getItem(key(slot));
  if (t === null) return null;
  const r = deserialize(t);
  return r.ok ? { meta: r.meta } : { error: r.error };
}
export function deleteSlot(kv: KV, slot: string): void {
  kv.removeItem(key(slot));
}
/** 自动存档：两个槽位轮换（覆盖较旧的一个），防止写坏时丢失全部 */
export function autoSave(kv: KV, state: GameState): void {
  if (state.sandbox?.on) { if (!state.sandbox.temp) writeSlot(kv, 'xauto', state, '体验自动存档'); return; }
  const a = slotMeta(kv, 'auto')?.meta;
  const b = slotMeta(kv, 'auto2')?.meta;
  const target = !a ? 'auto' : !b ? 'auto2' : a.savedAt <= b.savedAt ? 'auto' : 'auto2';
  writeSlot(kv, target, state, '自动存档');
}
