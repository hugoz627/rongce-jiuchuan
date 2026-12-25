/** 战场 AI：每秒调用一次，给己方各组下达命令并择机放技能。 */
import { Battle, Group, Order } from './battle';
import { SKILLS } from '../data/skills';
import { Personality } from '../data/factions';

const DEFAULT_P: Personality = { aggr: 0.5, econ: 0.5, caution: 0.5, recruit: 0.5, mercy: 0.5 };

function groupStrength(b: Battle, g: Group): number {
  let s = 0;
  for (const e of g.ents) if (!e.dead && !e.fled && !e.isSummon) s += (e.isHero ? 6 : g.per / b.per) * (e.hp / e.maxHp);
  return s;
}

export function battleAI(b: Battle, side: 0 | 1, p: Personality = DEFAULT_P): void {
  const mine = b.groups.filter((g) => g.side === side && g.status === 'active');
  const foes = b.groups.filter((g) => g.side !== side && g.status === 'active');
  let myS = 0;
  let foeS = 0;
  for (const g of mine) myS += groupStrength(b, g);
  for (const g of foes) foeS += groupStrength(b, g);
  const queuedMine = b.groups.filter((g) => g.side === side && g.status === 'queued').reduce((a, g) => a + g.gen.troops / b.per, 0);
  const queuedFoe = b.groups.filter((g) => g.side !== side && g.status === 'queued').reduce((a, g) => a + g.gen.troops / b.per, 0);
  const ratio = (myS + queuedMine * 0.8) / Math.max(1, foeS + queuedFoe * 0.8);
  const siege = b.setup.siege;
  const isDefender = !!siege && siege.defenderSide === side;
  const gate = b.gate;

  for (const g of mine) {
    if (g.routed) continue;
    const sA = groupStrength(b, g);
    const frac = sA / Math.max(1, (g.sprites0 * g.per) / b.per + 6);
    let order: Order = 'advance';
    if (isDefender && gate && !gate.broken) {
      // 守城：据墙固守；敌军虚弱且我军占优时才出击
      order = ratio > 2.6 && b.time > 40 ? 'advance' : 'hold';
      // 远程/术士守军始终据守
    } else if (isDefender && gate && gate.broken) {
      order = ratio > 1.3 ? 'advance' : 'hold';
    }
    // 受挫则后退/撤退
    const weak = frac < 0.28 || g.morale < 28;
    if (weak && ratio < 0.8) {
      order = frac < 0.15 && p.caution > 0.4 && g.morale < 20 ? 'flee' : 'fallback';
    } else if (!isDefender || (gate && gate.broken)) {
      if (ratio > 1.5 && g.morale > 55 && p.aggr > 0.3) order = 'charge';
      else if (p.caution > 0.7 && ratio < 0.7) order = 'hold';
    }
    if (isDefender && gate && !gate.broken && ratio > 3.5 && b.time > 20) order = 'charge';
    g.order = order;
    // 将领
    const hero = g.hero;
    if (hero && !hero.dead && !hero.fled) {
      let ho: Group['heroOrder'] = 'follow';
      const enemyHero = foes.find((o) => o.hero && !o.hero.dead && Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) < 260);
      if (enemyHero && g.gen.wu >= 78 && hero.hp > hero.maxHp * 0.6 && !(isDefender && gate && !gate.broken)) ho = 'duel';
      if (hero.hp < hero.maxHp * 0.22 && p.caution > 0.3) ho = 'retreat';
      g.heroOrder = ho;
      // 技能
      for (let i = 0; i < g.gen.skills.length; i++) {
        if (g.cds[i]! > 0) continue;
        if (!b.rng.chance(0.55)) continue; // 出手时机略有先后，避免固定次序让某一方总是先手或后手
        const sk = SKILLS[g.gen.skills[i]!]!;
        if (g.mp < sk.cost) continue;
        if (sk.cost > g.mp * 0.9 && g.mp < g.maxMp * 0.8 && sk.cost > 50) continue; // 大招留到蓄满
        b.castSkill(g.idx, i);
      }
    }
  }
}

/** 双方各决策一次，先后随机 */
export function bothAI(b: Battle, p0?: Personality, p1?: Personality): void {
  if (b.rng.chance(0.5)) { battleAI(b, 0, p0); battleAI(b, 1, p1); } else { battleAI(b, 1, p1); battleAI(b, 0, p0); }
}

/** 完整自动战斗：双方都由 AI 控制 */
export function autoBattle(b: Battle, p0?: Personality, p1?: Personality, dt = 0.1): ReturnType<Battle['runToEnd']> {
  return b.runToEnd(dt, (bb) => bothAI(bb, p0, p1));
}
