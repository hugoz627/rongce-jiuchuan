/** “直接体验”：不经开局，直接打一场仗，或直接进入某势力主线的任意一章。结果只存在于临时的体验局里。 */
import { BGeneral, BattleSetup, Terrain } from './battle';
import { GameState } from './types';
import { createGame } from './world';
import { MAX_LEVEL, statsAtLevel } from './generals';
import { startQuest } from './quests';
import { defaultSandbox } from './sandbox';
import { SCENARIOS } from '../data/scenarios';
import { GENERALS } from '../data/generals';
import { FORMATIONS } from '../data/formations';
import { UNITS } from '../data/units';
import { SCENES, STORY_OF, questDef } from '../data/quests';

// ---------------- 直接开战 ----------------
export interface DirectUnit { gen: number; unit: number; formation: number; troops: number; lv?: number } // lv 缺省为等级上限
export interface DirectBattle {
  kind: 'field' | 'siege';
  terrain: Terrain;
  factionA: number; // 左侧（我方）
  factionB: number;
  a: DirectUnit[];
  b: DirectUnit[];
  wall?: number; // 攻城：城墙
  defenderSide?: 0 | 1; // 攻城：守方在哪一侧
  freeSkills?: boolean; // 我方技力无限、技能无冷却
  seed?: number;
}
export const MAX_DIRECT_PER_SIDE = 7;

export function toBGeneral(u: DirectUnit): BGeneral {
  const d = GENERALS[u.gen]!;
  const unit = UNITS[u.unit] ? u.unit : d.unit;
  const form = FORMATIONS[u.formation] ? u.formation : 0;
  const st = statsAtLevel(d, u.lv ?? MAX_LEVEL);
  return {
    id: d.id, name: d.name, wu: st.wu, zhi: st.zhi, lv: st.lv, maxHp: st.maxHp, maxMp: st.maxMp, unit, troops: Math.max(100, Math.round(u.troops)),
    formation: form, skills: [...d.skills], spdBonus: 0, female: d.female,
  };
}

/** 校验并生成战斗设定；非法输入返回错误信息 */
export function buildDirectBattle(o: DirectBattle): BattleSetup | string {
  if (!o.a.length || !o.b.length) return '双方都至少需要一名武将';
  if (o.a.length > MAX_DIRECT_PER_SIDE || o.b.length > MAX_DIRECT_PER_SIDE) return `每方至多 ${MAX_DIRECT_PER_SIDE} 名武将`;
  const ids = [...o.a, ...o.b].map((u) => u.gen);
  if (new Set(ids).size !== ids.length) return '同一名武将不能同时出现两次';
  const seed = o.seed ?? 20240601;
  const setup: BattleSetup = {
    seed, kind: o.kind, terrain: o.terrain,
    sides: [{ faction: o.factionA, generals: o.a.map(toBGeneral), player: true }, { faction: o.factionB, generals: o.b.map(toBGeneral), player: false }],
    title: o.kind === 'siege' ? '直接体验 · 攻城' : '直接体验 · 野战',
    look: { scenery: o.terrain === 'plain' || o.terrain === 'hill' || o.terrain === 'forest' || o.terrain === 'river' ? o.terrain : 'plain', weather: 'clear', light: 'day' },
  };
  if (o.freeSkills) setup.freeSkills = true;
  if (o.kind === 'siege') {
    const ds = o.defenderSide ?? 1;
    setup.siege = { defenderSide: ds, wall: Math.max(0, Math.min(1000, o.wall ?? 400)), cityName: '试炼城' };
    setup.title = `直接体验 · 攻城（${ds === 1 ? '我方攻城' : '我方守城'}）`;
  }
  return setup;
}

// ---------------- 直接进剧情 ----------------
export interface ChapterEntry { id: string; label: string; scene?: string; quest?: string }

/** 某势力主线可直接进入的章节：序章、各章、结局场景（备选分支场景不单列） */
export function listChapters(faction: number): ChapterEntry[] {
  const st = STORY_OF[faction];
  if (!st) return [];
  const altTargets = new Set(st.scenes.flatMap((sc) => (sc.alt ?? []).map((a) => a.id)));
  const out: ChapterEntry[] = [];
  for (const sc of st.scenes) {
    const b = sc.banner;
    if (!b || altTargets.has(sc.id) || b.startsWith('个人任务')) continue;
    if (!/^(主线《|第.+章|终章|结局：)/.test(b)) continue;
    const label = b.startsWith('主线《') ? `序章 · ${sc.title}` : b.startsWith('结局：') ? b : `${b}（${sc.title}）`;
    const asQuest = /_s$/.test(sc.id) && questDef(sc.id.replace(/_s$/, ''));
    out.push(asQuest ? { id: sc.id, label, quest: sc.id.replace(/_s$/, '') } : { id: sc.id, label, scene: sc.id });
  }
  return out;
}

/** 自动铺好前提：此前各章的场景若有分支，按第一个选项记下标记；序章视为已演过 */
export function prepareChapter(s: GameState, faction: number, entryId: string): void {
  const list = listChapters(faction);
  const idx = list.findIndex((e) => e.id === entryId);
  s.story.started = 1;
  for (let i = 0; i < idx; i++) {
    const sc = list[i]!.scene ? SCENES[list[i]!.scene!] : undefined;
    if (!sc) continue;
    const effs = sc.choices?.length ? sc.choices[0]!.effects : sc.effects ?? [];
    for (const e of effs) if (e.k === 'flag') s.story[e.name] = e.v ?? 1;
  }
}

/** 建立一局临时的剧情体验局：全部便利开关打开，自动存档不写入 */
export function createStoryGame(faction: number, entryId: string, seed = 7001): GameState | string {
  const entry = listChapters(faction).find((e) => e.id === entryId);
  if (!entry) return '找不到这一章';
  const sc = SCENARIOS.find((x) => x.factions.includes(faction))!;
  const s = createGame(sc.id, faction, 'normal', seed);
  s.sandbox = defaultSandbox(true);
  prepareChapter(s, faction, entryId);
  if (entry.quest) startQuest(s, entry.quest, {});
  else if (entry.scene) s.pendingScenes.push({ id: entry.scene, ctx: {} });
  return s;
}
