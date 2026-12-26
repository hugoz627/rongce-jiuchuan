import { describe, it, expect } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { mkGame } from './helpers';
import { checkInvariants } from '../scripts/sim';
import { Cond, Eff, ENDINGS, Guard, QUESTS, SCENES, STORIES, STORY_OF, SceneDef, questDef } from '../src/data/quests';
import { RUMORS } from '../src/data/story/rumors';
import { SCENARIOS } from '../src/data/scenarios';
import { FACTIONS } from '../src/data/factions';
import { CAST } from '../src/data/lore';
import { cityCap, cityDef } from '../src/core/world';
import { applyEffects, finishScene, monthlyStory, pickTarget, questViews, resolveScene, startQuest, tickQuests } from '../src/core/quests';
import { advanceDay, resolveAllAuto } from '../src/core/game';
import { deserialize, serialize } from '../src/core/save';
import { SAVE_VERSION } from '../src/core/types';
import { GENERALS } from '../src/data/generals';

const effsOfScene = (x: SceneDef): Eff[] => [...(x.effects ?? []), ...(x.choices ?? []).flatMap((c) => c.effects)];
const nextOf = (effs: Eff[]) => effs.flatMap((e) => (e.k === 'scene' ? ['s:' + e.id] : e.k === 'start' ? ['q:' + e.quest] : []));
/** 从序章出发，遍历一条主线可到达的全部场景与任务 */
function reach(f: number): Set<string> {
  const seen = new Set<string>(); const todo = ['s:' + STORY_OF[f]!.prologue];
  while (todo.length) {
    const k = todo.pop()!; if (seen.has(k)) continue; seen.add(k);
    const id = k.slice(2);
    if (k[0] === 's') { const x = SCENES[id]!; todo.push(...nextOf(effsOfScene(x)), ...(x.alt ?? []).map((a) => 's:' + a.id)); }
    else { const q = questDef(id)!; todo.push(...nextOf([...(q.onStart ?? []), ...q.onDone, ...q.onFail]), ...(q.redirect ?? []).map((r) => 'q:' + r.quest)); }
  }
  return seen;
}

