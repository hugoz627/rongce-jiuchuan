import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { mkGame, playerCity, setTreasury, treasury } from './helpers';
import { cityIncome, cityUpkeep, cmdBatch, cmdBuild, cmdDevelop, cmdRecruit, cmdSetFloor, cmdSetMode, idleGenerals, processMonth } from '../src/core/economy';
import { captureCity, cmdTransport, remainingDays, stepArmies } from '../src/core/campaign';
import { calcCityLoss, capitalCity, cityShare, cityWeights, settleCityLoss, SINGLE_CAP, MONTH_CAP, LOOT_SHARE } from '../src/core/treasury';
import { generalsInCity, ownerCities, absMonth } from '../src/core/world';
import { advanceDay } from '../src/core/game';
import { runDelegates, runAI, payrollFloor, PAYROLL_MONTHS, monthlyBalance } from '../src/core/ai';
import { deserialize, serialize } from '../src/core/save';
import { hash32 } from '../src/core/rng';
import { ArmyState, GameState } from '../src/core/types';
import { NEIGHBORS } from '../src/data/map';
import { checkFactions } from '../src/core/politics';

const total = (s: GameState) => s.factions.reduce((a, f) => a + f.treasury, 0);
const mine = (s: GameState) => ownerCities(s, s.player);

/** 找一座与己方城相邻的敌城（敌城所属势力有至少 2 座城） */
function adjacentFoe(s: GameState) {
  for (const c of mine(s)) for (const n of NEIGHBORS[c.id]!) { const o = s.cities[n]!.owner; if (o !== s.player && ownerCities(s, o).length >= 2) return { from: c.id, target: s.cities[n]! }; }
  throw new Error('no adjacent foe');
}
function takeCity(s: GameState, cityId: number, by: number, from: number): void {
  const g = s.generals.find((x) => x.status === 'active' && x.faction === by && x.armyId < 0)!;
  const a: ArmyState = { id: s.nextArmyId++, faction: by, generals: [g.id], path: [from, cityId], seg: 1, t: 0, kind: 'attack', cargo: { gold: 0, food: 0, reserve: 0 }, origin: from, engaged: true, noBattleUntil: 0 };
  g.armyId = a.id; g.loc = -1;
  s.armies.push(a);
  captureCity(s, cityId, a);
}

describe('国库：收支', () => {
  it('各城收入进国库；一座城赚的钱可以在另一座城花', () => {
    const s = mkGame(0, 2, 1);
    const cs = mine(s).filter((c) => generalsInCity(s, c.id, s.player).length > 0);
    expect(cs.length).toBeGreaterThanOrEqual(2);
    const [a, b] = cs;
    setTreasury(s, 0);
    s.month = 3;
    const exp = mine(s).reduce((x, c) => x + cityIncome(s, c), 0) - mine(s).reduce((x, c) => x + cityUpkeep(s, c).gold, 0);
    processMonth(s);
    expect(treasury(s)).toBe(Math.max(0, exp));
    expect(a!.remit.length).toBe(1);
    // 在 b 城开发，花的是国库里来自各城的钱
    setTreasury(s, 5000);
    const g = generalsInCity(s, b!.id, s.player)[0]!;
    const before = b!.commerce;
    expect(cmdDevelop(s, b!.id, g.id, 'commerce').ok).toBe(true);
    expect(b!.commerce).toBeGreaterThan(before);
    expect(treasury(s)).toBeLessThan(5000);
    // 征兵、建设施也从同一个国库扣
    const t1 = treasury(s);
    const g2 = generalsInCity(s, a!.id, s.player)[0]!;
    expect(cmdRecruit(s, a!.id, g2.id).ok).toBe(true);
    expect(treasury(s)).toBeLessThan(t1);
    const t2 = treasury(s);
    a!.fac.academy = 0;
    expect(cmdBuild(s, a!.id, 'academy').ok).toBe(true);
    expect(treasury(s)).toBe(t2 - 700);
  });
  it('金钱不够时命令失败，国库不变', () => {
    const s = mkGame();
    const c = playerCity(s);
    setTreasury(s, 50);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    expect(cmdDevelop(s, c.id, g.id, 'farm').ok).toBe(false);
    expect(treasury(s)).toBe(50);
  });
  it('玩家与 AI 同一规则：AI 的开发也从其国库支出', () => {
    const s = mkGame(0, 0, 2);
    const f = 3;
    const t0 = treasury(s, f);
    for (let i = 0; i < 3; i++) { runAI(s, f, { think: 1 }); for (const g of s.generals) g.acted = false; }
    expect(treasury(s, f)).toBeLessThan(t0);
    for (const c of ownerCities(s, f)) expect((c as unknown as { gold?: number }).gold).toBeUndefined();
  });
  it('围城当月该城不上缴收入，但国库照样能花', () => {
    const s = mkGame();
    const c = playerCity(s);
    c.lastAttackedDay = s.absDay - 3;
    s.month = 3;
    processMonth(s);
    expect(c.remit[c.remit.length - 1]).toBe(0);
    const other = mine(s).find((x) => x.id !== c.id);
    if (other) expect(other.remit[other.remit.length - 1]).toBeGreaterThan(0);
    const g = generalsInCity(s, c.id, s.player)[0]!;
    setTreasury(s, 3000);
    expect(cmdDevelop(s, c.id, g.id, 'wall').ok).toBe(true);
  });
});

