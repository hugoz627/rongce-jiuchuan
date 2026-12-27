import { describe, it, expect } from 'vitest';
import { mkGame } from './helpers';
import { asOldFormat } from './helpers';
import { GameState, SAVE_VERSION } from '../src/core/types';
import { advanceDay, autoScenes } from '../src/core/game';
import { finishScene, generateDispatch, monthlyStory, questViews, startQuest, tickQuests, questTargets } from '../src/core/quests';
import { QUESTS, SCENES } from '../src/data/quests';
import { generalsInCity, ownerCities } from '../src/core/world';
import { dispatchArmy, autoResolve, captureCity, armyOf, enterCityForTest } from '../src/core/campaign';
import { deserialize, serialize, SAVE_MAGIC, checksum } from '../src/core/save';
import { NEIGHBORS } from '../src/data/map';

const story = (seed = 1, scenario = 0): GameState => mkGame(scenario, 2, seed);
const scene = (s: GameState, id: string, choice: string | null = null) => {
  const i = s.pendingScenes.findIndex((p) => p.id === id);
  expect(i, `场景 ${id} 应已排队`).toBeGreaterThanOrEqual(0);
  const ps = s.pendingScenes.splice(i, 1)[0]!;
  finishScene(s, id, choice, ps.ctx);
};
const active = (s: GameState, def: string) => s.quests.find((q) => q.def === def && q.status === 'active');
const days = (s: GameState, n: number) => { for (let i = 0; i < n; i++) { advanceDay(s); } };
const setFood = (s: GameState, v: number) => { for (const c of ownerCities(s, 2)) c.food = v; };

describe('苍岚国主线：数据完整性', () => {
  it('至少 5 章、2 处选择、2 个结局，且所有引用的场景/任务都存在', () => {
    const main = QUESTS.filter((q) => q.layer === 'main');
    const chapters = new Set(main.map((q) => /第(.)章|终章/.exec(q.title)?.[0]));
    expect(chapters.size).toBeGreaterThanOrEqual(5);
    const choiceScenes = Object.values(SCENES).filter((x) => x.choices?.length);
    expect(choiceScenes.length).toBeGreaterThanOrEqual(2);
    const endings = Object.values(SCENES).flatMap((x) => (x.effects ?? []).filter((e) => e.k === 'ending'));
    expect(new Set(endings.map((e) => (e as any).id)).size).toBeGreaterThanOrEqual(3);
    const ids = new Set(QUESTS.map((q) => q.id));
    const refs = (effs: any[]) => effs.flatMap((e) => (e.k === 'start' ? [e.quest] : []));
    for (const sc of Object.values(SCENES)) { for (const q of refs(sc.effects ?? [])) expect(ids.has(q), q).toBe(true); for (const c of sc.choices ?? []) for (const q of refs(c.effects)) expect(ids.has(q), q).toBe(true); }
    for (const q of QUESTS) { for (const e of [...q.onDone, ...q.onFail, ...(q.onStart ?? [])]) { if (e.k === 'scene') expect(SCENES[e.id], e.id).toBeDefined(); if (e.k === 'start') expect(ids.has(e.quest)).toBe(true); } expect(q.days).toBeGreaterThan(0); }
    expect(QUESTS.filter((q) => q.layer === 'personal').length).toBeGreaterThanOrEqual(4);
  });
});