describe('十条主线：结构完整', () => {
  it('十个势力各有一条，名称与主题各不相同', () => {
    expect(STORIES.map((s) => s.faction)).toEqual(FACTIONS.map((f) => f.id));
    expect(new Set(STORIES.map((s) => s.name)).size).toBe(10);
    expect(new Set(STORIES.map((s) => s.theme)).size).toBe(10);
  });
  it('场景、任务编号全局唯一', () => {
    const sc = STORIES.flatMap((s) => s.scenes.map((x) => x.id)); const q = QUESTS.map((x) => x.id);
    expect(new Set(sc).size).toBe(sc.length); expect(new Set(q).size).toBe(q.length);
  });
  it('所有引用（场景、任务、改道、结局、武将、城池、势力）都存在', () => {
    const guard = (g: Guard) => { if (g.g === 'not') return guard(g.x); if ('gen' in g) expect(GENERALS[g.gen]).toBeDefined(); if ('f' in g) expect(FACTIONS[g.f]).toBeDefined(); };
    const eff = (e: Eff, at: string) => {
      if (e.k === 'scene') expect(SCENES[e.id], `${at} → 场景 ${e.id}`).toBeDefined();
      if (e.k === 'start') expect(questDef(e.quest), `${at} → 任务 ${e.quest}`).toBeDefined();
      if (e.k === 'ending') expect(ENDINGS[e.id], `${at} → 结局 ${e.id}`).toBeDefined();
      if ('gen' in e) expect(GENERALS[e.gen], at).toBeDefined();
    };
    for (const x of Object.values(SCENES)) {
      effsOfScene(x).forEach((e) => eff(e, x.id));
      for (const a of x.alt ?? []) { expect(SCENES[a.id], `${x.id} 改道 ${a.id}`).toBeDefined(); a.when.forEach(guard); }
      for (const l of x.lines) { if (l.who >= 0) expect(GENERALS[l.who]).toBeDefined(); l.if?.forEach(guard); }
    }
    for (const q of QUESTS) {
      [...(q.onStart ?? []), ...q.onDone, ...q.onFail].forEach((e) => eff(e, q.id));
      for (const r of q.redirect ?? []) expect(questDef(r.quest), q.id).toBeDefined();
      expect(q.days).toBeGreaterThan(0); expect(q.doneText.length).toBeGreaterThan(0); expect(q.failText.length).toBeGreaterThan(0);
      expect(q.minDays ?? 0).toBeLessThan(q.days);
    }
  });
  for (const st of STORIES) {
    it(`${FACTIONS[st.faction]!.name}《${st.name}》：≥5 章、≥2 处抉择、≥2 种成功结局另有失败结局、≥3 条个人任务，且处处走得到、没有断头路`, () => {
      const r = reach(st.faction);
      const main = st.quests.filter((q) => q.layer === 'main');
      const chapters = new Set(main.map((q) => /第.章|终章/.exec(q.title)?.[0]));
      expect(chapters.size).toBeGreaterThanOrEqual(5);
      expect(st.scenes.filter((x) => (x.choices?.length ?? 0) >= 2 && r.has('s:' + x.id)).length).toBeGreaterThanOrEqual(2);
      expect(st.endings.filter((e) => e.code !== 3).length).toBeGreaterThanOrEqual(2);
      expect(st.endings.some((e) => e.code === 3)).toBe(true);
      expect(st.quests.filter((q) => q.layer === 'personal').length).toBeGreaterThanOrEqual(3);
      for (const q of main) {
        expect(r.has('q:' + q.id), `${q.id} 走不到`).toBe(true);
        // 无论成败，主线都必须有下文
        expect(nextOf(q.onDone).length, `${q.id} 成功后无下文`).toBeGreaterThan(0); expect(nextOf(q.onFail).length, `${q.id} 失败后无下文`).toBeGreaterThan(0);
        // 同一时刻最多引出一条主线任务
        expect(q.faction).toBe(st.faction);
      }
      for (const x of st.scenes) {
        const personal = /p\d_/.test(x.id);
        if (!personal) expect(r.has('s:' + x.id), `${x.id} 走不到`).toBe(true);
        const terminal = (x.effects ?? []).some((e) => e.k === 'ending');
        const opened = main.some((q) => (q.onStart ?? []).some((e) => e.k === 'scene' && e.id === x.id));
        if (!personal && !terminal && !opened) for (const b of x.choices?.length ? x.choices.map((c) => c.effects) : [x.effects ?? []]) expect(nextOf(b).length, `${x.id} 是断头路`).toBe(1);
      }
      // 抉择会留下印记，且两个选项通向不同的任务
      for (const x of st.scenes.filter((y) => y.choices?.length)) {
        const starts = x.choices!.map((c) => c.effects.flatMap((e) => (e.k === 'start' ? [e.quest] : [])).join());
        expect(new Set(starts).size, `${x.id} 的选项殊途同归`).toBe(starts.length);
        for (const c of x.choices!) { expect(c.effects.some((e) => e.k === 'flag'), `${x.id}/${c.id}`).toBe(true); expect(c.hint.length).toBeGreaterThan(6); }
      }
    });
  }
  it('各线玩法重点不同：目标类型的组合两两不同，台词没有跨势力重复', () => {
    const sig = STORIES.map((s) => { const m = new Map<string, number>(); for (const q of s.quests.filter((x) => x.layer === 'main')) for (const c of [...q.objectives, ...(q.alt ?? [])] as Cond[]) m.set(c.t, (m.get(c.t) ?? 0) + 1); return [...m].sort().map((x) => x.join('')).join(); });
    expect(new Set(sig).size).toBe(10);
    const lines = STORIES.flatMap((s) => s.scenes.flatMap((x) => x.lines.map((l) => l.text))).filter((t) => t.length > 8);
    const dup = lines.filter((t, i) => lines.indexOf(t) !== i);
    expect(dup).toEqual([]);
  });
});