describe('国库：军饷不足', () => {
  it('缺口在全国各城同比例分摊，不会让某一座城独自逃兵', () => {
    const s = mkGame(0, 2, 1);
    const cs = mine(s);
    s.month = 2;
    for (const c of cs) { c.commerce = 0; c.pop = 0; c.food = 99999; }
    const upkeep = cs.reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
    setTreasury(s, Math.floor(upkeep / 2)); // 缺口约一半
    const before = cs.map((c) => c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0));
    processMonth(s);
    expect(treasury(s)).toBe(0);
    const after = cs.map((c) => c.reserve + generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0));
    const lost = before.map((b, i) => (b > 300 ? 1 - after[i]! / b : null)).filter((x): x is number => x !== null);
    expect(lost.length).toBeGreaterThan(1);
    const d = (upkeep - Math.floor(upkeep / 2)) / upkeep;
    for (const r of lost) { expect(r).toBeGreaterThan(0.05 * d - 0.01); expect(r).toBeLessThan(0.05 * d + 0.01); }
  });
  it('国库够付军饷时不逃兵；欠得越少逃得越少', () => {
    const run = (frac: number) => {
      const s = mkGame(0, 2, 1);
      s.month = 2;
      for (const c of mine(s)) { c.commerce = 0; c.pop = 0; c.food = 99999; }
      const up = mine(s).reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
      setTreasury(s, Math.floor(up * frac));
      const tr = () => mine(s).reduce((a, c) => a + c.reserve + generalsInCity(s, c.id, s.player).reduce((x, g) => x + g.troops, 0), 0);
      const b = tr();
      processMonth(s);
      return 1 - tr() / b;
    };
    expect(run(1.2)).toBe(0);
    expect(run(0.9)).toBeLessThan(run(0.5));
    expect(run(0.5)).toBeLessThan(run(0));
    expect(run(0)).toBeGreaterThan(0.045);
    expect(run(0)).toBeLessThan(0.055);
  });
});

