/** 横向实时对冲战斗模拟：纯逻辑，不依赖 DOM。 */
import { Rng } from './rng';
import { UNITS, counterMul, UnitDef } from '../data/units';
import { FORMATIONS, Layout } from '../data/formations';
import { SKILLS, SkillDef } from '../data/skills';

export const FIELD_W = 1600;
export const FIELD_H = 380;
export const MAX_ACTIVE = 3;
export const BATTLE_TIME_LIMIT = 260;
export type Order = 'advance' | 'hold' | 'fallback' | 'charge' | 'flee';
export type HeroOrder = 'follow' | 'duel' | 'hold' | 'retreat';
export type Terrain = 'plain' | 'forest' | 'hill' | 'river';

export interface BGeneral {
  id: number;
  name: string;
  wu: number;
  zhi: number;
  lv: number;
  maxHp: number;
  maxMp: number;
  unit: number;
  troops: number;
  formation: number;
  skills: number[];
  spdBonus: number;
  female?: boolean;
  atkMul?: number; // 羁绊与性格带来的攻击倍率加成（如 0.07 = +7%）
  defMul?: number;
  moraleBonus?: number;
  mpRegen?: number;
}
export interface BSide {
  faction: number;
  generals: BGeneral[];
  player: boolean;
}
export interface BattleSetup {
  seed: number;
  kind: 'field' | 'siege';
  terrain: Terrain;
  sides: [BSide, BSide];
  siege?: { defenderSide: 0 | 1; wall: number; cityName: string };
  title: string;
}

export interface Ent {
  id: number;
  gi: number; // 所属 group 下标
  side: 0 | 1;
  unit: number;
  isHero: boolean;
  isSummon: boolean;
  x: number; y: number; px: number; py: number;
  hp: number; maxHp: number; atk: number; def: number; spd: number; range: number; cd: number; cdLeft: number;
  tgt: Ent | null; tgtT: number;
  stun: number; slow: number; slowT: number;
  atkUp: number; atkUpT: number; defUp: number; defUpT: number; spdUp: number; spdUpT: number;
  atkDn: number; atkDnT: number; defDn: number; defDnT: number;
  dotP: number; dotT: number; ttl: number;
  dead: boolean; deadT: number; fled: boolean; hit: number; atkAnim: number; anim: number;
  heroOrder: HeroOrder;
}

export interface Group {
  idx: number;
  side: 0 | 1;
  gen: BGeneral;
  status: 'queued' | 'active' | 'done';
  slot: number;
  order: Order;
  heroOrder: HeroOrder;
  morale: number;
  routed: boolean;
  hero: Ent | null;
  ents: Ent[];
  per: number;
  startTroops: number;
  sprites0: number;
  kills: number;
  heroKills: number;
  mp: number;
  maxMp: number;
  cds: number[];
  heroDown: boolean;
  heroFled: boolean;
  enterT: number;
}

export type FxKind = string;
export interface Fx {
  kind: FxKind;
  x: number; y: number; x2: number; y2: number;
  r: number; w: number; dir: number; color: string;
  t: number; dur: number; seed: number;
}

export interface GateState { x: number; hp: number; maxHp: number; broken: boolean; attSide: 0 | 1; y: number; half: number; flash: number }

export interface GeneralResult {
  id: number;
  troops: number;
  state: 'ok' | 'down' | 'fled';
  kills: number;
  heroKills: number;
}
export interface BattleResult {
  winner: 0 | 1;
  reason: 'annihilation' | 'rout' | 'timeout' | 'retreat';
  generals: GeneralResult[];
  lost: [number, number];
  time: number;
  gateBroken: boolean;
}

interface Pending { t: number; g: Group; sk: SkillDef; cx: number; cy: number; dir: number; hit: number }

export class Battle {
  setup: BattleSetup;
  rng: Rng;
  time = 0;
  groups: Group[] = [];
  alive: [Ent[], Ent[]] = [[], []];
  dying: Ent[] = [];
  fx: Fx[] = [];
  events: string[] = [];
  /** 人物台词事件：由界面按人物设定取词展示 */
  speeches: Array<{ gi: number; kind: 'enter' | 'skill' | 'fall' }> = [];
  gate: GateState | null = null;
  result: BattleResult | null = null;
  aiSide: [boolean, boolean] = [true, false];
  per = 10;
  k = 1;
  nextId = 1;
  private pending: Pending[] = [];
  private towerT = 0;
  private endCheckT = 0;
  private spawnWait: [number, number] = [0, 0];
  private terrainMods = { cavAtk: 1, cavSpd: 1, rangedAtk: 1, rangedRange: 1, spd: 1, def: 1 };
  initialTroops: [number, number] = [0, 0];

  constructor(setup: BattleSetup) {
    this.setup = setup;
    this.rng = new Rng(setup.seed);
    this.aiSide = [!setup.sides[0].player, !setup.sides[1].player];
    const total = setup.sides[0].generals.concat(setup.sides[1].generals).reduce((a, g) => a + g.troops, 0);
    this.per = Math.max(10, Math.ceil(total / 520));
    this.k = this.per / 10;
    const t = setup.terrain;
    if (t === 'forest') this.terrainMods = { cavAtk: 0.85, cavSpd: 0.85, rangedAtk: 0.9, rangedRange: 0.9, spd: 0.97, def: 1.05 };
    else if (t === 'hill') this.terrainMods = { cavAtk: 0.95, cavSpd: 0.85, rangedAtk: 1.05, rangedRange: 1.15, spd: 0.95, def: 1 };
    else if (t === 'river') this.terrainMods = { cavAtk: 0.9, cavSpd: 0.9, rangedAtk: 1, rangedRange: 1, spd: 0.92, def: 1 };
    for (const side of [0, 1] as const) {
      this.initialTroops[side] = setup.sides[side].generals.reduce((a, g) => a + g.troops, 0);
      setup.sides[side].generals.forEach((gen) => {
        const g: Group = {
          idx: this.groups.length, side, gen, status: 'queued', slot: -1, order: 'advance', heroOrder: 'follow', morale: 70 + Math.min(20, (gen.lv + gen.wu / 10) * 0.8) + (gen.moraleBonus ?? 0),
          routed: false, hero: null, ents: [], per: this.per, startTroops: gen.troops, sprites0: 0, kills: 0, heroKills: 0,
          mp: gen.maxMp * 0.6, maxMp: gen.maxMp, cds: gen.skills.map(() => 0), heroDown: false, heroFled: false, enterT: 0,
        };
        this.groups.push(g);
      });
    }
    if (setup.kind === 'siege' && setup.siege) {
      const ds = setup.siege.defenderSide;
      const wx = ds === 1 ? FIELD_W - 400 : 400;
      const maxHp = (260 + setup.siege.wall * 3.2) * this.k;
      this.gate = { x: wx, hp: maxHp, maxHp, broken: false, attSide: (1 - ds) as 0 | 1, y: FIELD_H / 2, half: 70, flash: 0 };
    }
    if (setup.siege) for (const g of this.groups) if (g.side === setup.siege.defenderSide) g.order = 'hold';
    for (const side of [0, 1] as const) this.fillSlots(side, true);
  }

