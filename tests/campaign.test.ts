import { describe, it, expect } from 'vitest';
import { mkGame } from './helpers';
import { advanceDay } from '../src/core/game';
import { applyBattleResult, armyPos, autoResolve, buildSetup, dispatchArmy, PendingBattle, retreatArmy } from '../src/core/campaign';
import { generalsInCity, ownerCities } from '../src/core/world';
import { NEIGHBORS } from '../src/data/map';
import { checkFactions, ensureRuler } from '../src/core/politics';
import { Battle } from '../src/core/battle';
import { autoBattle } from '../src/core/battleAI';

function frontier(f: number, s = mkGame(0, 0, 1)) {
  for (const c of ownerCities(s, f)) for (const n of NEIGHBORS[c.id]!) if (s.cities[n]!.owner !== f && generalsInCity(s, c.id, f).length >= 1) return { s, from: c.id, to: n };
  throw new Error('no frontier');
}

describe('行军与攻城', () => {
  it('部队沿道路实时移动，抵达己方城池后入城', () => {
    const s = mkGame();
    const c = ownerCities(s, 0)[0]!;
    const dest = NEIGHBORS[c.id]!.map((n) => s.cities[n]!).find((n) => n.owner === 0);
    if (!dest) return;
    const g = generalsInCity(s, c.id, 0)[0];
    if (!g) return;
    const r = dispatchArmy(s, c.id, [g.id], dest.id, { food: 100 });
    expect(r.ok).toBe(true);
    const a = r.army!;
    const p0 = armyPos(a);
    advanceDay(s);
    expect(armyPos(a)).not.toEqual(p0);
    expect(g.loc).toBe(-1);
    const food = dest.food;
    for (let i = 0; i < 80 && s.armies.includes(a); i++) advanceDay(s);
    expect(s.armies.includes(a)).toBe(false);
    expect(g.loc).toBe(dest.id);
    expect(dest.food).toBeGreaterThanOrEqual(food + 100 - 600); // 附带的 100 粮随军入城（月结的军粮、收获另计）
  });
  it('抵达敌城触发攻城；空城不战而下', () => {
    const { s, from, to } = frontier(1);
    const target = s.cities[to]!;
    for (const g of generalsInCity(s, to, target.owner)) { g.status = 'free'; g.faction = -1; }
    const gens = generalsInCity(s, from, 1).map((g) => g.id);
    const r = dispatchArmy(s, from, gens, to);
    expect(r.ok).toBe(true);
    for (let i = 0; i < 100 && target.owner !== 1; i++) advanceDay(s);
    expect(target.owner).toBe(1);
  });
  it('无将但有预备兵的城池由民兵守城，需要经过战斗才能攻下', () => {
    const { s, from, to } = frontier(1);
    const target = s.cities[to]!;
    for (const g of generalsInCity(s, to, target.owner)) { g.status = 'free'; g.faction = -1; }
    target.reserve = 2000;
    const atk = generalsInCity(s, from, 1);
    for (const g of atk) g.troops = 1500;
    expect(dispatchArmy(s, from, atk.map((g) => g.id), to).ok).toBe(true);
    let pending: PendingBattle[] = [];
    for (let i = 0; i < 120 && !pending.length; i++) pending = advanceDay(s).pending;
    expect(pending.length).toBe(1);
    const setup = buildSetup(s, pending[0]!);
    expect(setup.sides.some((sd) => sd.generals.some((g) => g.id < 0))).toBe(true);
    autoResolve(s, pending[0]!);
    expect(target.reserve).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(target.reserve)).toBe(true);
  });
  it('攻城：守军存在时产生待决战斗，结算后兵力、经验、城池归属一致', () => {
    const { s, from, to } = frontier(1);
    const target = s.cities[to]!;
    const defOwner = target.owner;
    const atk = generalsInCity(s, from, 1);
    for (const g of atk) g.troops = 2000;
    target.reserve = 0;
    for (const g of generalsInCity(s, to, defOwner)) g.troops = 100;
    const r = dispatchArmy(s, from, atk.map((g) => g.id), to);
    expect(r.ok).toBe(true);
    let pending: PendingBattle[] = [];
    for (let i = 0; i < 120 && !pending.length; i++) pending = advanceDay(s).pending;
    expect(pending.length).toBe(1);
    expect(pending[0]!.kind).toBe('siege');
    const exp0 = atk[0]!.exp + atk[0]!.lv * 1000;
    const lines = autoResolve(s, pending[0]!);
    expect(lines.length).toBeGreaterThan(0);
    expect(s.stats.battles).toBe(1);
    expect(atk[0]!.exp + atk[0]!.lv * 1000).toBeGreaterThanOrEqual(exp0);
    expect(target.owner === 1 || target.owner === defOwner).toBe(true);
    for (const g of s.generals) expect(g.troops).toBeGreaterThanOrEqual(0);
    if (target.owner === 1) expect(atk.some((g) => g.loc === to)).toBe(true);
  });
  it('野外相遇触发野战，败者撤退', () => {
    const { s, from, to } = frontier(1);
    const defOwner = s.cities[to]!.owner;
    const a = generalsInCity(s, from, 1).map((g) => g.id);
    const b = generalsInCity(s, to, defOwner).map((g) => g.id);
    const ra = dispatchArmy(s, from, a, to);
    const rb = dispatchArmy(s, to, b, from);
    expect(ra.ok && rb.ok).toBe(true);
    let pending: PendingBattle[] = [];
    for (let i = 0; i < 100 && !pending.length; i++) pending = advanceDay(s).pending;
    expect(pending.some((p) => p.kind === 'field')).toBe(true);
    const pb = pending.find((p) => p.kind === 'field')!;
    const setup = buildSetup(s, pb);
    expect(setup.kind).toBe('field');
    const res = autoBattle(new Battle(setup));
    applyBattleResult(s, pb, setup, res);
    expect(ra.army!.engaged).toBe(false);
  });
  it('撤回部队', () => {
    const { s, from, to } = frontier(1);
    const r = dispatchArmy(s, from, generalsInCity(s, from, 1).map((g) => g.id).slice(0, 1), to);
    for (let i = 0; i < 5; i++) advanceDay(s);
    retreatArmy(s, r.army!, from);
    for (let i = 0; i < 80 && s.armies.includes(r.army!); i++) advanceDay(s);
    expect(s.armies.includes(r.army!)).toBe(false);
    expect(s.cities[from]!.owner).toBe(1);
  });
  it('粮草不足无法出征', () => {
    const { s, from, to } = frontier(1);
    s.cities[from]!.food = 0;
    for (const g of generalsInCity(s, from, 1)) g.troops = 1000;
    const r = dispatchArmy(s, from, generalsInCity(s, from, 1).map((g) => g.id), to);
    expect(r.ok).toBe(false);
  });
});