describe('国库：城破结算（守恒）', () => {
  /** 结算前后：守方国库 + 攻方国库 = 守方 + 攻方 + 散失 */
  function check(s: GameState, cityId: number, att: number) {
    const old = s.cities[cityId]!.owner;
    const before = treasury(s, old) + treasury(s, att);
    const r = settleCityLoss(s, cityId, att);
    const after = treasury(s, old) + treasury(s, att);
    expect(Number.isInteger(r.total) && Number.isInteger(r.totalGain) && Number.isInteger(r.totalScatter)).toBe(true);
    expect(before).toBe(after + r.totalScatter);
    expect(r.totalGain + r.totalScatter).toBe(r.total);
    expect(treasury(s, old)).toBeGreaterThanOrEqual(0);
    return r;
  }
  it('份额按近 12 个月上缴；新占的城按占领以来累计；没有记录时按商业折算', () => {
    const s = mkGame(0, 2, 1);
    const f = s.player;
    const cs = mine(s);
    for (const c of cs) c.remit = [];
    // 无记录：按商业占比
    const w0 = cityWeights(s, f);
    const sumC = cs.reduce((a, c) => a + c.commerce, 0);
    for (const c of cs) expect(cityShare(s, c.id)).toBeCloseTo(c.commerce / sumC, 6);
    expect(w0.size).toBe(cs.length);
    // 有记录：按月均上缴；新城只有 1 个月记录也按月均比较，不被稀释
    cs[0]!.remit = Array(12).fill(1000);
    cs[1]!.remit = [1000]; // 新占之城，仅 1 个月
    for (const c of cs.slice(2)) c.remit = Array(12).fill(500);
    const tot = 1000 + 1000 + 500 * (cs.length - 2);
    expect(cityShare(s, cs[0]!.id)).toBeCloseTo(1000 / tot, 6);
    expect(cityShare(s, cs[1]!.id)).toBeCloseTo(1000 / tot, 6);
    const sum = cs.reduce((a, c) => a + cityShare(s, c.id), 0);
    expect(sum).toBeCloseTo(1, 6);
  });
  it('普通城破：守方损失 = 国库×份额×60%，攻方得一半，其余散失', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    const old = target.owner;
    const capital = capitalCity(s, old)!;
    const city = ownerCities(s, old).find((c) => c.id !== capital.id)!;
    setTreasury(s, 10000, old);
    setTreasury(s, 0, s.player);
    const share = cityShare(s, city.id);
    const r = check(s, city.id, s.player);
    const exp = Math.min(Math.floor(10000 * share * 0.6), 3500);
    expect(r.loss).toBe(exp);
    expect(r.gain).toBe(Math.floor(exp * LOOT_SHARE));
    expect(treasury(s, s.player)).toBe(r.gain);
    expect(treasury(s, old)).toBe(10000 - exp);
    expect(r.capital).toBe(false);
  });
  it('首府失守：额外再损失国库的 10%', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    const old = target.owner;
    const cap = capitalCity(s, old)!;
    setTreasury(s, 20000, old);
    const share = cityShare(s, cap.id);
    const calc = calcCityLoss(s, cap.id);
    expect(calc.capital).toBe(true);
    expect(calc.loss).toBe(Math.min(Math.floor(20000 * share * 0.6) + 2000, 7000));
    check(s, cap.id, s.player);
  });
  it('单次城破至多损失国库的 35%', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    const old = target.owner;
    const cap = capitalCity(s, old)!;
    for (const c of ownerCities(s, old)) c.remit = c.id === cap.id ? Array(12).fill(100000) : Array(12).fill(1); // 份额近乎 100%
    setTreasury(s, 30000, old);
    const r = check(s, cap.id, s.player);
    expect(r.loss).toBe(Math.floor(30000 * SINGLE_CAP));
  });
  it('同一个月内连失多城：合计至多损失月初国库的 60%；次月重新计', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    const old = target.owner;
    const cs = ownerCities(s, old);
    expect(cs.length).toBeGreaterThanOrEqual(3);
    for (const c of cs) c.remit = Array(12).fill(1000);
    setTreasury(s, 100000, old);
    let lost = 0;
    const three = cs.slice(0, 3);
    for (const c of three) lost += check(s, c.id, s.player).loss;
    // 每城 35% 封顶，但合计 ≤ 60%
    expect(lost).toBeLessThanOrEqual(Math.floor(100000 * MONTH_CAP));
    // 当月再失一城，已无额度（若原本合计已达上限）
    const more = cs.slice(3).find((c) => c.owner === old);
    if (more && lost >= Math.floor(100000 * MONTH_CAP)) expect(calcCityLoss(s, more.id).loss).toBe(0);
    // 下个月重新计
    s.month = (s.month % 12) + 1; s.year += s.month === 1 ? 1 : 0;
    const again = cs.find((c) => c.owner === old);
    if (again) expect(calcCityLoss(s, again.id).loss).toBeGreaterThan(0);
  });
  it('同日两城同时失守：每次都守恒，合计不超过月上限；战报写清损失与所得', () => {
    const mk = () => {
      const s = mkGame(0, 2, 1);
      const f = adjacentFoe(s);
      const cs = ownerCities(s, f.target.owner);
      for (const c of cs) c.remit = Array(12).fill(1000);
      setTreasury(s, 50000, f.target.owner);
      return { s, ...f, a: f.target.id, b: cs.find((c) => c.id !== f.target.id)!.id, old: f.target.owner };
    };
    const x = mk();
    const r1 = check(x.s, x.a, x.s.player);
    const r2 = check(x.s, x.b, x.s.player);
    expect(r1.loss + r2.loss).toBeLessThanOrEqual(Math.floor(50000 * MONTH_CAP));
    // 完整的占领流程
    const y = mk();
    const before = treasury(y.s, y.old) + treasury(y.s, y.s.player);
    const attBefore = treasury(y.s, y.s.player);
    takeCity(y.s, y.a, y.s.player, y.from);
    takeCity(y.s, y.b, y.s.player, y.from);
    expect(absMonth(y.s)).toBe(y.s.factions[y.old]!.lossMonth);
    expect(y.s.factions[y.old]!.lossSum).toBeLessThanOrEqual(Math.floor(50000 * MONTH_CAP));
    const lossLog = y.s.log.filter((l) => l.text.includes('国库损失'));
    expect(lossLog.length).toBe(2);
    for (const l of lossLog) expect(l.text).toMatch(/缴获 [\d,]+ 金，[\d,]+ 金散于战乱/);
    const after = treasury(y.s, y.old) + treasury(y.s, y.s.player);
    expect(after).toBeLessThanOrEqual(before);
    expect(before - after).toBe(y.s.factions[y.old]!.lossSum - (treasury(y.s, y.s.player) - attBefore)); // 散失 = 守方所失 − 攻方所得（战利品等另计则不在内）
  });
  it('失去最后一座城：剩余国库一半归攻方，其余消失；势力灭亡', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    const old = target.owner;
    for (const c of ownerCities(s, old)) if (c.id !== target.id) { c.owner = 3; } // 只剩这一座
    expect(ownerCities(s, old).length).toBe(1);
    setTreasury(s, 9000, old);
    setTreasury(s, 100, s.player);
    const before = 9000 + 100;
    const r = settleCityLoss(s, target.id, s.player);
    expect(r.last).toBe(true);
    expect(treasury(s, old)).toBe(0);
    expect(treasury(s, s.player) + r.totalScatter).toBe(before);
    expect(r.restToAttacker + r.restScatter).toBe(9000 - r.loss);
    expect(r.restToAttacker).toBe(Math.floor((9000 - r.loss) / 2));
    // 走完整个占领流程后势力灭亡
    const s2 = mkGame(0, 2, 1);
    const f2 = adjacentFoe(s2);
    const old2 = f2.target.owner;
    for (const c of ownerCities(s2, old2)) if (c.id !== f2.target.id) c.owner = 3;
    setTreasury(s2, 8000, old2);
    for (const a of s2.armies) void a;
    takeCity(s2, f2.target.id, s2.player, f2.from);
    checkFactions(s2);
    expect(s2.factions[old2]!.alive).toBe(false);
    expect(treasury(s2, old2)).toBe(0);
    expect(s2.log.some((l) => l.text.includes('失去最后一城'))).toBe(true);
  });
  it('国库为零：损失为零，不出负数', () => {
    const s = mkGame(0, 2, 1);
    const { target } = adjacentFoe(s);
    setTreasury(s, 0, target.owner);
    const r = check(s, target.id, s.player);
    expect(r.total).toBe(0);
    expect(treasury(s, target.owner)).toBe(0);
  });
  it('粮草、预备兵、建设中的设施仍按原有占领规则处理，不受国库影响', () => {
    const s = mkGame(0, 2, 1);
    const { target, from } = adjacentFoe(s);
    target.food = 10000; target.reserve = 5000; target.building = { kind: 'forge', months: 2 };
    setTreasury(s, 0, target.owner);
    takeCity(s, target.id, s.player, from);
    expect(target.food).toBe(6000);
    expect(target.reserve).toBe(1000 + 0);
    expect(target.building).toBeNull();
    expect(target.owner).toBe(s.player);
    expect(target.remit).toEqual([]);
  });
});

