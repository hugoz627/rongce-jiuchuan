import { describe, it, expect } from 'vitest';
import { asOldFormat, mkGame, playerCity, setTreasury, treasury } from './helpers';
import { defaultSandbox, sandboxCopy, SANDBOX_LABELS, infRes } from '../src/core/sandbox';
import { cmdAssign, cmdBuild, cmdDevelop, cmdLearn, cmdRecruit, cmdReward, joinFaction, processMonth, COST } from '../src/core/economy';
import { anyBelowMax, cmdFillLoyalty, cmdFillTroops, cmdMaxLevel, cmdMaxLevelAll } from '../src/core/cheats';
import { MAX_LEVEL, gainExp } from '../src/core/generals';
import { expNeed } from '../src/core/world';
import { GENERALS } from '../src/data/generals';
import { checkAmbitions } from '../src/core/lore';
import { armySpeed, dispatchArmy } from '../src/core/campaign';
import { generalsInCity, ownerCities, troopCap } from '../src/core/world';
import { captureGeneral, handleGeneralDeath } from '../src/core/politics';
import { runAI } from '../src/core/ai';
import { Battle } from '../src/core/battle';
import { autoBattle } from '../src/core/battleAI';
import { FACTIONS } from '../src/data/factions';
import { NEIGHBORS } from '../src/data/map';
import { SKILLS } from '../src/data/skills';
import { SAVE_VERSION } from '../src/core/types';
import { KV, autoSave, checksum, deserialize, readSlot, serialize, slotMeta, writeSlot } from '../src/core/save';
import { evalCond, startQuest } from '../src/core/quests';
import { buildDirectBattle, createStoryGame, listChapters, toBGeneral } from '../src/core/direct';
import { STORY_OF, SCENES, questDef } from '../src/data/quests';
import { resolveScene } from '../src/core/quests';

class MemKV implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const cityOfF = (s: ReturnType<typeof mkGame>, f: number) => ownerCities(s, f).find((c) => generalsInCity(s, c.id, f).length > 0)!;
const sbx = (s = mkGame(0, 0, 3), o: Partial<ReturnType<typeof defaultSandbox>> = {}) => { s.sandbox = { ...defaultSandbox(), ...o }; return s; };