  // ---------- 出战 ----------
  private fillSlots(side: 0 | 1, initial = false): void {
    const act = this.groups.filter((g) => g.side === side && g.status === 'active');
    const used = new Set(act.map((g) => g.slot));
    for (let slot = 0; slot < MAX_ACTIVE; slot++) {
      if (used.has(slot)) continue;
      const next = this.groups.find((g) => g.side === side && g.status === 'queued');
      if (!next) break;
      if (!initial && this.spawnWait[side] > 0) break;
      this.spawnGroup(next, slot, initial);
      used.add(slot);
      if (!initial) this.spawnWait[side] = 3;
    }
  }

  private spawnGroup(g: Group, slot: number, initial: boolean): void {
    g.status = 'active';
    g.slot = slot;
    g.enterT = this.time;
    const gen = g.gen;
    const u = UNITS[gen.unit]!;
    const fm = FORMATIONS[gen.formation] ?? FORMATIONS[0]!;
    const n = Math.ceil(gen.troops / this.per);
    g.sprites0 = n;
    const siege = this.setup.siege;
    const isDef = siege && siege.defenderSide === g.side;
    const dir = g.side === 0 ? 1 : -1;
    const bandH = FIELD_H / MAX_ACTIVE;
    const bandY = 18 + slot * ((FIELD_H - 36) / MAX_ACTIVE);
    const bh = Math.min(bandH - 8, 108);
    // 基准位置
    let baseX: number;
    if (isDef && this.gate) baseX = g.side === 1 ? this.gate.x + 40 : this.gate.x - 40;
    else baseX = g.side === 0 ? (initial ? 60 : -20) : (initial ? FIELD_W - 60 : FIELD_W + 20);
    const pos = layoutPositions(fm.layout, n, this.rng);
    const rows = Math.max(1, Math.min(10, Math.round(bh / 11)));
    const spacingX = 12;
    const tm = this.terrainMods;
    const atkMul = (1 + (gen.wu - 60) / 200 + gen.lv * 0.005 + (gen.atkMul ?? 0)) * fm.atk * (u.cavalry ? tm.cavAtk : 1) * (u.ranged ? tm.rangedAtk : 1);
    const defMul = (1 + (gen.zhi - 60) / 300 + (gen.defMul ?? 0)) * fm.def * tm.def;
    const spdMul = fm.spd * tm.spd * (u.cavalry ? tm.cavSpd : 1) * (1 + gen.spdBonus / 100);
    const rangeMul = u.ranged ? tm.rangedRange : 1;
    const k = this.k;
    for (let i = 0; i < n; i++) {
      const p = pos[i]!;
      // p.x: 0 前 -> 1 后；p.y: 0..1
      const col = p.x * Math.ceil(n / rows);
      const x = baseX - dir * (col * spacingX) + (this.rng.next() - 0.5) * 3;
      const y = bandY + p.y * bh + (this.rng.next() - 0.5) * 2;
      const e = this.makeEnt(g, false, u, x, y, 1, atkMul, defMul, spdMul, rangeMul, k);
      g.ents.push(e);
      this.alive[g.side].push(e);
    }
    // 武将
    const hx = baseX + dir * 18;
    const hy = bandY + bh / 2;
    const hero = this.makeHero(g, u, hx, hy, spdMul, rangeMul, fm.def);
    g.hero = hero;
    this.speeches.push({ gi: g.idx, kind: 'enter' });
    g.ents.push(hero);
    this.alive[g.side].push(hero);
    if (!initial) {
      this.events.push('horn');
      this.addFx('banner', hx, hy, 0, 0, 0, 0, dir, '#ffffff', 1.4);
    }
  }

  private makeEnt(g: Group, summon: boolean, u: UnitDef, x: number, y: number, hpFrac: number, atkMul: number, defMul: number, spdMul: number, rangeMul: number, k: number): Ent {
    return {
      id: this.nextId++, gi: g.idx, side: g.side, unit: u.id, isHero: false, isSummon: summon, x, y, px: x, py: y,
      hp: u.hp * k * hpFrac, maxHp: u.hp * k, atk: u.atk * k * atkMul, def: u.def * defMul, spd: u.spd * spdMul * (0.94 + this.rng.next() * 0.12),
      range: u.range * rangeMul, cd: u.cd, cdLeft: this.rng.next() * u.cd, tgt: null, tgtT: this.rng.next() * 0.5, stun: 0, slow: 0, slowT: 0,
      atkUp: 0, atkUpT: 0, defUp: 0, defUpT: 0, spdUp: 0, spdUpT: 0, atkDn: 0, atkDnT: 0, defDn: 0, defDnT: 0, dotP: 0, dotT: 0, ttl: summon ? 20 : 0,
      dead: false, deadT: 0, fled: false, hit: 0, atkAnim: 0, anim: this.rng.next() * 6, heroOrder: 'follow',
    };
  }

  private makeHero(g: Group, u: UnitDef, x: number, y: number, spdMul: number, rangeMul: number, fdef: number): Ent {
    const gen = g.gen;
    const hp = gen.maxHp * 8;
    const e = this.makeEnt(g, false, u, x, y, 1, 1, 1, spdMul * 1.08, rangeMul, 1);
    e.isHero = true;
    e.hp = hp;
    e.maxHp = hp;
    e.atk = (8 + gen.wu * 0.55 + gen.lv * 0.4) * (1 + (gen.atkMul ?? 0));
    e.def = (12 + gen.wu * 0.2 + gen.lv) * fdef;
    e.cd = Math.max(0.7, u.cd * 0.8);
    e.cdLeft = 0;
    return e;
  }