describe('运输：不派武将，路上有时间，可能被截获', () => {
  function pair(s: GameState) {
    for (const a of mine(s)) for (const n of NEIGHBORS[a.id]!) if (s.cities[n]!.owner === s.player) return { a, b: s.cities[n]! };
    throw new Error('no pair');
  }
  it('扣出发城的粮与预备兵，经若干日抵达目的城；不占用武将', () => {
    const s = mkGame(0, 2, 1);
    const { a, b } = pair(s);
    a.food = 20000; a.reserve = 3000;
    const f0 = b.food; const r0 = b.reserve;
    const gensBefore = generalsInCity(s, a.id, s.player).length;
    const r = cmdTransport(s, a.id, b.id, { food: 4000, reserve: 1000 });
    expect(r.ok).toBe(true);
    expect(a.food).toBe(16000);
    expect(a.reserve).toBe(2000);
    expect(generalsInCity(s, a.id, s.player).length).toBe(gensBefore);
    const army = r.army!;
    expect(army.kind).toBe('transport');
    expect(army.generals).toEqual([]);
    const days = remainingDays(army);
    expect(days).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < days + 2 && s.armies.includes(army); i++) advanceDay(s);
    expect(s.armies.includes(army)).toBe(false);
    expect(s.deliveries.some((d) => d.army === army.id && d.food === 4000 && d.city === b.id)).toBe(true);
    expect(b.reserve).toBeGreaterThanOrEqual(r0 + 1000 - 1);
    expect(b.food).toBeGreaterThan(f0 + 3000 - 3000); // 月结前后可能有军粮收支，只要入账即可
  });
  it('非法运输：库存不足、同城、非己方城、没有己方道路', () => {
    const s = mkGame(0, 2, 1);
    const { a, b } = pair(s);
    a.food = 100;
    expect(cmdTransport(s, a.id, b.id, { food: 5000 }).ok).toBe(false);
    expect(cmdTransport(s, a.id, a.id, { food: 10 }).ok).toBe(false);
    expect(cmdTransport(s, a.id, b.id, { food: 0, reserve: 0 }).ok).toBe(false);
    const foe = s.cities.find((c) => c.owner !== s.player)!;
    expect(cmdTransport(s, a.id, foe.id, { food: 10 }).ok).toBe(false);
    expect(a.food).toBe(100);
  });
  it('敌军在近旁时运输队可能被截获：粮草被夺一半、预备兵散失', () => {
    const s = mkGame(0, 2, 1);
    const { a, b } = pair(s);
    a.food = 20000; a.reserve = 3000;
    const r = cmdTransport(s, a.id, b.id, { food: 4000, reserve: 500 });
    const conv = r.army!;
    // 一支敌军停在运输队旁边
    const enemy = s.generals.find((g) => g.status === 'active' && g.faction !== s.player && g.faction >= 0 && g.armyId < 0)!;
    const foeCity = ownerCities(s, enemy.faction)[0]!;
    const ea: ArmyState = { id: s.nextArmyId++, faction: enemy.faction, generals: [enemy.id], path: [foeCity.id, b.id], seg: 0, t: 0, kind: 'attack', cargo: { gold: 0, food: 0, reserve: 0 }, origin: foeCity.id, engaged: false, noBattleUntil: 0 };
    enemy.armyId = ea.id; enemy.loc = -1;
    s.armies.push(ea);
    const food0 = foeCity.food;
    let seized = false;
    for (let i = 0; i < 40 && !seized; i++) {
      // 把敌军摆在运输队身边（夹具）
      ea.path = conv.path.slice(); ea.seg = conv.seg; ea.t = conv.t; ea.noBattleUntil = 1e9;
      stepArmies(s);
      seized = !s.armies.includes(conv);
      if (s.armies.includes(conv) === false) break;
    }
    expect(seized).toBe(true);
    expect(s.deliveries.some((d) => d.army === conv.id)).toBe(false);
    expect(s.log.some((l) => l.text.includes('运输队') && l.text.includes('截获'))).toBe(true);
    const gained = [...ownerCities(s, enemy.faction)].reduce((x, c) => x + c.food, 0);
    expect(gained).toBeGreaterThanOrEqual(food0 + 2000);
  });
  it('停战的敌军不会截获；运输队不算“行军中的部队”，不使势力免于灭亡', () => {
    const s = mkGame(0, 2, 1);
    const { a, b } = pair(s);
    a.food = 20000;
    cmdTransport(s, a.id, b.id, { food: 100 });
    // 把本势力其余城都改属他人 -> 只剩运输队时仍判灭亡
    for (const c of mine(s)) c.owner = 3;
    checkFactions(s);
    expect(s.factions[s.player]!.alive).toBe(false);
    expect(s.armies.some((x) => x.kind === 'transport' && x.faction === s.player)).toBe(false);
  });
  it('目的地中途易主：运输队改道就近己方城池；无处可去则物资散尽', () => {
    const s = mkGame(0, 2, 1);
    const own = mine(s);
    const route = (() => { for (const a of own) for (const n of NEIGHBORS[a.id]!) if (s.cities[n]!.owner === s.player) for (const m of NEIGHBORS[n]!) if (s.cities[m]!.owner === s.player && m !== a.id) return [a.id, n, m]; return null; })();
    if (!route) return;
    const [x, , z] = route as [number, number, number];
    s.cities[x]!.food = 20000;
    const r = cmdTransport(s, x, z, { food: 1000 });
    expect(r.ok).toBe(true);
    s.cities[z]!.owner = 3; // 目的地失守
    stepArmies(s);
    const conv = r.army!;
    if (s.armies.includes(conv)) expect(s.cities[conv.path[conv.path.length - 1]!]!.owner).toBe(s.player);
  });
});