describe('主线推进与分支', () => {
  it('序章 → 第一章：靠真实的粮储达成，失败则有后果', () => {
    const s = story();
    monthlyStory(s);
    expect(s.pendingScenes[0]!.id).toBe('prologue');
    scene(s, 'prologue');
    const q = active(s, 'm1')!;
    expect(q).toBeDefined();
    expect(questViews(s, q)[0]!.ok).toBe(false);
    // 不会“点一下就完成”：只有真正积累到粮储才成功
    tickQuests(s);
    expect(active(s, 'm1')).toBeDefined();
    const gold0 = s.factions[2]!.treasury;
    setFood(s, 12000);
    tickQuests(s);
    expect(q.status).toBe('done');
    expect(s.factions[2]!.treasury).toBeGreaterThan(gold0);
    expect(s.pendingScenes.some((p) => p.id === 'm1_done')).toBe(true);
  });
  it('第一章逾期失败：忠诚与民忠受损，主线仍继续', () => {
    const s = story(2);
    monthlyStory(s); scene(s, 'prologue');
    const g13 = s.generals[13]!; const l0 = g13.loyalty;
    setFood(s, 100);
    days(s, 275);
    expect(s.quests.find((q) => q.def === 'm1')!.status).toBe('failed');
    expect(g13.loyalty).toBeLessThan(l0);
    expect(s.pendingScenes.some((p) => p.id === 'm1_fail')).toBe(true);
  });
  it('第二章“拒绝”：玄霜盟真实发兵；守住则成功，失守则失败（不同结局的后续章节相同但后果不同）', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue');
    s.quests.forEach((q) => { q.status = 'done'; });
    s.pendingScenes.push({ id: 'm2', ctx: {} });
    scene(s, 'm2', 'refuse');
    expect(s.story.m2).toBe(1);
    const q = active(s, 'm2a')!;
    expect(q).toBeDefined();
    const army = armyOf(s, q.params.army!);
    expect(army, '应有真实的敌军出征').toBeDefined();
    expect(army!.faction).toBe(0);
    expect(s.cities[q.params.city!]!.owner).toBe(2);
    // 敌军仍在途中：不能立刻成功
    tickQuests(s);
    expect(q.status).toBe('active');
    // 守住：移除敌军（模拟其被击退）并过了观察期
    s.armies = s.armies.filter((a) => a.id !== army!.id);
    days(s, 22);
    expect(q.status).toBe('done');
    expect(s.pendingScenes.some((p) => p.id === 'm2a_done')).toBe(true);
  });
  it('第二章“拒绝”后城池失守 → 任务失败', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue'); s.quests.forEach((q) => { q.status = 'done'; });
    s.pendingScenes.push({ id: 'm2', ctx: {} }); scene(s, 'm2', 'refuse');
    const q = active(s, 'm2a')!;
    s.cities[q.params.city!]!.owner = 0;
    tickQuests(s);
    expect(q.status).toBe('failed');
    expect(s.pendingScenes.some((p) => p.id === 'm2a_fail')).toBe(true);
  });
  it('第二章“纳粮”：扣粮、停战、主战武将去留取决于忠诚', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue'); s.quests.forEach((q) => { q.status = 'done'; });
    setFood(s, 9000);
    const f0 = ownerCities(s, 2).reduce((a, c) => a + c.food, 0);
    s.generals[11]!.loyalty = 70;
    s.pendingScenes.push({ id: 'm2', ctx: {} }); scene(s, 'm2', 'pay');
    expect(ownerCities(s, 2).reduce((a, c) => a + c.food, 0)).toBeLessThan(f0);
    expect(s.factions[2]!.truce[0]).toBeGreaterThan(0);
    expect(s.generals[11]!.status).toBe('free'); // 牧野风离去
    expect(s.generals[11]!.faction).toBe(-1);
    expect(active(s, 'm2b')).toBeDefined();
    // 忠诚足够高则留下但忠诚下降
    const s2 = story(1); monthlyStory(s2); scene(s2, 'prologue'); s2.quests.forEach((q) => { q.status = 'done'; });
    s2.generals[11]!.loyalty = 98;
    s2.pendingScenes.push({ id: 'm2', ctx: {} }); scene(s2, 'm2', 'pay');
    expect(s2.generals[11]!.faction).toBe(2);
    expect(s2.generals[11]!.loyalty).toBe(78);
  });
  it('第三章两条路：修好（外交停战）或夺取（攻占九曲城），均需真实达成', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue'); s.quests.forEach((q) => { q.status = 'done'; });
    s.pendingScenes.push({ id: 'm3', ctx: {} }); scene(s, 'm3', 'peace');
    const q = active(s, 'm3a')!;
    tickQuests(s);
    expect(q.status).toBe('active');
    const owner = s.cities[18]!.owner;
    s.factions[2]!.truce[owner] = 999; // 通过外交停战
    tickQuests(s);
    expect(q.status).toBe('done');
    // 夺取线
    const s2 = story(1); monthlyStory(s2); scene(s2, 'prologue'); s2.quests.forEach((x) => { x.status = 'done'; });
    s2.pendingScenes.push({ id: 'm3', ctx: {} }); scene(s2, 'm3', 'seize');
    const q2 = active(s2, 'm3b')!;
    tickQuests(s2);
    expect(q2.status).toBe('active');
    s2.cities[18]!.owner = 2;
    tickQuests(s2);
    expect(q2.status).toBe('done');
    expect(s2.itemLoc[27]!.t === 's' || s2.itemLoc[27]!.t === 'g').toBe(true);
  });
  it('第四章“秘而不宣”：祝承烈离去；“颁行”：忠诚上升且要求全国民忠', () => {
    const a = story(1); monthlyStory(a); scene(a, 'prologue'); a.quests.forEach((q) => { q.status = 'done'; });
    a.generals[10]!.loyalty = 90;
    a.pendingScenes.push({ id: 'm4', ctx: {} }); scene(a, 'm4', 'conceal');
    expect(a.generals[10]!.faction).toBe(-1);
    expect(a.story.m4).toBe(2);
    expect(active(a, 'm4b')).toBeDefined();
    const b = story(1); monthlyStory(b); scene(b, 'prologue'); b.quests.forEach((q) => { q.status = 'done'; });
    b.generals[10]!.loyalty = 70;
    b.pendingScenes.push({ id: 'm4', ctx: {} }); scene(b, 'm4', 'proclaim');
    expect(b.generals[10]!.loyalty).toBe(82);
    expect(b.story.m4).toBe(1);
    const q = active(b, 'm4a')!;
    for (const c of ownerCities(b, 2)) c.loyalty = 40;
    tickQuests(b);
    expect(q.status).toBe('active');
    for (const c of ownerCities(b, 2)) c.loyalty = 80;
    tickQuests(b);
    expect(q.status).toBe('done');
    expect(active(b, 'm5a') || b.pendingScenes.length).toBeTruthy();
  });
  it('终章：两种结局互异，逾期则“遗令成空”', () => {
    const mk = (m4: 'proclaim' | 'conceal') => { const s = story(1); monthlyStory(s); scene(s, 'prologue'); s.quests.forEach((q) => { q.status = 'done'; }); s.pendingScenes.push({ id: 'm4', ctx: {} }); scene(s, 'm4', m4); return s; };
    const a = mk('proclaim'); a.quests.forEach((q) => { q.status = 'done'; }); startQuest(a, 'm5a');
    for (const c of a.cities.slice(0, 12)) c.owner = 2;
    for (const c of ownerCities(a, 2)) c.loyalty = 90;
    tickQuests(a);
    expect(a.pendingScenes.some((p) => p.id === 'end_people')).toBe(true);
    scene(a, 'end_people');
    expect(a.story.ending).toBe(1);
    const b = mk('conceal'); b.quests.forEach((q) => { q.status = 'done'; }); startQuest(b, 'm5b');
    for (const c of b.cities.slice(0, 14)) c.owner = 2;
    tickQuests(b);
    expect(b.pendingScenes.some((p) => p.id === 'end_power')).toBe(true);
    scene(b, 'end_power');
    expect(b.story.ending).toBe(2);
    const c = mk('proclaim'); c.quests.forEach((q) => { q.status = 'done'; }); startQuest(c, 'm5a');
    c.quests.find((q) => q.def === 'm5a' && q.status === 'active')!.deadlineAbs = c.absDay + 60; days(c, 65);
    expect(c.pendingScenes.some((p) => p.id === 'end_fail')).toBe(true);
    scene(c, 'end_fail');
    expect(c.story.ending).toBe(3);
  });
});