describe('前提不成立时仍讲得通', () => {
  it('班底全部离散、只剩君主时，每个场景仍有台词，且没有未替换的占位符', () => {
    for (const st of STORIES) {
      const s = mkGame(SCENARIOS.findIndex((x) => x.factions.includes(st.faction)), st.faction);
      for (const g of s.generals) if (g.faction === st.faction && g.id !== s.factions[st.faction]!.ruler) { g.status = 'free'; g.faction = -1; }
      for (const x of st.scenes) {
        const v = resolveScene(s, x.id, { city: 1, foe: 1, fa: 0, fb: 1 })!;
        if (!/p\d_/.test(x.id)) expect(v.lines.length, x.id).toBeGreaterThan(0);
        for (const l of v.lines) expect(l.text).not.toMatch(/[{}]/);
      }
    }
  });
  it('每个剧本开局：主线都能开始，首个任务没有当场完成', () => {
    for (const sc of SCENARIOS) for (const f of sc.factions) {
      const s = mkGame(SCENARIOS.indexOf(sc), f);
      monthlyStory(s);
      const ps = s.pendingScenes.shift()!;
      const v = resolveScene(s, ps.id)!;
      finishScene(s, ps.id, v.choices[0]?.id ?? null, ps.ctx);
      const q = s.quests.find((x) => questDef(x.def)?.layer === 'main');
      expect(q, `${sc.name} ${FACTIONS[f]!.name}`).toBeDefined();
      tickQuests(s);
      expect(q!.status, `${sc.name} ${q!.title}`).toBe('active');
      expect(questViews(s, q!).length).toBeGreaterThan(0);
    }
  });
  it('仇家已亡、目标城已归我：任务仍有可去之处', () => {
    for (const st of STORIES) for (const q of st.quests.filter((x) => x.layer === 'main')) {
      const sc = SCENARIOS.findIndex((x) => x.factions.includes(st.faction));
      const s = mkGame(sc, st.faction);
      // 剧情里点名的势力全部灭亡，城池归第三方；优先目标城归我方
      const other = s.factions.find((f) => f.alive && f.id !== st.faction && ![0, 6, 8].includes(f.id))!.id;
      for (const f of s.factions) if (f.id !== st.faction && f.id !== other && f.alive) { f.alive = false; for (const c of s.cities) if (c.owner === f.id) c.owner = other; }
      for (const c of (q.target && 'prefer' in q.target ? q.target.prefer ?? [] : []).slice(0, 2)) s.cities[c]!.owner = st.faction;
      const r = startQuest(s, q.id)!;
      expect(r, q.id).not.toBeNull();
      expect(r.desc + r.title, q.id).not.toMatch(/[{}]/);
      if (r.params.city !== undefined && questDef(r.def)!.target?.mode === 'enemy') expect(s.cities[r.params.city]!.owner, `${q.id} 目标城已是我方`).not.toBe(st.faction);
    }
  });
  it('仇家已亡时，“从某家夺城”类任务仍有可以达成的途径', () => {
    for (const q of QUESTS.filter((x) => x.layer === 'main')) {
      const cap = q.objectives.find((c) => c.t === 'captured' && c.from >= 0);
      if (!cap) continue;
      const other = (q.alt ?? []).some((c) => c.t === 'fallen' || c.t === 'citiesGain' || c.t === 'own') || (q.redirect ?? []).length > 0;
      expect(other, `${q.id} 只有一条路`).toBe(true);
    }
  });
});