describe('体验模式：开关与默认', () => {
  it('默认八项：六项打开（含新增“新加入的武将自动满级”），“敌方不主动进攻”“武将不阵亡”关闭', () => {
    const d = defaultSandbox();
    expect(SANDBOX_LABELS.length).toBe(8);
    expect(d.autoMax).toBe(true);
    for (const [k, , , def] of SANDBOX_LABELS) expect(d[k]).toBe(def);
    expect(d.noAttack).toBe(false);
    expect(d.noLoss).toBe(false);
  });
  it('正式游戏（无 sandbox）一切照旧：金钱不足照样失败', () => {
    const s = mkGame();
    const c = playerCity(s);
    setTreasury(s, 0);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    expect(cmdDevelop(s, c.id, g.id, 'farm').ok).toBe(false);
    expect(infRes(s, s.player)).toBe(false);
  });
  it('sandboxCopy 不改动原状态，且复制是深拷贝', () => {
    const s = mkGame();
    const before = JSON.stringify(s);
    const c = sandboxCopy(s);
    expect(JSON.stringify(s)).toBe(before);
    expect(s.sandbox).toBeUndefined();
    expect(c.sandbox!.on).toBe(true);
    c.cities[0]!.farm += 999;
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('体验模式：玩家一侧的便利', () => {
  it('资源无限：金钱为 0 也能开发、征兵、赏赐，数值不变、不为负也不是 NaN', () => {
    const s = sbx();
    const c = playerCity(s);
    setTreasury(s, 0); c.food = 0; c.reserve = 0;
    const gens = generalsInCity(s, c.id, s.player);
    expect(cmdDevelop(s, c.id, gens[0]!.id, 'commerce').ok).toBe(true);
    expect(cmdRecruit(s, c.id, gens[1] ? gens[1].id : gens[0]!.id).ok).toBe(true);
    expect(treasury(s)).toBe(0);
    expect(c.food).toBe(0);
    expect(cmdReward(s, c.id, gens[0]!.id, { gold: COST.reward }).ok || gens[0]!.loyalty >= 100).toBe(true);
    for (const k of ['food', 'reserve', 'pop'] as const) expect(Number.isFinite(c[k]) && c[k] >= 0).toBe(true);
    expect(Number.isFinite(treasury(s)) && treasury(s) >= 0).toBe(true);
  });
  it('预备兵无限：编成可超出城中预备兵', () => {
    const s = sbx();
    const c = playerCity(s);
    c.reserve = 0;
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.troops = 0;
    expect(cmdAssign(s, c.id, g.id, g.unit, troopCap(s, g), g.formation).ok).toBe(true);
    expect(g.troops).toBe(troopCap(s, g));
    expect(c.reserve).toBe(0);
  });
  it('只对玩家生效：敌方城池仍需要钱', () => {
    const s = sbx();
    const foe = cityOfF(s, 1);
    setTreasury(s, 0, 1);
    const g = generalsInCity(s, foe.id, 1)[0]!;
    expect(cmdDevelop(s, foe.id, g.id, 'farm').ok).toBe(false);
  });
  it('月结：无限资源时不扣军饷军粮，也不逃兵', () => {
    const s = sbx();
    const c = playerCity(s);
    s.month = 3;
    setTreasury(s, 0); c.food = 0; c.commerce = 0; c.pop = 0;
    const before = c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0);
    processMonth(s);
    expect(c.food).toBe(0);
    expect(c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0)).toBe(before);
  });
  it('出征不扣粮，也不要求有粮；关闭开关后恢复限制', () => {
    const s = sbx();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    const to = ownerCities(s, s.player).find((x) => x.id !== c.id) ?? s.cities[NEIGHBORS[c.id]![0]!]!;
    c.food = 0;
    expect(dispatchArmy(s, c.id, [g.id], to.id).ok).toBe(true);
    const s2 = sbx(mkGame(0, 0, 3), { infRes: false });
    const c2 = playerCity(s2);
    c2.food = 0;
    const g2 = generalsInCity(s2, c2.id, s2.player)[0]!;
    g2.troops = 800;
    expect(dispatchArmy(s2, c2.id, [g2.id], NEIGHBORS[c2.id]![0]!).ok).toBe(false);
  });
  it('行动不限：同一名武将可连续下达多条内政命令', () => {
    const s = sbx();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    for (let i = 0; i < 4; i++) expect(cmdDevelop(s, c.id, g.id, i % 2 ? 'farm' : 'commerce').ok).toBe(true);
    expect(g.acted).toBe(false);
    const n = mkGame();
    const cn = playerCity(n);
    const gn = generalsInCity(n, cn.id, n.player)[0]!;
    expect(cmdDevelop(n, cn.id, gn.id, 'farm').ok).toBe(true);
    expect(cmdDevelop(n, cn.id, gn.id, 'farm').ok).toBe(false);
  });
  it('设施立即建成、免费；学技能不受等级与费用限制', () => {
    const s = sbx();
    const c = playerCity(s);
    setTreasury(s, 0);
    c.fac.stable = 0;
    expect(cmdBuild(s, c.id, 'stable').ok).toBe(true);
    expect(c.fac.stable).toBe(1);
    expect(c.building).toBeNull();
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.lv = 1; g.skills = [];
    const hard = SKILLS.reduce((a, b) => (b.req.lv > a.req.lv ? b : a));
    expect(cmdLearn(s, g.id, hard.id).ok).toBe(true);
    expect(g.skills).toContain(hard.id);
    const s2 = sbx(mkGame(0, 0, 3), { instant: false, infRes: false });
    const c2 = playerCity(s2);
    setTreasury(s2, 0);
    expect(cmdBuild(s2, c2.id, 'forge').ok).toBe(false);
  });
  it('行军加速：我方 4 倍，敌方不变', () => {
    const s = sbx();
    const c = playerCity(s);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    g.troops = Math.max(g.troops, 500);
    const a = dispatchArmy(s, c.id, [g.id], NEIGHBORS[c.id]![0]!).army!;
    const base = mkGame(0, 0, 3);
    const c0 = playerCity(base);
    const g0 = generalsInCity(base, c0.id, base.player)[0]!;
    g0.troops = Math.max(g0.troops, 500);
    const a0 = dispatchArmy(base, c0.id, [g0.id], NEIGHBORS[c0.id]![0]!).army!;
    expect(armySpeed(s, a)).toBeCloseTo(armySpeed(base, a0) * 4, 5);
    const foe = cityOfF(s, 1);
    const fg = generalsInCity(s, foe.id, 1)[0]!;
    fg.troops = 500;
    const fa = dispatchArmy(s, foe.id, [fg.id], NEIGHBORS[foe.id]![0]!).army!;
    expect(fastMarchFor(s, fa.faction)).toBe(false);
  });
  it('战斗：我方技力无限、技能无冷却；敌方不享受', () => {
    const mk = (free: boolean) => {
      const s = mkGame(0, 0, 3);
      const me = generalsInCity(s, playerCity(s).id, s.player).slice(0, 2);
      const foe = generalsInCity(s, cityOfF(s, 1).id, 1).slice(0, 2);
      const bg = (g: typeof me[0]) => ({ id: g.id, name: g.name, wu: g.wu, zhi: g.zhi, lv: g.lv, maxHp: g.maxHp, maxMp: g.maxMp, unit: g.unit, troops: 800, formation: 0, skills: [...g.skills], spdBonus: 0 });
      return new Battle({ seed: 5, kind: 'field', terrain: 'plain', title: 't', freeSkills: free, sides: [{ faction: 0, generals: me.map(bg), player: true }, { faction: 1, generals: foe.map(bg), player: false }] });
    };
    const b = mk(true);
    for (let i = 0; i < 200; i++) b.step(0.1);
    for (const g of b.groups.filter((x) => x.status === 'active' && x.side === 0)) { expect(g.mp).toBe(g.maxMp); expect(g.cds.every((c) => c === 0)).toBe(true); }
    const b2 = mk(false);
    for (let i = 0; i < 200; i++) b2.step(0.1);
    const act = b2.groups.filter((x) => x.status === 'active' && x.side === 0);
    expect(act.some((g) => g.mp < g.maxMp)).toBe(true);
  });
  it('敌方不主动进攻：关闭时会出兵，打开时不向我方出兵', () => {
    const trial = (noAttack: boolean) => {
      const s = mkGame(0, 0, 1);
      if (noAttack) sbx(s, { noAttack: true });
      const f = 1;
      let from = -1; let to = -1;
      for (const c of ownerCities(s, f)) for (const n of NEIGHBORS[c.id]!) if (s.cities[n]!.owner === s.player && generalsInCity(s, c.id, f).length >= 1) { from = c.id; to = n; }
      if (from < 0) return null;
      const target = s.cities[to]!;
      for (const g of generalsInCity(s, to, target.owner)) g.troops = 0;
      target.reserve = 0; target.wall = 50;
      for (const g of generalsInCity(s, from, f)) g.troops = 1500;
      s.cities[from]!.food = 30000;
      for (let i = 0; i < 6; i++) { runAI(s, f, { think: 1 }); for (const g of s.generals) g.acted = false; }
      return s.armies.some((a) => a.faction === f && a.kind === 'attack' && s.cities[a.path[a.path.length - 1]!]!.owner === s.player);
    };
    const off = trial(false);
    if (off === null) return; // 该开局无相邻的赤燧-玩家城池，则无从比较
    expect(off).toBe(true);
    expect(trial(true)).toBe(false);
  });
  it('我方武将不会阵亡或被俘；敌将照旧', () => {
    const s = sbx(mkGame(0, 0, 3), { noLoss: true });
    const mine = generalsInCity(s, playerCity(s).id, s.player)[0]!;
    captureGeneral(s, mine, 1, 5);
    expect(mine.status).toBe('active');
    handleGeneralDeath(s, mine, '寿终正寝');
    expect(mine.status).toBe('active');
    const foe = generalsInCity(s, cityOfF(s, 1).id, 1).find((g) => g.id !== s.factions[1]!.ruler)!;
    captureGeneral(s, foe, 0, playerCity(s).id);
    expect(foe.status).toBe('captive');
    const s2 = sbx(mkGame(0, 0, 3));
    const m2 = generalsInCity(s2, playerCity(s2).id, s2.player)[0]!;
    captureGeneral(s2, m2, 1, 5);
    expect(m2.status).toBe('captive');
  });
});

describe('体验模式：任务仍可判定', () => {
  it('依赖金钱/粮草/兵力总量的目标在无限资源下视为达成', () => {
    const s = sbx();
    setTreasury(s, 0); for (const c of ownerCities(s, s.player)) { c.food = 0; c.reserve = 0; }
    const q = startQuest(s, 'xs1', {});
    expect(q).not.toBeNull();
    for (const t of ['gold', 'food', 'troops'] as const) {
      const v = evalCond(s, q!, { t, v: 999999, gain: true });
      expect(v.ok).toBe(true);
      expect(v.text).toContain('∞');
    }
    const s2 = mkGame(0, 0, 3);
    setTreasury(s2, 0);
    const q2 = startQuest(s2, 'xs1', {});
    expect(evalCond(s2, q2!, { t: 'gold', v: 999999 }).ok).toBe(false);
  });
});

describe('体验模式：与正式存档隔离', () => {
  it('体验局只能存入体验存档位，正式局不能存入体验位', () => {
    const kv = new MemKV();
    const s = mkGame();
    const sb = sandboxCopy(s);
    expect(writeSlot(kv, '1', sb).ok).toBe(false);
    expect(writeSlot(kv, 'x1', s).ok).toBe(false);
    expect(writeSlot(kv, 'x1', sb).ok).toBe(true);
    expect(writeSlot(kv, '1', s).ok).toBe(true);
    expect(slotMeta(kv, 'x1')!.meta!.sandbox).toBe(true);
    expect(slotMeta(kv, '1')!.meta!.sandbox).toBe(false);
  });
  it('自动存档：体验局写体验自动位，不动正式的自动存档；临时局不写', () => {
    const kv = new MemKV();
    const s = mkGame();
    autoSave(kv, s);
    const formal = kv.getItem('rongce.save.auto')!;
    const sb = sandboxCopy(s);
    autoSave(kv, sb);
    expect(kv.getItem('rongce.save.auto')).toBe(formal);
    expect(kv.getItem('rongce.save.xauto')).not.toBeNull();
    kv.removeItem('rongce.save.xauto');
    const tmp = sandboxCopy(s, { temp: true });
    autoSave(kv, tmp);
    expect(kv.getItem('rongce.save.xauto')).toBeNull();
  });
  it('存档往返保留体验设置；旧版本（v2）存档可读，视为正式游戏', () => {
    const s = sandboxCopy(mkGame(), { noLoss: true });
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.state.sandbox!.noLoss).toBe(true); expect(r.state.sandbox!.on).toBe(true); }
    const old = JSON.parse(serialize(mkGame()));
    asOldFormat(old);
    old.version = 2;
    old.state.version = 2;
    old.checksum = checksum(old.state);
    const r2 = deserialize(JSON.stringify(old));
    expect(r2.ok).toBe(true);
    if (r2.ok) { expect(r2.state.sandbox).toBeUndefined(); expect(r2.state.version).toBe(SAVE_VERSION); }
    void readSlot;
  });
});