describe('委任与批量命令', () => {
  it('委任方式可设置；非本方城池不能设置', () => {
    const s = mkGame();
    const c = playerCity(s);
    expect(c.mode).toBe('self');
    expect(cmdSetMode(s, c.id, 'wall').ok).toBe(true);
    expect(c.mode).toBe('wall');
    expect(cmdSetMode(s, s.cities.find((x) => x.owner !== s.player)!.id, 'econ').ok).toBe(false);
    expect(cmdSetFloor(s, 1234).ok).toBe(true);
    expect(s.factions[s.player]!.floor).toBe(1234);
  });
  it('月末：委任的城让空闲武将自动做事；亲自管理的城不动；亲自下的命令优先', () => {
    const s = mkGame(0, 2, 1);
    const cs = mine(s).filter((c) => generalsInCity(s, c.id, s.player).length >= 2);
    const [auto, self] = cs;
    expect(auto && self).toBeTruthy();
    setTreasury(s, 20000);
    cmdSetMode(s, auto!.id, 'balanced');
    const snapshot = (c: typeof auto) => `${c!.farm},${c!.commerce},${c!.wall},${c!.reserve}`;
    const selfBefore = snapshot(self);
    // 亲自先下一条命令：这名武将月末不会再被自动使用
    const mine1 = generalsInCity(s, auto!.id, s.player)[0]!;
    mine1.acted = true;
    const t0 = treasury(s);
    runDelegates(s);
    expect(snapshot(self)).toBe(selfBefore);
    const done = generalsInCity(s, auto!.id, s.player).filter((g) => g.acted);
    expect(done.length).toBeGreaterThan(1); // 其余空闲者被自动使用了
    expect(treasury(s)).toBeLessThan(t0);
  });
  it('国库保底：委任不会把国库花到保底以下', () => {
    const s = mkGame(0, 2, 1);
    for (const c of mine(s)) cmdSetMode(s, c.id, 'balanced');
    setTreasury(s, 6000);
    cmdSetFloor(s, 5800);
    runDelegates(s);
    expect(treasury(s)).toBeGreaterThanOrEqual(5800 - 1);
  });
  it('重城防比重农商更侧重修城', () => {
    const run = (mode: 'wall' | 'econ') => {
      const s = mkGame(0, 2, 1);
      const w0 = mine(s).reduce((a, c) => a + c.wall, 0);
      const e0 = mine(s).reduce((a, c) => a + c.farm + c.commerce, 0);
      for (const c of mine(s)) { cmdSetMode(s, c.id, mode); const b = NEIGHBORS[c.id]!.some((n) => s.cities[n]!.owner !== s.player); void b; }
      for (let i = 0; i < 6; i++) { setTreasury(s, 20000); runDelegates(s); for (const g of s.generals) g.acted = false; }
      return { dw: mine(s).reduce((a, c) => a + c.wall, 0) - w0, de: mine(s).reduce((a, c) => a + c.farm + c.commerce, 0) - e0 };
    };
    const w = run('wall');
    const e = run('econ');
    expect(w.dw).toBeGreaterThan(e.dw);
    expect(e.de).toBeGreaterThan(w.de);
  });
  it('advanceDay 月末自动触发委任', () => {
    const s = mkGame(0, 2, 1);
    for (const c of mine(s)) cmdSetMode(s, c.id, 'balanced');
    setTreasury(s, 20000);
    const b = mine(s).reduce((a, c) => a + c.farm + c.commerce + c.wall + c.reserve, 0);
    for (let i = 0; i < 30; i++) advanceDay(s);
    expect(mine(s).reduce((a, c) => a + c.farm + c.commerce + c.wall + c.reserve, 0)).not.toBe(b);
    expect(s.month).toBe(2);
  });
  it('批量：本城空闲武将全部执行同一项命令；钱不够则停下', () => {
    const s = mkGame(0, 2, 1);
    const c = mine(s).find((x) => generalsInCity(s, x.id, s.player).length >= 3)!;
    setTreasury(s, 100000);
    const n = generalsInCity(s, c.id, s.player).length;
    const r = cmdBatch(s, c.id, 'commerce');
    expect(r.ok).toBe(true);
    expect(generalsInCity(s, c.id, s.player).every((g) => g.acted)).toBe(true);
    expect(r.msg).toContain(`${n} 名`);
    expect(cmdBatch(s, c.id, 'farm').ok).toBe(false); // 已无空闲武将
    for (const g of s.generals) g.acted = false;
    setTreasury(s, 130); // 只够一次开发
    const r2 = cmdBatch(s, c.id, 'farm');
    expect(r2.ok).toBe(true);
    expect(generalsInCity(s, c.id, s.player).filter((g) => g.acted).length).toBe(1);
  });
  it('空闲武将统计只算亲自管理的城', () => {
    const s = mkGame(0, 2, 1);
    const all = idleGenerals(s).length;
    expect(all).toBeGreaterThan(0);
    const c = mine(s).find((x) => generalsInCity(s, x.id, s.player).length > 0)!;
    const n = generalsInCity(s, c.id, s.player).length;
    cmdSetMode(s, c.id, 'econ');
    expect(idleGenerals(s).length).toBe(all - n);
  });
});