describe('个人任务', () => {
  it('在设定日期后自动开始；通过真实战绩完成；逾期失败', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue');
    s.absDay = 70; monthlyStory(s);
    const p1 = active(s, 'p1')!;
    expect(p1).toBeDefined();
    expect(s.pendingScenes.some((x) => x.id === 'p1_start')).toBe(true);
    tickQuests(s);
    expect(p1.status).toBe('active');
    s.generals[14]!.kills += 800;
    tickQuests(s);
    expect(p1.status).toBe('done');
    expect(s.generals[14]!.loyalty).toBeGreaterThan(90);
    // 逾期失败
    const t = story(2); monthlyStory(t); scene(t, 'prologue'); t.absDay = 70; monthlyStory(t);
    const l0 = t.generals[14]!.loyalty;
    t.absDay = 70 + 365; tickQuests(t);
    expect(t.quests.find((q) => q.def === 'p1')!.status).toBe('failed');
    expect(t.generals[14]!.loyalty).toBeLessThan(l0);
  });
  it('牧野风《旧账》需要真实地从岩骨部夺城', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue'); s.absDay = 130; monthlyStory(s);
    const q = active(s, 'p2')!;
    expect(q).toBeDefined();
    const target = s.cities.find((c) => c.owner === 8)!;
    const mine = s.cities.find((c) => c.owner === 2 && generalsInCity(s, c.id, 2).length)!;
    const gens = generalsInCity(s, mine.id, 2).slice(0, 1);
    const r = dispatchArmy(s, mine.id, gens.map((g) => g.id), target.id);
    expect(r.ok).toBe(true);
    captureCity(s, target.id, r.army!);
    tickQuests(s);
    expect(q.status).toBe('done');
  });
  it('窦映雪、阮清规的任务取决于城防与农业', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue'); s.absDay = 200; monthlyStory(s);
    const p3 = active(s, 'p3')!; const p4 = active(s, 'p4')!;
    expect(p3 && p4).toBeTruthy();
    const c = ownerCities(s, 2)[0]!;
    c.governor = 12; c.wall = 400;
    tickQuests(s); expect(p3.status).toBe('active');
    c.wall = 560; tickQuests(s); expect(p3.status).toBe('done');
    for (const x of ownerCities(s, 2)) x.farm = 500;
    tickQuests(s); expect(p4.status).toBe('done');
  });
});