describe('直接体验', () => {
  const unit = (gen: number) => ({ gen, unit: 0, formation: 0, troops: 1500 });
  it('直接开战：野战与攻城都能成局并打出结果', () => {
    for (const kind of ['field', 'siege'] as const) {
      const r = buildDirectBattle({ kind, terrain: 'forest', factionA: 0, factionB: 1, a: [unit(0), unit(16)], b: [unit(1), unit(17)], wall: 300, defenderSide: 1, freeSkills: true });
      expect(typeof r).not.toBe('string');
      if (typeof r === 'string') return;
      expect(r.freeSkills).toBe(true);
      if (kind === 'siege') expect(r.siege!.wall).toBe(300);
      const res = autoBattle(new Battle(r), FACTIONS[0]!.personality, FACTIONS[1]!.personality, 0.2);
      expect([0, 1]).toContain(res.winner);
    }
  });
  it('直接开战：非法输入给出提示（空阵、重复武将、超员）', () => {
    expect(typeof buildDirectBattle({ kind: 'field', terrain: 'plain', factionA: 0, factionB: 1, a: [], b: [unit(1)] })).toBe('string');
    expect(typeof buildDirectBattle({ kind: 'field', terrain: 'plain', factionA: 0, factionB: 1, a: [unit(1)], b: [unit(1)] })).toBe('string');
    expect(typeof buildDirectBattle({ kind: 'field', terrain: 'plain', factionA: 0, factionB: 1, a: Array.from({ length: 8 }, (_, i) => unit(i)), b: [unit(20)] })).toBe('string');
  });
  it('直接进剧情：十个势力的每一章都能铺好前提并进入（场景可演、任务可启）', () => {
    for (const f of Object.keys(STORY_OF).map(Number)) {
      const chapters = listChapters(f);
      expect(chapters.length).toBeGreaterThanOrEqual(4);
      for (const ch of chapters) {
        const s = createStoryGame(f, ch.id);
        expect(typeof s).not.toBe('string');
        if (typeof s === 'string') continue;
        expect(s.sandbox!.temp).toBe(true);
        expect(s.player).toBe(f);
        if (ch.scene) {
          expect(s.pendingScenes[0]!.id).toBe(ch.scene);
          expect(resolveScene(s, ch.scene, {})).not.toBeNull();
          expect(SCENES[ch.scene]).toBeTruthy();
        }
        if (ch.quest) expect(s.quests.some((q) => q.def === ch.quest && q.status === 'active')).toBe(true);
        if (ch.quest) expect(questDef(ch.quest)).toBeTruthy();
      }
    }
    expect(typeof createStoryGame(2, 'nope')).toBe('string');
  });
  it('直接进剧情：后面章节的前提标记按默认分支铺好', () => {
    const list = listChapters(5);
    const ch3 = list.find((c) => c.id === 'bc4')!;
    const s = createStoryGame(5, ch3.id) as ReturnType<typeof mkGame>;
    expect(s.story.started).toBe(1);
    expect(s.story.bc2).toBe(1);
    expect(s.story.bc3).toBeGreaterThan(0);
  });
});