describe('势力存亡、继承与结局', () => {
  it('君主被俘/去世后自动继承；失去最后城池则灭亡', () => {
    const s = mkGame(0, 0, 2);
    const f = 3;
    const old = s.factions[f]!.ruler;
    s.generals[old]!.status = 'dead';
    ensureRuler(s, f);
    expect(s.factions[f]!.ruler).not.toBe(old);
    expect(s.generals[s.factions[f]!.ruler]!.faction).toBe(f);
    for (const c of ownerCities(s, f)) c.owner = 4;
    checkFactions(s);
    expect(s.factions[f]!.alive).toBe(false);
  });
  it('统一结局：玩家占尽全部城池', () => {
    const s = mkGame();
    for (const c of s.cities) c.owner = s.player;
    checkFactions(s);
    expect(s.ending?.kind).toBe('victory');
  });
  it('失败结局：玩家失去全部城池', () => {
    const s = mkGame();
    for (const c of ownerCities(s, s.player)) c.owner = 1;
    s.armies = [];
    checkFactions(s);
    expect(s.ending?.kind).toBe('defeat');
  });
  it('他人统一则玩家看到“大局已定”', () => {
    const s = mkGame();
    for (const c of s.cities) c.owner = 1;
    for (const f of s.factions) if (f.id !== 1) f.alive = false;
    checkFactions(s);
    expect(['defeat', 'unified-by-other']).toContain(s.ending?.kind);
  });
  it('年限到达判天下未定', () => {
    const s = mkGame();
    s.year = s.startYear + s.yearLimit;
    checkFactions(s);
    expect(s.ending?.kind).toBe('timeup');
  });
});