  // ---------- 指令 ----------
  setGroupOrder(gi: number, o: Order): void {
    const g = this.groups[gi];
    if (g && g.status === 'active' && !g.routed) g.order = o;
  }
  setHeroOrder(gi: number, o: HeroOrder): void {
    const g = this.groups[gi];
    if (g && g.status === 'active') g.heroOrder = o;
  }
  setSideOrder(side: 0 | 1, o: Order): void {
    for (const g of this.groups) if (g.side === side && g.status === 'active' && !g.routed) g.order = o;
  }

  addFx(kind: FxKind, x: number, y: number, x2: number, y2: number, r: number, w: number, dir: number, color: string, dur: number): void {
    if (this.fx.length > 260) return;
    this.fx.push({ kind, x, y, x2, y2, r, w, dir, color, t: 0, dur, seed: this.rng.next() });
  }

  // ---------- 主循环 ----------
  step(dt: number): void {
    if (this.result) return;
    this.time += dt;
    this.spawnWait[0] = Math.max(0, this.spawnWait[0] - dt);
    this.spawnWait[1] = Math.max(0, this.spawnWait[1] - dt);
    if (this.gate) this.gate.flash = Math.max(0, this.gate.flash - dt);
    const alive = this.alive;
    // 技力、冷却
    for (const g of this.groups) {
      if (g.status !== 'active') continue;
      if (g.hero && !g.hero.dead && !g.hero.fled) {
        g.mp = Math.min(g.maxMp, g.mp + (1.4 + g.gen.zhi * 0.012) * (1 + (g.gen.mpRegen ?? 0)) * dt);
        for (let i = 0; i < g.cds.length; i++) g.cds[i] = Math.max(0, g.cds[i]! - dt);
      }
    }
    for (const side of [0, 1] as const) {
      const arr = alive[side];
      for (let i = 0; i < arr.length; i++) this.updateEnt(arr[i]!, dt);
    }
    this.separate();
    // 清理死亡
    for (const side of [0, 1] as const) {
      const arr = alive[side];
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        const e = arr[i]!;
        if (e.dead) { this.dying.push(e); continue; }
        if (e.fled) continue;
        arr[w++] = e;
      }
      arr.length = w;
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const e = this.dying[i]!;
      e.deadT += dt;
      if (e.deadT > 0.9) this.dying.splice(i, 1);
    }
    // 延迟技能
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i]!;
      p.t -= dt;
      if (p.t <= 0) { this.pending.splice(i, 1); this.applySkillArea(p.g, p.sk, p.cx, p.cy, p.dir, p.hit); }
    }
    // 箭塔
    if (this.gate && !this.gate.broken) {
      this.towerT -= dt;
      if (this.towerT <= 0) {
        this.towerT = 2.2;
        this.fireTowers();
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      f.t += dt;
      if (f.t >= f.dur) this.fx.splice(i, 1);
    }
    this.updateGroups(dt);
    this.endCheckT -= dt;
    if (this.endCheckT <= 0) { this.endCheckT = 0.4; this.checkEnd(); }
  }

  private updateGroups(dt: number): void {
    for (const g of this.groups) {
      if (g.status !== 'active') continue;
      let soldiers = 0;
      for (const e of g.ents) if (!e.dead && !e.fled && !e.isSummon && !e.isHero) soldiers++;
      const heroGone = !g.hero || g.hero.dead || g.hero.fled;
      if (g.hero && g.hero.dead) g.heroDown = true;
      if (g.hero && g.hero.fled && !g.hero.dead) g.heroFled = true;
      if (this.time - g.enterT > 0 && Math.floor(this.time) !== Math.floor(this.time - dt)) g.ents = g.ents.filter((e) => !e.dead || e.deadT < 1);
      if (soldiers === 0 && heroGone) {
        g.status = 'done';
        this.fillSlots(g.side);
        continue;
      }
      if (!g.routed && g.morale <= 0) {
        g.routed = true;
        g.order = 'flee';
        this.events.push('rout');
      }
      if (g.heroOrder === 'retreat' && g.hero && !g.hero.dead && !g.hero.fled) { /* 在 updateEnt 处理 */ }
      if (!g.routed) g.morale = Math.min(100, g.morale + 0.02);
    }
    for (const side of [0, 1] as const) if (this.groups.some((g) => g.side === side && g.status === 'queued')) this.fillSlots(side);
  }

  private fireTowers(): void {
    const gate = this.gate!;
    const defSide = (1 - gate.attSide) as 0 | 1;
    const wall = this.setup.siege!.wall;
    const n = 1 + Math.floor(wall / 140);
    const foes = this.alive[gate.attSide];
    if (!foes.length) return;
    for (let i = 0; i < n; i++) {
      // 在城墙附近选目标
      let best: Ent | null = null;
      let bd = 330 * 330;
      const ty = FIELD_H * (0.2 + 0.6 * ((i + 0.5) / n));
      for (const f of foes) {
        if (f.dead) continue;
        const d = (f.x - gate.x) ** 2 + (f.y - ty) ** 2 * 0.5;
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        this.damage(null, best, (12 + wall / 35) * this.k, 1, defSide);
        this.addFx('arrow', gate.x, ty, best.x, best.y, 0, 0, 0, '#e8d8a0', 0.3);
      }
    }
    this.events.push('shoot');
  }

  // ---------- 单位 ----------
  private updateEnt(e: Ent, dt: number): void {
    if (e.dead) return;
    e.px = e.x; e.py = e.y;
    const g = this.groups[e.gi]!;
    e.anim += dt;
    e.hit = Math.max(0, e.hit - dt);
    e.atkAnim = Math.max(0, e.atkAnim - dt);
    if (e.ttl > 0 && e.isSummon) { e.ttl -= dt; if (e.ttl <= 0) { e.dead = true; return; } }
    // 状态计时
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
    if (e.atkUpT > 0) { e.atkUpT -= dt; if (e.atkUpT <= 0) e.atkUp = 0; }
    if (e.defUpT > 0) { e.defUpT -= dt; if (e.defUpT <= 0) e.defUp = 0; }
    if (e.spdUpT > 0) { e.spdUpT -= dt; if (e.spdUpT <= 0) e.spdUp = 0; }
    if (e.atkDnT > 0) { e.atkDnT -= dt; if (e.atkDnT <= 0) e.atkDn = 0; }
    if (e.defDnT > 0) { e.defDnT -= dt; if (e.defDnT <= 0) e.defDn = 0; }
    if (e.dotT > 0) { e.dotT -= dt; this.damage(null, e, e.dotP * dt, 0, (1 - e.side) as 0 | 1, true); if (e.dead) return; }
    e.cdLeft -= dt;
    if (e.stun > 0) { e.stun -= dt; return; }

    // 命令解析
    let order: Order = g.order;
    if (e.isHero) {
      if (g.heroOrder === 'retreat') order = 'flee';
      else if (g.heroOrder === 'hold') order = 'hold';
    }
    const charging = order === 'charge';
    const dirFwd = e.side === 0 ? 1 : -1;
    const spdNow = e.spd * (1 + e.spdUp) * (1 - e.slow) * (charging ? 1.25 : 1) * (order === 'flee' ? 1.1 : 1);

    if (order === 'flee') {
      e.tgt = null;
      this.moveBy(e, -dirFwd * spdNow * dt, 0);
      if ((e.side === 0 && e.x < -30) || (e.side === 1 && e.x > FIELD_W + 30)) { e.fled = true; }
      return;
    }
    // 目标选择
    e.tgtT -= dt;
    if (!e.tgt || e.tgt.dead || e.tgt.fled || e.tgtT <= 0) {
      e.tgt = this.findTarget(e, g, order);
      e.tgtT = 0.35 + this.rng.next() * 0.25;
    }
    const t = e.tgt;
    const reach = e.range + (e.isHero ? 4 : 2);
    let moveX = 0;
    let moveY = 0;
    if (t) {
      const dx = t.x - e.x;
      const dy = t.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d <= reach) {
        if (e.cdLeft <= 0) this.attack(e, g, t);
      } else if (order !== 'hold' || d < e.range + 90) {
        const stepLen = Math.min(spdNow * dt, Math.max(0, d - reach * 0.9));
        const inv = 1 / (d || 1);
        moveX = dx * inv * stepLen;
        moveY = dy * inv * stepLen;
      }
    } else {
      // 无目标
      if (this.gate && !this.gate.broken && e.side === this.gate.attSide && !e.isSummon && order !== 'fallback') {
        // 攻城：靠近城墙攻击
        const gx = this.gate.x - dirFwd * (e.range > 60 ? e.range * 0.8 : 6);
        const dist = (gx - e.x) * dirFwd;
        if (dist > 4) { moveX = dirFwd * Math.min(dist, spdNow * dt); }
        else if (e.cdLeft <= 0 && UNITS[e.unit]!.siege > 0) this.hitGate(e);
        if (e.range > 60) moveY = (this.gate.y - e.y) * Math.min(1, dt * 0.5);
      } else if (order === 'advance' || charging) {
        moveX = dirFwd * spdNow * dt;
        // 门破后向缺口汇聚
        if (this.gate && this.gate.broken) moveY = Math.sign(this.gate.y - e.y) * Math.min(Math.abs(this.gate.y - e.y), spdNow * dt * 0.5);
      } else if (order === 'fallback') {
        const home = e.side === 0 ? 180 : FIELD_W - 180;
        const dist = (home - e.x) * dirFwd;
        if (dist < -6) moveX = dirFwd * Math.max(dist, -spdNow * dt * 0.8);
      }
    }
    if (order === 'fallback' && t) {
      // 后退：如果有敌近身，边打边退
      const dx = t.x - e.x;
      if (Math.abs(dx) < e.range + 8) {
        moveX = -dirFwd * spdNow * dt * 0.6;
        moveY = 0;
      }
    }
    if (moveX || moveY) this.moveBy(e, moveX, moveY);
  }

  private moveBy(e: Ent, dx: number, dy: number): void {
    let nx = e.x + dx;
    let ny = e.y + dy;
    ny = Math.max(10, Math.min(FIELD_H - 10, ny));
    const gate = this.gate;
    if (gate) {
      const a = e.x - gate.x;
      const b = nx - gate.x;
      if (a * b <= 0 && a !== b) {
        const through = gate.broken && Math.abs(ny - gate.y) < gate.half;
        if (!through) {
          nx = gate.x + (a < 0 ? -3 : 3);
          if (gate.broken) ny += Math.sign(gate.y - ny) * Math.abs(dx) * 0.6;
        }
      }
    }
    e.x = nx;
    e.y = ny;
  }

  private findTarget(e: Ent, g: Group, order: Order): Ent | null {
    const foes = this.alive[1 - e.side];
    let best: Ent | null = null;
    let bd = Infinity;
    const u = UNITS[e.unit]!;
    const aggro = order === 'hold' ? e.range + 90 : order === 'fallback' ? e.range + 40 : 5000;
    const aggro2 = aggro * aggro;
    const duel = e.isHero && g.heroOrder === 'duel';
    const wallBlock = this.gate && !this.gate.broken;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]!;
      if (f.dead || f.fled) continue;
      // 城墙阻挡：近战无法越墙攻击远处敌人（距离判定即可）
      const dx = f.x - e.x;
      const dy = (f.y - e.y) * 1.4;
      let d = dx * dx + dy * dy;
      if (d > aggro2) continue;
      if (wallBlock && this.gate && (e.x - this.gate.x) * (f.x - this.gate.x) < 0 && !u.ranged && e.range < 60) {
        // 隔墙的目标：只允许近墙时作为目标（会被墙阻挡，所以不选）
        if (Math.abs(dx) > e.range + 6) continue;
      }
      if (f.isHero) d *= duel ? 0.05 : 0.7;
      if (!e.isHero && UNITS[f.unit]!.counters.includes(e.unit as any)) d *= 1.15;
      if (UNITS[e.unit]!.counters.includes(f.unit as any)) d *= 0.8;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  private attack(e: Ent, g: Group, t: Ent): void {
    const u = UNITS[e.unit]!;
    const spdUp = 1 + (e.atkUp > 0 ? 0.1 : 0);
    e.cdLeft = e.cd / spdUp;
    e.atkAnim = 0.22;
    const mul = (1 + e.atkUp - e.atkDn) * (order_is_charge(g) ? 1.2 : 1);
    let cover = 1;
    if (this.gate && !this.gate.broken && e.side === this.gate.attSide && u.splash === 0) cover = 0.8;
    const dmg = e.atk * Math.max(0.2, mul) * cover;
    if (u.ranged) {
      this.addFx(u.id === 8 ? 'fireball' : 'arrow', e.x, e.y - 4, t.x, t.y - 4, 0, 0, 0, u.id === 8 ? '#ff8a3a' : '#f0e6c0', u.id === 8 ? 0.45 : 0.25);
      if (this.rng.chance(0.06)) this.events.push('shoot');
    } else if (this.rng.chance(0.03)) this.events.push('hit');
    this.damage(e, t, dmg, u.pierce, e.side);
    if (u.splash > 0) {
      const foes = this.alive[1 - e.side];
      for (const f of foes) {
        if (f === t || f.dead) continue;
        if ((f.x - t.x) ** 2 + (f.y - t.y) ** 2 < u.splash * u.splash) this.damage(e, f, dmg * 0.5, u.pierce, e.side, false, true);
      }
      if (u.id === 8) this.addFx('burst', t.x, t.y, 0, 0, u.splash, 0, 0, '#ff9a4a', 0.4);
    }
    if (e.isHero) {
      // 顺劈
      const foes = this.alive[1 - e.side];
      let c = 0;
      for (const f of foes) {
        if (f === t || f.dead) continue;
        if ((f.x - t.x) ** 2 + (f.y - t.y) ** 2 < 26 * 26) { this.damage(e, f, dmg * 0.55, u.pierce, e.side); if (++c >= 2) break; }
      }
    }
  }

  private hitGate(e: Ent): void {
    const gate = this.gate!;
    const u = UNITS[e.unit]!;
    e.cdLeft = e.cd;
    e.atkAnim = 0.22;
    const dmg = e.atk * u.siege * (e.isHero ? 0.6 : 1) * (1 + e.atkUp);
    gate.hp -= dmg;
    gate.flash = 0.15;
    if (this.rng.chance(0.05)) this.events.push('gatehit');
    if (gate.hp <= 0 && !gate.broken) {
      gate.broken = true;
      gate.hp = 0;
      this.events.push('gatebreak');
      this.addFx('quake', gate.x, gate.y, 0, 0, 120, 0, 0, '#d8b070', 1.2);
    }
  }

  /** 伤害结算 */
  damage(att: Ent | null, tgt: Ent, raw: number, pierce: number, attSide: 0 | 1, dot = false, _splash = false): void {
    if (tgt.dead) return;
    const def = Math.max(0, tgt.def * (1 + tgt.defUp - tgt.defDn) * (1 - pierce));
    let mul = 100 / (100 + def * 4);
    if (att) mul *= counterMul(att.unit as any, tgt.unit as any);
    const dmg = raw * mul;
    if (!dot) tgt.hit = 0.12;
    tgt.hp -= dmg;
    if (tgt.hp <= 0) {
      tgt.dead = true;
      tgt.deadT = 0;
      this.onDeath(att, tgt, attSide);
    }
  }

  private onDeath(att: Ent | null, tgt: Ent, attSide: 0 | 1): void {
    const g = this.groups[tgt.gi]!;
    if (tgt.isHero) this.speeches.push({ gi: tgt.gi, kind: 'fall' });
    if (!tgt.isSummon) g.morale -= tgt.isHero ? 38 : 0.9 * (10 / this.per) * 1.0 + 0.1;
    if (att) {
      const ag = this.groups[att.gi]!;
      if (!tgt.isSummon) { ag.kills += this.per; if (tgt.isHero) ag.heroKills++; }
      ag.morale = Math.min(100, ag.morale + 0.15);
    } else {
      // 塔/持续伤害：给对方最近 group 记战功
      const ag = this.groups.find((x) => x.side === attSide && x.status === 'active');
      if (ag && !tgt.isSummon) ag.kills += this.per;
    }
    if (this.events.length < 40 && this.rng.chance(0.1)) this.events.push(tgt.isHero ? 'herodown' : 'die');
  }

  private gridHead = new Int32Array(0);
  private gridNext = new Int32Array(0);
  private sepList: Ent[] = [];

  /** 邻近分离，避免叠成一团 */
  private separate(): void {
    const cell = 14;
    const cols = Math.ceil((FIELD_W + 80) / cell);
    const rows = Math.ceil(FIELD_H / cell) + 2;
    if (this.gridHead.length !== cols * rows) this.gridHead = new Int32Array(cols * rows);
    this.gridHead.fill(-1);
    const list = this.sepList;
    list.length = 0;
    for (const side of [0, 1] as const) for (const e of this.alive[side]) list.push(e);
    if (this.gridNext.length < list.length) this.gridNext = new Int32Array(list.length * 2);
    const head = this.gridHead;
    const next = this.gridNext;
    const keyOf = (e: Ent) => Math.max(0, Math.min(rows - 1, Math.floor(e.y / cell))) * cols + Math.max(0, Math.min(cols - 1, Math.floor((e.x + 40) / cell)));
    for (let i = 0; i < list.length; i++) {
      const k = keyOf(list[i]!);
      next[i] = head[k]!;
      head[k] = i;
    }
    const gate = this.gate;
    for (let i = 0; i < list.length; i++) {
      const e = list[i]!;
      const cx = Math.max(1, Math.min(cols - 2, Math.floor((e.x + 40) / cell)));
      const cy = Math.max(1, Math.min(rows - 2, Math.floor(e.y / cell)));
      let px = 0;
      let py = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          let j = head[(cy + oy) * cols + cx + ox]!;
          while (j >= 0) {
            if (j !== i) {
              const o = list[j]!;
              const dx = e.x - o.x;
              const dy = e.y - o.y;
              const d2 = dx * dx + dy * dy;
              const r = e.isHero || o.isHero ? 11 : 8;
              if (d2 < r * r) {
                const d = Math.sqrt(d2) || 0.01;
                const push = (r - d) * 0.22;
                px += (dx / d || (e.id % 2 ? 1 : -1)) * push;
                py += (dy / d || 0.5) * push;
              }
            }
            j = next[j]!;
          }
        }
      }
      if (px || py) {
        e.x += Math.max(-1.5, Math.min(1.5, px));
        e.y = Math.max(10, Math.min(FIELD_H - 10, e.y + Math.max(-1.5, Math.min(1.5, py))));
        if (gate && !gate.broken) {
          // 城门未破：双方都不能被挤过城墙
          const leftSide = e.side === gate.attSide ? gate.attSide === 0 : gate.attSide === 1;
          if (leftSide && e.x > gate.x - 3) e.x = gate.x - 3;
          else if (!leftSide && e.x < gate.x + 3) e.x = gate.x + 3;
        }
      }
    }
  }

  // ---------- 武将技 ----------
  heroSkills(gi: number): Array<{ id: number; def: SkillDef; ready: boolean; cd: number }> {
    const g = this.groups[gi]!;
    return g.gen.skills.map((id, i) => ({ id, def: SKILLS[id]!, cd: g.cds[i]!, ready: g.cds[i]! <= 0 && g.mp >= SKILLS[id]!.cost }));
  }

  /** 为技能规划目标点；无意义（无目标）返回 null */
  planSkill(g: Group, sk: SkillDef): { cx: number; cy: number; dir: number } | null {
    const hero = g.hero;
    if (!hero || hero.dead || hero.fled) return null;
    const dirSide = g.side === 0 ? 1 : -1;
    const foes = this.alive[1 - g.side];
    const allies = this.alive[g.side];
    if (sk.kind === 'aid' || sk.shape === 'self' || sk.shape === 'screen') {
      if (sk.kind === 'aid') {
        let near = 0;
        for (const a of allies) if (!a.dead && (a.x - hero.x) ** 2 + (a.y - hero.y) ** 2 < sk.radius * sk.radius) near++;
        if (near < 2) return null;
        if (sk.heal) {
          let hurt = 0;
          for (const a of allies) if (!a.dead && a.hp < a.maxHp * 0.75 && (sk.shape === 'screen' || (a.x - hero.x) ** 2 + (a.y - hero.y) ** 2 < sk.radius * sk.radius)) hurt++;
          if (hurt < 3) return null;
        }
        return { cx: hero.x, cy: hero.y, dir: dirSide };
      }
      let n = 0;
      for (const f of foes) if (!f.dead && (f.x - hero.x) ** 2 + (f.y - hero.y) ** 2 < sk.radius * sk.radius) n++;
      if (n < 1) {
        // 增益型自身技（无伤害）可以在交战时放
        if (sk.power === 0 && (sk.atkUp || sk.defUp || sk.spdUp)) return foes.some((f) => Math.abs(f.x - hero.x) < 260) ? { cx: hero.x, cy: hero.y, dir: dirSide } : null;
        return null;
      }
      return { cx: hero.x, cy: hero.y, dir: dirSide };
    }
    // 方向性/圆形：找最佳目标
    let best = -1;
    let bx = hero.x;
    let by = hero.y;
    let bdir = dirSide;
    const cand: Ent[] = [];
    for (const f of foes) {
      if (f.dead) continue;
      const dd = (f.x - hero.x) ** 2 + (f.y - hero.y) ** 2;
      const lim = sk.reach + sk.radius + 10;
      if (dd < lim * lim) cand.push(f);
    }
    if (!cand.length) return null;
    const sample = cand.length > 24 ? cand.filter((_, i) => i % Math.ceil(cand.length / 24) === 0) : cand;
    if (sk.shape === 'circle') {
      for (const c of sample) {
        let cx = c.x;
        let cy = c.y;
        const dd = Math.hypot(cx - hero.x, cy - hero.y);
        if (dd > sk.reach) { cx = hero.x + ((cx - hero.x) / dd) * sk.reach; cy = hero.y + ((cy - hero.y) / dd) * sk.reach; }
        let n = 0;
        for (const f of cand) if ((f.x - cx) ** 2 + (f.y - cy) ** 2 < sk.radius * sk.radius) n++;
        if (n > best) { best = n; bx = cx; by = cy; }
      }
    } else {
      // line / cone：朝向最近敌人
      let near = sample[0]!;
      let nd = Infinity;
      for (const c of sample) { const d = (c.x - hero.x) ** 2 + (c.y - hero.y) ** 2; if (d < nd) { nd = d; near = c; } }
      bdir = Math.atan2(near.y - hero.y, near.x - hero.x);
      if (Math.abs(near.x - hero.x) < 1 && Math.abs(near.y - hero.y) < 1) bdir = dirSide > 0 ? 0 : Math.PI;
      bx = hero.x; by = hero.y;
      best = 0;
      for (const f of cand) if (inShape(sk, hero.x, hero.y, bdir, f.x, f.y)) best++;
      // line/cone 的 dir 用弧度；其它用 ±1
      if (best < 1) return null;
      return { cx: bx, cy: by, dir: bdir };
    }
    if (best < 1) return null;
    return { cx: bx, cy: by, dir: dirSide };
  }

  castSkill(gi: number, slot: number): boolean {
    const g = this.groups[gi];
    if (!g || g.status !== 'active' || !g.hero || g.hero.dead || g.hero.fled || g.hero.stun > 0) return false;
    const id = g.gen.skills[slot];
    if (id === undefined) return false;
    const sk = SKILLS[id]!;
    if (g.cds[slot]! > 0 || g.mp < sk.cost) return false;
    const plan = this.planSkill(g, sk);
    if (!plan) return false;
    g.mp -= sk.cost;
    g.cds[slot] = sk.cd;
    this.events.push('skill');
    this.speeches.push({ gi, kind: 'skill' });
    const hero = g.hero;
    const hits = sk.hits ?? 1;
    // 视觉
    const lineEnd = sk.shape === 'line' || sk.shape === 'cone';
    const ex = lineEnd ? hero.x + Math.cos(plan.dir) * sk.reach : plan.cx;
    const ey = lineEnd ? hero.y + Math.sin(plan.dir) * sk.reach : plan.cy;
    this.addFx(sk.vfx, hero.x, hero.y, ex, ey, sk.shape === 'circle' ? sk.radius : sk.shape === 'screen' ? sk.radius : sk.radius, sk.radius, lineEnd ? plan.dir : plan.dir, sk.color, sk.delay ? sk.delay + 0.7 : 0.9 + (hits > 1 ? hits * 0.15 : 0));
    this.addFx('cast', hero.x, hero.y, 0, 0, 30, 0, 0, sk.color, 0.5);
    if (sk.dash) {
      const ang = lineEnd ? plan.dir : (g.side === 0 ? 0 : Math.PI);
      let nx = hero.x + Math.cos(ang) * sk.dash;
      const ny = Math.max(10, Math.min(FIELD_H - 10, hero.y + Math.sin(ang) * sk.dash));
      if (this.gate && !this.gate.broken) {
        const gx = this.gate.x + (g.side === this.gate.attSide ? -4 : 4);
        if ((hero.x - this.gate.x) * (nx - this.gate.x) < 0) nx = gx;
      }
      this.applySkillArea(g, sk, hero.x, hero.y, ang, 1);
      hero.x = nx; hero.y = ny; hero.px = nx; hero.py = ny;
    } else {
      const delay = sk.delay ?? 0;
      for (let h = 0; h < hits; h++) {
        const when = delay + h * 0.35;
        if (when <= 0) this.applySkillArea(g, sk, plan.cx, plan.cy, plan.dir, hits);
        else this.pending.push({ t: when, g, sk, cx: plan.cx, cy: plan.cy, dir: plan.dir, hit: hits });
      }
    }
    return true;
  }

  private applySkillArea(g: Group, sk: SkillDef, cx: number, cy: number, dir: number, hits: number): void {
    const hero = g.hero;
    if (!hero) return;
    const base = (sk.kind === 'zhi' ? 8 + g.gen.zhi * 0.55 + g.gen.lv * 0.4 : hero.atk) * (0.6 + 0.4 * this.k);
    const ox = sk.shape === 'line' || sk.shape === 'cone' ? hero.x : cx;
    const oy = sk.shape === 'line' || sk.shape === 'cone' ? hero.y : cy;
    const foes = this.alive[1 - g.side];
    const allies = this.alive[g.side];
    const fmRes = (e: Ent) => 1 - (FORMATIONS[this.groups[e.gi]!.gen.formation]?.aoeResist ?? 0);
    const test = (e: Ent) => {
      if (e.dead) return false;
      if (sk.shape === 'screen') return (e.x - hero.x) ** 2 + (e.y - hero.y) ** 2 <= sk.radius * sk.radius || sk.kind === 'aid' || sk.power > 0;
      if (sk.shape === 'self') return (e.x - hero.x) ** 2 + (e.y - hero.y) ** 2 <= sk.radius * sk.radius;
      if (sk.shape === 'circle') return (e.x - cx) ** 2 + (e.y - cy) ** 2 <= sk.radius * sk.radius;
      return inShape(sk, ox, oy, dir, e.x, e.y);
    };
    if (sk.power > 0 || sk.stun || sk.slow || sk.atkDown || sk.defDown || sk.dot || sk.knock) {
      let healed = 0;
      for (const f of foes) {
        if (!test(f)) continue;
        const res = fmRes(f);
        if (sk.power > 0) {
          const dmg = (base * sk.power * res) / (hits > 1 ? 1 : 1);
          const before = f.hp;
          this.damage(hero, f, dmg, 0.3, g.side, false, true);
          healed += Math.max(0, before - Math.max(0, f.hp)) * (sk.lifesteal ?? 0);
        }
        if (sk.stun && !f.dead) f.stun = Math.max(f.stun, sk.stun * (f.isHero ? 0.5 : 1));
        if (sk.slow && !f.dead) { f.slow = Math.max(f.slow, sk.slow); f.slowT = sk.slowDur ?? 4; }
        if (sk.atkDown && !f.dead) { f.atkDn = Math.max(f.atkDn, sk.atkDown); f.atkDnT = sk.debuffDur ?? 5; }
        if (sk.defDown && !f.dead) { f.defDn = Math.max(f.defDn, sk.defDown); f.defDnT = sk.debuffDur ?? 5; }
        if (sk.dot && !f.dead) { f.dotP = Math.max(f.dotP, base * sk.dot * res); f.dotT = Math.max(f.dotT, sk.dotDur ?? 3); }
        if (sk.knock && !f.dead) {
          const away = Math.atan2(f.y - oy, f.x - ox);
          this.moveBy(f, Math.cos(away) * sk.knock * (f.isHero ? 0.4 : 1), Math.sin(away) * sk.knock * 0.3);
        }
      }
      if (healed > 0 && !hero.dead) hero.hp = Math.min(hero.maxHp, hero.hp + healed);
    }
    if (sk.heal || sk.atkUp || sk.defUp || sk.spdUp || sk.morale || sk.mpGain) {
      for (const a of allies) {
        if (!test(a)) continue;
        if (sk.heal) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * sk.heal);
        if (sk.atkUp) { a.atkUp = Math.max(a.atkUp, sk.atkUp); a.atkUpT = sk.buffDur ?? 6; }
        if (sk.defUp) { a.defUp = Math.max(a.defUp, sk.defUp); a.defUpT = sk.buffDur ?? 6; }
        if (sk.spdUp) { a.spdUp = Math.max(a.spdUp, sk.spdUp); a.spdUpT = sk.buffDur ?? 6; }
      }
      if (sk.morale) for (const og of this.groups) if (og.side === g.side && og.status === 'active' && !og.routed) og.morale = Math.min(100, og.morale + sk.morale);
      if (sk.mpGain) g.mp = Math.min(g.maxMp, g.mp + sk.mpGain);
    }
    if (sk.summon && hits >= 1) {
      const u = UNITS[0]!;
      for (let i = 0; i < sk.summon; i++) {
        const x = hero.x + (g.side === 0 ? 24 : -24) + (this.rng.next() - 0.5) * 30;
        const y = Math.max(12, Math.min(FIELD_H - 12, hero.y + (i - sk.summon / 2) * 9));
        const e = this.makeEnt(g, true, u, x, y, 1, 1.2, 1, 1, 1, this.k);
        e.ttl = sk.buffDur ?? 20;
        g.ents.push(e);
        this.alive[g.side].push(e);
      }
    }
  }

  // ---------- 结束与结算 ----------
  private sideRemaining(side: 0 | 1): { groups: number; troops: number } {
    let groups = 0;
    let troops = 0;
    for (const g of this.groups) {
      if (g.side !== side) continue;
      if (g.status === 'queued') { groups++; troops += g.gen.troops; }
      else if (g.status === 'active') {
        groups++;
        for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) troops += (e.hp / e.maxHp) * this.per;
      }
    }
    return { groups, troops };
  }

  private checkEnd(): void {
    const r0 = this.sideRemaining(0);
    const r1 = this.sideRemaining(1);
    if (r0.groups === 0 || r1.groups === 0) {
      const winner: 0 | 1 = r0.groups === 0 && r1.groups === 0 ? (this.initialTroops[0] >= this.initialTroops[1] ? 0 : 1) : r0.groups === 0 ? 1 : 0;
      this.finish(winner, 'annihilation');
      return;
    }
    // 全军溃走 / 撤退：所有活动 group 都处于撤退或溃败，且无排队
    for (const side of [0, 1] as const) {
      const gs = this.groups.filter((g) => g.side === side && g.status !== 'done');
      if (gs.length && gs.every((g) => g.status === 'active' && (g.order === 'flee' || g.routed))) {
        const present = gs.some((g) => g.ents.some((e) => !e.dead && !e.fled));
        if (!present) { this.finish((1 - side) as 0 | 1, 'retreat'); return; }
      }
    }
    if (this.time >= BATTLE_TIME_LIMIT) {
      if (this.setup.siege) { this.finish(this.setup.siege.defenderSide, 'timeout'); return; }
      this.finish(r0.troops >= r1.troops ? 0 : 1, 'timeout');
    }
  }

  forceEnd(): void {
    if (this.result) return;
    this.time = BATTLE_TIME_LIMIT;
    this.checkEnd();
  }

  private finish(winner: 0 | 1, reason: BattleResult['reason']): void {
    const gens: GeneralResult[] = [];
    const lost: [number, number] = [0, 0];
    for (const g of this.groups) {
      let troops = 0;
      for (const e of g.ents) {
        if (e.isHero || e.isSummon) continue;
        if (!e.dead) troops += (e.hp / e.maxHp) * this.per;
      }
      // 注意：g.ents 在清理时已去掉久死者，这里用 alive 统计更可靠
      troops = 0;
      for (const e of this.alive[g.side]) if (e.gi === g.idx && !e.isHero && !e.isSummon && !e.dead) troops += (e.hp / e.maxHp) * this.per;
      // 已逃走（fled）的士兵不在 alive 中，需从 g.ents 取
      for (const e of g.ents) if (e.fled && !e.isHero && !e.isSummon && !e.dead) troops += (e.hp / e.maxHp) * this.per;
      if (g.status === 'queued') troops = g.gen.troops;
      troops = Math.min(g.gen.troops, Math.round(troops));
      const hero = g.hero;
      let state: GeneralResult['state'] = 'ok';
      if (g.status === 'queued') state = 'ok';
      else if (g.heroDown || (hero && hero.dead)) state = 'down';
      else if (g.heroFled || (hero && hero.fled)) state = 'fled';
      lost[g.side] += g.gen.troops - troops;
      gens.push({ id: g.gen.id, troops, state, kills: g.kills, heroKills: g.heroKills });
    }
    this.result = { winner, reason, generals: gens, lost, time: this.time, gateBroken: !!this.gate?.broken };
    this.events.push(winner === 0 ? 'win' : 'lose');
  }

  /** 无界面快速结算 */
  runToEnd(dt = 0.1, aiTick?: (b: Battle) => void): BattleResult {
    let guard = 0;
    let t = 0;
    while (!this.result && guard++ < 20000) {
      t -= dt;
      if (t <= 0 && aiTick) { aiTick(this); t = 1; }
      this.step(dt);
    }
    if (!this.result) this.forceEnd();
    return this.result!;
  }
}