import { fastMarch } from '../src/core/sandbox';
const fastMarchFor = (s: ReturnType<typeof mkGame>, f: number) => fastMarch(s, f);


describe('体验模式：一键满级与补兵、补忠诚', () => {
  const lvlKeys = (g: ReturnType<typeof mkGame>['generals'][0]) => ({ lv: g.lv, exp: g.exp, wu: g.wu, zhi: g.zhi, maxHp: g.maxHp, maxMp: g.maxMp, wuF: g.wuF, zhiF: g.zhiF });
  it('一键满级与逐级升上去的结果完全一致（属性成长、体力技力、统兵上限）', () => {
    for (const gid of [0, 11, 16, 45, 90]) {
      const a = sbx(mkGame(0, 0, 3));
      const b = mkGame(0, 0, 3);
      for (const s of [a, b]) { const g = s.generals[gid]!; g.status = 'active'; g.faction = s.player; g.loc = playerCity(s).id; g.exp = 17; }
      expect(cmdMaxLevel(a, gid).ok).toBe(true);
      const g = b.generals[gid]!;
      while (g.lv < MAX_LEVEL) gainExp(b, g, expNeed(g.lv) - g.exp, true);
      expect(lvlKeys(a.generals[gid]!)).toEqual(lvlKeys(g));
      expect(troopCap(a, a.generals[gid]!)).toBe(troopCap(b, g));
      expect(a.generals[gid]!.lv).toBe(MAX_LEVEL);
    }
  });
  it('不占行动次数；已满级再点被拒；行军途中的武将也能升', () => {
    const s = sbx(mkGame(0, 0, 3), { infActions: false });
    const c = playerCity(s);
    const gens = generalsInCity(s, c.id, s.player);
    const g = gens[0]!;
    g.acted = false;
    expect(cmdMaxLevel(s, g.id).ok).toBe(true);
    expect(g.acted).toBe(false);
    expect(cmdMaxLevel(s, g.id).ok).toBe(false);
    const m = gens[1]!;
    m.troops = Math.max(m.troops, 300);
    expect(dispatchArmy(s, c.id, [m.id], NEIGHBORS[c.id]![0]!).ok).toBe(true);
    expect(m.armyId).toBeGreaterThanOrEqual(0);
    const r = cmdMaxLevelAll(s);
    expect(r.ok).toBe(true);
    expect(m.lv).toBe(MAX_LEVEL);
    expect(r.msg).toMatch(/\d+ 人升到 30 级/);
    expect(cmdMaxLevelAll(s).msg).toContain('都已满级');
  });
  it('只对我方在帐武将生效：敌方、被俘、在野的不受影响；本城版只升本城', () => {
    const s = sbx(mkGame(0, 0, 3));
    const foe = generalsInCity(s, cityOfF(s, 1).id, 1)[0]!;
    const foeLv = foe.lv;
    const cap = s.generals.find((g) => g.status === 'active' && g.faction >= 2 && !s.factions.some((f) => f.ruler === g.id))!;
    captureGeneral(s, cap, s.player, playerCity(s).id);
    const capLv = cap.lv;
    const free = s.generals.find((g) => g.status === 'free' || g.status === 'hidden')!;
    const freeLv = free.lv;
    const home = playerCity(s);
    const other = ownerCities(s, s.player).find((c) => c.id !== home.id && generalsInCity(s, c.id, s.player).length > 0);
    const otherLv = other ? generalsInCity(s, other.id, s.player).map((g) => g.lv) : [];
    cmdMaxLevelAll(s, home.id);
    expect(generalsInCity(s, home.id, s.player).every((g) => g.lv === MAX_LEVEL)).toBe(true);
    if (other) expect(generalsInCity(s, other.id, s.player).map((g) => g.lv)).toEqual(otherLv);
    cmdMaxLevelAll(s);
    expect(foe.lv).toBe(foeLv);
    expect(cap.lv).toBe(capLv);
    expect(free.lv).toBe(freeLv);
    expect(cmdMaxLevel(s, foe.id).ok).toBe(false);
    expect(cmdMaxLevel(s, cap.id).ok).toBe(false);
  });
  it('正式局没有入口，核心函数也拒绝，状态不变', () => {
    const s = mkGame(0, 0, 3);
    const before = JSON.stringify(s);
    const g = generalsInCity(s, playerCity(s).id, s.player)[0]!;
    for (const r of [cmdMaxLevel(s, g.id), cmdMaxLevelAll(s), cmdMaxLevelAll(s, playerCity(s).id), cmdFillTroops(s), cmdFillLoyalty(s)]) { expect(r.ok).toBe(false); expect(r.msg).toContain('体验模式'); }
    expect(JSON.stringify(s)).toBe(before);
    expect(anyBelowMax(s)).toBe(true); // 仅供界面判断；正式局界面不渲染按钮
  });
  it('全国兵力补满按新的统兵上限补足，兵种阵形不变；全国忠诚补满；敌方不受影响', () => {
    const s = sbx(mkGame(0, 0, 3));
    const gens = s.generals.filter((g) => g.status === 'active' && g.faction === s.player);
    const kinds = gens.map((g) => [g.unit, g.formation]);
    const foe = generalsInCity(s, cityOfF(s, 1).id, 1)[0]!;
    const foeT = foe.troops; const foeL = foe.loyalty;
    for (const g of gens) g.loyalty = 40;
    cmdMaxLevelAll(s);
    const r = cmdFillTroops(s);
    expect(r.ok).toBe(true);
    for (const g of gens) expect(g.troops).toBe(troopCap(s, g));
    expect(gens.map((g) => [g.unit, g.formation])).toEqual(kinds);
    expect(foe.troops).toBe(foeT);
    expect(cmdFillTroops(s).msg).toContain('都已补满');
    expect(cmdFillLoyalty(s).ok).toBe(true);
    expect(gens.every((g) => g.loyalty === 100)).toBe(true);
    expect(foe.loyalty).toBe(foeL);
  });
  it('新加入的武将自动满级（开关默认开）；关掉后不升；正式局不升', () => {
    const join = (s: ReturnType<typeof mkGame>) => { const t = s.generals.find((g) => g.status === 'free' || g.status === 'hidden')!; t.lv = 3; joinFaction(s, t, s.player, playerCity(s).id); return t; };
    expect(join(sbx(mkGame(0, 0, 3))).lv).toBe(MAX_LEVEL);
    expect(join(sbx(mkGame(0, 0, 3), { autoMax: false })).lv).toBe(3);
    expect(join(mkGame(0, 0, 3)).lv).toBe(3);
    const old = sbx(mkGame(0, 0, 3)); delete (old.sandbox as { autoMax?: boolean }).autoMax; // 旧的体验存档没有此字段，视为开启
    expect(join(old).lv).toBe(MAX_LEVEL);
  });
  it('依赖等级的目标、志向正常触发，志向与奖励只发一次', () => {
    const s = sbx(mkGame(0, 2, 1));
    const q = startQuest(s, 'xs1', {});
    expect(q).not.toBeNull();
    const g = mineOf(s)[0]!;
    g.lv = 2;
    expect(evalCond(s, q!, { t: 'level', gen: g.id, v: MAX_LEVEL }).ok).toBe(false);
    cmdMaxLevel(s, g.id);
    expect(evalCond(s, q!, { t: 'level', gen: g.id, v: MAX_LEVEL }).ok).toBe(true);
    const sk0 = g.skills.length;
    checkAmbitions(s); checkAmbitions(s); checkAmbitions(s);
    const sk1 = g.skills.length;
    const lines = s.log.filter((l) => l.text.includes(`${g.name}的志向达成`)).length;
    expect(lines).toBeLessThanOrEqual(1);
    checkAmbitions(s);
    expect(g.skills.length).toBe(sk1);
    expect(sk1).toBeGreaterThanOrEqual(sk0);
  });
  it('满级后的存档往返无损', () => {
    const s = sbx(mkGame(0, 0, 3));
    cmdMaxLevelAll(s);
    cmdFillTroops(s);
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(JSON.stringify(r.state)).toBe(JSON.stringify(s)); expect(r.state.generals.filter((g) => g.faction === 0 && g.status === 'active').every((g) => g.lv === MAX_LEVEL)).toBe(true); }
  });
  it('直接开战：武将等级可选，默认满级，与逐级升级的属性一致', () => {
    const u = { gen: 45, unit: 0, formation: 0, troops: 1000 };
    const full = toBGeneral(u);
    expect(full.lv).toBe(MAX_LEVEL);
    const d = GENERALS[45]!;
    const s = mkGame();
    const g = s.generals[45]!;
    while (g.lv < MAX_LEVEL) gainExp(s, g, expNeed(g.lv) - g.exp, true);
    expect([full.wu, full.zhi, full.maxHp, full.maxMp]).toEqual([g.wu, g.zhi, g.maxHp, g.maxMp]);
    const low = toBGeneral({ ...u, lv: d.lv });
    expect(low.lv).toBe(d.lv);
    expect(low.wu).toBe(d.wu);
    expect(toBGeneral({ ...u, lv: 12 }).lv).toBe(12);
  });
});

const mineOf = (s: ReturnType<typeof mkGame>) => s.generals.filter((g) => g.status === 'active' && g.faction === s.player);