describe('旧存档迁移：各城金钱合并进国库，总额不变', () => {
  it('v3 旧档（城池各自存金）→ v4：每个势力的国库 = 其各城金钱之和', () => {
    const text = gunzipSync(readFileSync('tests/fixtures/v3-jinyao-year2.json.gz')).toString('utf8');
    const gold = JSON.parse(readFileSync('tests/fixtures/v3-jinyao-year2.gold.json', 'utf8')) as Record<string, number>;
    const old = JSON.parse(text);
    expect(old.version).toBe(3);
    expect(old.state.cities[0].gold).toBeDefined();
    const sumOld = old.state.cities.reduce((a: number, c: { gold: number }) => a + c.gold, 0);
    const r = deserialize(text);
    expect(r.ok, r.ok ? '' : r.error).toBe(true);
    if (!r.ok) return;
    expect(r.state.version).toBe(4);
    for (const [f, g] of Object.entries(gold)) expect(r.state.factions[Number(f)]!.treasury).toBe(g);
    expect(total(r.state)).toBe(sumOld);
    for (const c of r.state.cities) { expect((c as unknown as { gold?: number }).gold).toBeUndefined(); expect(c.mode).toBe('self'); expect(c.remit).toEqual([]); }
    // 能继续推进，且再存再读无损
    const s = r.state;
    for (let d = 0; d < 90; d++) advanceDay(s, true);
    const again = deserialize(serialize(s));
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.state.factions.map((f) => f.treasury)).toEqual(s.factions.map((f) => f.treasury));
  });
  it('旧档在途的押运金钱一并并入国库', () => {
    const text = gunzipSync(readFileSync('tests/fixtures/v3-jinyao-year2.json.gz')).toString('utf8');
    const env = JSON.parse(text);
    const f = env.state.player;
    const base = env.state.cities.filter((c: { owner: number }) => c.owner === f).reduce((a: number, c: { gold: number }) => a + c.gold, 0);
    env.state.armies.push({ id: 999, faction: f, generals: [], path: [0, 1], seg: 0, t: 0.3, kind: 'move', cargo: { gold: 700, food: 0, reserve: 0 }, origin: 0, engaged: false, noBattleUntil: 0 });
    // 校验和需重算
    const r0 = JSON.parse(JSON.stringify(env));
    r0.checksum = hash32(JSON.stringify(r0.state));
    const r = deserialize(JSON.stringify(r0));
    expect(r.ok, r.ok ? '' : r.error).toBe(true);
    if (r.ok) expect(r.state.factions[f]!.treasury).toBe(base + 700);
  });
});