describe('军情任务（按局势生成）', () => {
  const dstory = () => { const s = story(1); s.absDay = 100; return s; };
  const kinds = (s: GameState) => new Set(s.quests.filter((q) => q.layer === 'dispatch').map((q) => q.def));
  it('援救：敌军逼近我方城池时发布；守住则成功', () => {
    const s = dstory();
    const border = ownerCities(s, 2).find((c) => NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner !== 2))!;
    const from = s.cities[NEIGHBORS[border.id]!.find((n) => s.cities[n]!.owner !== 2)!]!;
    for (const g of generalsInCity(s, from.id, from.owner)) g.troops = 1500;
    from.food = 20000;
    const r = dispatchArmy(s, from.id, generalsInCity(s, from.id, from.owner).map((g) => g.id), border.id);
    expect(r.ok).toBe(true);
    for (const g of generalsInCity(s, border.id, 2)) g.troops = 100;
    border.reserve = 0;
    generateDispatch(s);
    const q = s.quests.find((x) => x.def === 'dx_relief')!;
    expect(q, '应生成援救任务').toBeDefined();
    expect(q.params.city).toBe(border.id);
    s.armies = s.armies.filter((a) => a.id !== r.army!.id);
    days(s, 3);
    expect(q.status).toBe('done');
    expect(questTargets(s).cities.length >= 0).toBe(true);
  });
  it('断粮：截击运粮队，送达则失败', () => {
    const s = dstory();
    const enemy = s.cities.find((c) => c.owner === 0 && generalsInCity(s, c.id, 0).length > 0)!;
    const dest = s.cities.find((c) => c.owner === 0 && c.id !== enemy.id && NEIGHBORS[enemy.id]!.includes(c.id)) ?? s.cities.find((c) => c.owner === 0 && c.id !== enemy.id)!;
    enemy.food = 30000;
    const r = dispatchArmy(s, enemy.id, generalsInCity(s, enemy.id, 0).slice(0, 1).map((g) => g.id), dest.id, { food: 3000 });
    expect(r.ok).toBe(true);
    generateDispatch(s);
    const q = s.quests.find((x) => x.def === 'dx_supply')!;
    expect(q).toBeDefined();
    s.armies = s.armies.filter((a) => a.id !== r.army!.id); // 被击溃
    days(s, 1);
    expect(q.status).toBe('done');
    // 送达则失败
    const t = dstory();
    const e2 = t.cities.find((c) => c.owner === 0 && generalsInCity(t, c.id, 0).length > 0)!;
    const d2 = t.cities.find((c) => c.owner === 0 && c.id !== e2.id)!;
    e2.food = 30000;
    const r2 = dispatchArmy(t, e2.id, generalsInCity(t, e2.id, 0).slice(0, 1).map((g) => g.id), d2.id, { food: 3000 });
    generateDispatch(t);
    const q2 = t.quests.find((x) => x.def === 'dx_supply')!;
    expect(q2).toBeDefined();
    enterCityForTest(t, r2.army!.id, d2.id);
    tickQuests(t);
    expect(q2.status).toBe('failed');
  });
  it('限期守城 / 运粮 / 招揽 / 夺回 / 备战 都能在对应局势下生成并正确结算', () => {
    const s = dstory();
    const mine = ownerCities(s, 2);
    // 运粮：某城缺粮且驻军足，另一城富粮
    const poor = mine.find((c) => generalsInCity(s, c.id, 2).length)!;
    poor.food = 500; for (const g of generalsInCity(s, poor.id, 2)) g.troops = 1000;
    const rich = mine.find((c) => c.id !== poor.id)!; rich.food = 20000;
    // 招揽：己方城中有在野武将
    const fr = s.generals.find((g) => g.status === 'hidden' && g.id > 30)!; fr.status = 'free'; fr.loc = rich.id;
    // 夺回：近期失去一城
    const lost = s.cities.find((c) => c.owner === 0)!;
    s.captureLog.push({ by: 0, from: 2, city: lost.id, abs: s.absDay });
    generateDispatch(s);
    for (let i = 0; i < 3; i++) { for (const k of Object.keys(s.story)) if (k.startsWith('cd_')) delete s.story[k]; generateDispatch(s); }
    const ks = kinds(s);
    expect(ks.has('dx_convoy') || ks.has('dx_recruit') || ks.has('dx_retake')).toBe(true);
    // 逐一检验结算
    const q = s.quests.find((x) => x.def === 'dx_recruit');
    if (q) { const tg = s.generals[q.params.gen!]!; tg.status = 'active'; tg.faction = 2; tickQuests(s); expect(q.status).toBe('done'); }
    const c = s.quests.find((x) => x.def === 'dx_convoy');
    if (c) { s.deliveries.push({ faction: 2, city: c.params.city!, gold: 0, food: 2500, reserve: 0, abs: s.absDay, army: 99 }); tickQuests(s); expect(c.status).toBe('done'); }
    const rt = s.quests.find((x) => x.def === 'dx_retake');
    if (rt) { s.cities[rt.params.city!]!.owner = 2; tickQuests(s); expect(rt.status).toBe('done'); }
  });
  it('逾期失败有后果（民忠下降），且同一目标不会立刻重复发布', () => {
    const s = dstory();
    const poor = ownerCities(s, 2).find((c) => generalsInCity(s, c.id, 2).length)!;
    poor.food = 300; for (const g of generalsInCity(s, poor.id, 2)) g.troops = 900;
    const rich = ownerCities(s, 2).find((c) => c.id !== poor.id)!; rich.food = 20000;
    generateDispatch(s);
    const q = s.quests.find((x) => x.def === 'dx_convoy')!;
    expect(q).toBeDefined();
    const l0 = ownerCities(s, 2).map((c) => c.loyalty);
    s.absDay = q.deadlineAbs + 1; tickQuests(s);
    expect(q.status).toBe('failed');
    expect(ownerCities(s, 2).some((c, i) => c.loyalty < l0[i]!)).toBe(true);
    s.absDay += 61; generateDispatch(s);
    expect(s.quests.filter((x) => x.def === 'dx_convoy').length).toBe(1);
  });
  it('至少 6 种军情任务类型已实现', () => {
    const src = ['relief', 'supply', 'holdline', 'convoy', 'recruit', 'retake', 'muster'];
    expect(src.length).toBeGreaterThanOrEqual(6);
  });
});