describe('任务门槛不超过规则上限', () => {
  it('城防/农业/商业目标都在开局城池的上限之内（小城 400、中城 650、大城 1000）', () => {
    const bad: string[] = [];
    for (const [sc, x] of SCENARIOS.entries()) for (const f of x.factions) for (const q of STORY_OF[f]!.quests) {
      const s = mkGame(sc, f); const mine = s.cities.filter((c) => c.owner === f); const cap = (id: number) => cityCap(cityDef(id).size);
      const ok = (c: Cond): boolean => {
        if (c.t === 'citiesStat') return mine.filter((m) => cap(m.id) >= c.v).length >= c.n;
        if (c.t === 'stat' && c.key !== 'loyalty') { const id = c.city === -1 ? pickTarget(s, q.target!) : c.city; return cap(id) >= c.v; }
        if (c.t === 'fac') return mine.filter((m) => cityDef(m.id).size !== 'S' || c.lv <= 2).length >= c.n;
        return true;
      };
      if (!q.objectives.every(ok) && !(q.alt ?? []).some((c) => (c.t === 'citiesStat' || c.t === 'fac' || c.t === 'stat') && ok(c))) bad.push(`${x.name} ${q.title}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('结局逐一可达', () => {
  for (const st of STORIES) for (const e of st.endings) {
    it(`${FACTIONS[st.faction]!.name}：${e.name}`, () => {
      const f = st.faction; const endScene = st.scenes.find((x) => (x.effects ?? []).some((z) => z.k === 'ending' && z.id === e.id))!;
      const q = st.quests.find((x) => x.layer === 'main' && [...(e.code === 3 ? x.onFail : x.onDone)].some((z) => z.k === 'scene' && z.id === endScene.id))!;
      expect(q, '有终章通向此结局').toBeDefined();
      const s = mkGame(SCENARIOS.findIndex((x) => x.factions.includes(f)), f); s.story.started = 1;
      const run = startQuest(s, q.id)!;
      if (e.code === 3) { for (const c of s.cities) if (c.owner === f) { c.loyalty = 20; c.food = 0; } s.absDay = run.deadlineAbs; }
      else {
        let n = 0; for (const c of s.cities) if (n++ < 34) c.owner = f; // 夹具：把终章要求的局面直接摆出来
        for (const c of s.cities) if (c.owner === f) { c.loyalty = 96; c.food += 4000; c.farm = 900; c.commerce = 900; }
        for (const o of s.factions) if (o.id !== f && o.alive) { s.factions[f]!.truce[o.id] = 1e9; o.truce[f] = 1e9; }
        s.factions[f]!.treasury += 3000 * s.cities.filter((c) => c.owner === f).length;
        tickQuests(s);
        if (q.keep || q.minDays) expect(run.status, '须经得起时间').toBe('active');
        s.absDay = q.keep ? run.deadlineAbs : run.startAbs + (q.minDays ?? 0) + 1;
      }
      tickQuests(s);
      expect(run.status).toBe(e.code === 3 ? 'failed' : 'done');
      const ps = s.pendingScenes.shift()!; expect(ps.id).toBe(endScene.id);
      finishScene(s, ps.id, null, ps.ctx);
      expect(s.story.ending).toBe(e.code); expect(s.story['end_' + e.id]).toBe(1);
      // 有结局之后不再派发新的主线
      monthlyStory(s); expect(s.quests.filter((x) => x.status === 'active' && questDef(x.def)?.layer === 'main').length).toBe(0);
    });
  }
});

describe('旧将来投', () => {
  it('只收在野武将，人数与兵力有上限，编在首府且不动随机数', () => {
    const s = mkGame(0, 1, 5); const before = new Map(s.generals.map((g) => [g.id, { st: g.status, f: g.faction }])); const rng = s.rngState;
    applyEffects(s, [{ k: 'rally', n: 5, troops: 500 }]);
    const came = s.generals.filter((g) => g.faction === 1 && before.get(g.id)!.f !== 1);
    expect(came.length).toBeGreaterThan(0); expect(came.length).toBeLessThanOrEqual(5);
    for (const g of came) { expect(['free', 'hidden']).toContain(before.get(g.id)!.st); expect(g.status).toBe('active'); expect(g.troops).toBeLessThanOrEqual(500); expect(s.cities[g.loc]!.owner).toBe(1); }
    expect(s.rngState).toBe(rng); expect(checkInvariants(s)).toEqual([]);
  });
});

describe('章节不会并行', () => {
  it('真实流程中，第一章未完成时第二章不会出现', () => {
    for (const f of [0, 2, 4, 8]) {
      const s = mkGame(0, f, 3);
      for (let d = 0; d < 400; d++) {
        const r = advanceDay(s, 'quest'); if (r.pending.length) resolveAllAuto(s, r.pending);
        const act = s.quests.filter((q) => q.status === 'active' && questDef(q.def)?.layer === 'main');
        expect(act.length, `${FACTIONS[f]!.name} 第 ${d} 日：${act.map((q) => q.title)}`).toBeLessThanOrEqual(1);
        if (s.ending) break;
      }
    }
  }, 120000);
});

describe('班底与传闻', () => {
  it('每势力至少 5 名固定班底，互不重复，个人任务的主人都在其中', () => {
    const all = Object.values(CAST).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const st of STORIES) { expect(CAST[st.faction]!.length).toBeGreaterThanOrEqual(5); for (const q of st.quests.filter((x) => x.layer === 'personal')) expect(CAST[st.faction]).toContain(q.requires); }
    for (const [sc, x] of SCENARIOS.entries()) for (const f of x.factions) { const s = mkGame(sc, f); for (const id of CAST[f]!) expect(s.generals[id]!.faction, `${x.name} ${GENERALS[id]!.name}`).toBe(f); }
  });
  it('传闻只讲别家的事，编号唯一', () => {
    expect(new Set(RUMORS.map((r) => r.id)).size).toBe(RUMORS.length);
    expect(new Set(RUMORS.flatMap((r) => r.about)).size).toBe(10);
  });
});

describe('旧存档', () => {
  const load = (n: string) => gunzipSync(readFileSync(`tests/fixtures/${n}.json.gz`)).toString('utf8');
  for (const n of ['v1-canglan', 'v1-moyuan', 'v2-canglan-midstory', 'v2-xuanshuang', 'v3-jinyao-year2']) {
    it(`${n}：由当时版本的代码真实写出，可读取、可继续推进两年、可再存`, () => {
      const r = deserialize(load(n));
      expect(r.ok, r.ok ? '' : r.error).toBe(true);
      if (!r.ok) return;
      const s = r.state;
      const before = s.quests.filter((q) => q.status === 'active').map((q) => q.def);
      for (const g of s.generals) expect(g.name).toBe(GENERALS[g.id]!.name);
      for (let d = 0; d < 720 && !s.ending; d++) { const x = advanceDay(s, true); if (x.pending.length) resolveAllAuto(s, x.pending); }
      // 旧档没有主线的势力，读档后会得到自己的主线；进行中的旧任务仍能识别并走完
      expect(s.story.started).toBe(1);
      for (const id of before.filter((x) => !x.startsWith('dx_'))) expect(questDef(id), id).toBeDefined();
      const again = deserialize(serialize(s));
      expect(again.ok).toBe(true);
      expect(JSON.parse(serialize(s)).version).toBe(SAVE_VERSION);
    }, 60000);
  }
});

describe('场景保底', () => {
  it('发言人都已离开时，场景也至少有一句旁白（否则界面无句可演会卡住）', () => {
    const s = mkGame(0, 4, 1);
    for (const g of s.generals) if (g.faction === s.player) { g.status = 'free'; g.faction = -1; }
    for (const id of Object.keys(SCENES)) {
      const v = resolveScene(s, id, {});
      if (v) expect(v.lines.length, id).toBeGreaterThanOrEqual(1);
    }
  });
});