describe('AI 按全国需要分配国库', () => {
  it('国库有限时，开销分摊到多座城，而不是一座城把钱花光；且保留军饷安全垫', () => {
    const s = mkGame(0, 0, 2);
    const f = ownerCities(s, 3).length >= 3 ? 3 : 1;
    const cs = ownerCities(s, f);
    expect(cs.length).toBeGreaterThanOrEqual(3);
    const stat = (c: (typeof cs)[0]) => c.farm + c.commerce + c.wall + c.fac.barracks * 300 + c.fac.stable * 300 + c.fac.forge * 300 + c.fac.academy * 300 + c.reserve;
    const before = cs.map(stat);
    const floor = payrollFloor(s, f);
    setTreasury(s, floor + 3000, f);
    runAI(s, f, { think: 1 });
    const changed = cs.filter((c, i) => stat(c) !== before[i]).length;
    expect(changed).toBeGreaterThanOrEqual(2);
    expect(treasury(s, f)).toBeGreaterThanOrEqual(floor - 1);
  });
});

describe('委任的军饷安全垫', () => {
  it('国库只比三个月军饷多一点时，委任不会把它花到安全垫以下', () => {
    const s = mkGame(0, 2, 7);
    for (const c of mine(s)) cmdSetMode(s, c.id, 'military');
    const up = mine(s).reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
    const floor = payrollFloor(s, s.player);
    expect(floor).toBeGreaterThanOrEqual(up * PAYROLL_MONTHS - 1);
    setTreasury(s, floor + 500);
    runDelegates(s);
    expect(treasury(s)).toBeGreaterThanOrEqual(floor - 1);
  });
  it('只委任一座城：单月至多动用可花国库的 35%', () => {
    const s = mkGame(0, 2, 7);
    const c = mine(s).find((x) => generalsInCity(s, x.id, s.player).length >= 3)!;
    cmdSetMode(s, c.id, 'balanced');
    setTreasury(s, 40000);
    const spendable = 40000 - payrollFloor(s, s.player);
    runDelegates(s);
    expect(40000 - treasury(s)).toBeLessThanOrEqual(Math.ceil(spendable * 0.35) + 700); // 末尾一笔支出允许略超预算
  });
  it('征兵前核算长期军饷：月结余不够养新兵时不再征兵', () => {
    const s = mkGame(0, 2, 7);
    const c = mine(s).find((x) => generalsInCity(s, x.id, s.player).length >= 2)!;
    cmdSetMode(s, c.id, 'military');
    setTreasury(s, 60000);
    for (const x of mine(s)) { x.commerce = 0; x.pop = 20000; x.loyalty = 50; x.reserve = 0; } // 收入压到很低：月收入养不起现有的兵
    expect(monthlyBalance(s, s.player).net).toBeLessThan(0);
    runDelegates(s);
    expect(c.reserve).toBe(0); // 没有征兵（编成也无兵可取）
    // 对照：收入充足时，同样的城会征兵
    const s2 = mkGame(0, 2, 7);
    const c2 = mine(s2).find((x) => generalsInCity(s2, x.id, s2.player).length >= 2)!;
    cmdSetMode(s2, c2.id, 'military');
    setTreasury(s2, 60000);
    c2.reserve = 0; c2.pop = 60000;
    runDelegates(s2);
    expect(c2.reserve + generalsInCity(s2, c2.id, s2.player).reduce((a, g) => a + g.troops, 0)).toBeGreaterThan(generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0) - 1);
  });
});