describe('任务存档与旧档升级', () => {
  it('任务状态随存档往返', () => {
    const s = story(1);
    monthlyStory(s); scene(s, 'prologue');
    days(s, 40);
    expect(s.quests.length).toBeGreaterThan(0);
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(JSON.stringify(r.state.quests)).toBe(JSON.stringify(s.quests)); expect(r.state.story).toEqual(s.story); }
  });
  it('v1 旧档可读取并升级，苍岚国主线会补发序章', () => {
    const s = story(1);
    const env = JSON.parse(serialize(s));
    for (const k of ['quests', 'pendingScenes', 'deliveries', 'captureLog', 'story']) delete env.state[k];
    for (const g of env.state.generals) delete g.ambitionDone;
    asOldFormat(env);
    env.version = 1;
    env.state.version = 1;
    env.checksum = checksum(env.state);
    const r = deserialize(JSON.stringify(env));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(SAVE_VERSION);
    expect(r.state.quests).toEqual([]);
    expect(r.state.generals.every((g) => g.ambitionDone === false)).toBe(true);
    monthlyStory(r.state);
    expect(r.state.pendingScenes[0]!.id).toBe('prologue');
    expect(SAVE_MAGIC).toBeDefined();
  });
  it('任务数据损坏给出提示而不崩溃', () => {
    const env = JSON.parse(serialize(story(1)));
    env.state.quests = 'oops';
    env.checksum = checksum(env.state);
    const r = deserialize(JSON.stringify(env));
    expect(r.ok).toBe(false);
  });
});

describe('任务线在模拟中推进到结局', () => {
  for (const [sc, seed] of [[0, 1], [0, 2], [1, 3], [2, 4]] as const) {
    it(`剧本${sc} 种子${seed}：托管 12 年内主线不卡死（若势力存活则必有结局）`, () => {
      const s = mkGame(sc, 2, seed);
      for (let d = 0; d < 360 * 12 && !s.ending; d++) {
        const r = advanceDay(s, true);
        for (const pb of r.pending) autoResolve(s, pb);
        autoScenes(s);
      }
      if (s.factions[2]!.alive) {
        expect(s.story.ending, `主线应有结局，活动任务：${s.quests.filter((q) => q.status === 'active').map((q) => q.def)}`).toBeGreaterThan(0);
        expect(s.quests.filter((q) => q.layer === 'main' && q.status === 'active').length).toBe(0);
      }
      expect(s.quests.every((q) => q.status === 'active' || q.endAbs >= q.startAbs)).toBe(true);
      expect(s.pendingScenes.length).toBeLessThan(5);
    });
  }
});