function order_is_charge(g: Group): boolean {
  return g.order === 'charge';
}

export function inShape(sk: SkillDef, ox: number, oy: number, dir: number, x: number, y: number): boolean {
  const dx = x - ox;
  const dy = y - oy;
  const c = Math.cos(dir);
  const s = Math.sin(dir);
  const along = dx * c + dy * s;
  const across = -dx * s + dy * c;
  if (along < -10 || along > sk.reach) return false;
  if (sk.shape === 'line') return Math.abs(across) <= sk.radius;
  // cone：宽度随距离增大
  return Math.abs(across) <= sk.radius * (0.25 + 0.75 * (along / Math.max(1, sk.reach)));
}

/** 阵形布局：返回归一化坐标，x 0=最前 1=最后，y 0..1 */
export function layoutPositions(layout: Layout, n: number, rng: Rng): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const rows = 10;
  const cols = Math.max(1, Math.ceil(n / rows));
  for (let i = 0; i < n; i++) {
    const r = i % rows;
    const c = Math.floor(i / rows);
    const fy = rows > 1 ? r / (rows - 1) : 0.5;
    const fx = cols > 1 ? c / cols : 0;
    let x = fx;
    let y = fy;
    const mid = Math.abs(fy - 0.5) * 2; // 0 中心, 1 边缘
    switch (layout) {
      case 'wedge': x = fx + mid * 0.4; break; // 中心更靠前
      case 'crane': x = fx + (1 - mid) * 0.4; break; // 两翼靠前
      case 'crescent': x = fx + (1 - mid * mid) * 0.35; break;
      case 'scale': x = fx + (r % 2) * 0.03; y = fy * 0.9 + 0.05; break;
      case 'snake': y = 0.5 + (fy - 0.5) * 0.35; x = fx * (rows / 4) * 0.35 + (r % 2) * 0.02; break;
      case 'scatter': x = fx + (rng.next() - 0.5) * 0.4; y = Math.max(0, Math.min(1, fy + (rng.next() - 0.5) * 0.4)); break;
      default: break;
    }
    out.push({ x: Math.max(0, x), y });
  }
  // 归一：x 最大为 1
  let mx = 0;
  for (const p of out) mx = Math.max(mx, p.x);
  if (mx > 0) for (const p of out) p.x /= mx;
  return out;
}
