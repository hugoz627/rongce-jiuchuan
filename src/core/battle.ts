/** 横向实时对冲战斗模拟：纯逻辑，不依赖 DOM。 */
import { Rng } from './rng';
import { UNITS, counterMul, UnitDef } from '../data/units';
import { FORMATIONS, Layout } from '../data/formations';
import { SKILLS, SkillDef } from '../data/skills';

export const FIELD_W = 1600;
export const FIELD_H = 380;
export const MAX_ACTIVE = 3;
export const BATTLE_TIME_LIMIT = 260;
export const DYING_TIME = 1.1;
const JOUST = 50; // 骑兵对冲时额外的交手距离
export type Order = 'advance' | 'hold' | 'fallback' | 'charge' | 'flee';
export type HeroOrder = 'follow' | 'duel' | 'hold' | 'retreat';
export type Terrain = 'plain' | 'forest' | 'hill' | 'river';

export type Scenery = 'plain' | 'hill' | 'forest' | 'river' | 'snow';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow' | 'wind';
export type DayLight = 'dawn' | 'day' | 'dusk';
export interface BattleLook { scenery: Scenery; weather: Weather; light: DayLight }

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
  /** 只影响画面：景致、天气、时辰 */
  look?: BattleLook;
  /** 体验模式：玩家一侧技力无限、技能无冷却 */
  freeSkills?: boolean;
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
  sx: number; sy: number; // 阵位：相对阵心，sx 向后为正
  face: 1 | -1; // 朝向
  fighting: boolean; // 正与人交手（离开阵位）
  blocked: boolean; // 身前的敌人已被同袍围满，暂守阵位
  eng: number; engN: number; // 正在围攻我的近战敌人数（上一步 / 本步累计）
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
  ax: number; ay: number; // 阵心
  half: number; // 阵形半高
  near: number; // 阵心到最近敌人的距离
  nearY: number;
  thinkT: number;
  refitT: number;
  idleT: number; // 接敌却无人可打的时长
  cohesion: number; // 队伍跟不上时放慢
  lastRefit: number;
  nearCav: boolean; // 最近之敌是否骑兵
  busy: number; // 正在交手者所占比例
  fdir: 1 | -1; // 阵面朝向：两军错身而过后须转身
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
  private flip = false;
  private towerT = 0;
  private endCheckT = 0;
  private spawnWait: [number, number] = [0, 0];
  private terrainMods = { cavAtk: 1, cavSpd: 1, rangedAtk: 1, rangedRange: 1, spd: 1, def: 1 };
  initialTroops: [number, number] = [0, 0];

  constructor(setup: BattleSetup) {
    this.setup = setup;
    this.rng = new Rng(setup.seed);
    this.aiSide = [!setup.sides[0].player, !setup.sides[1].player];
    const total = setup.sides[0].generals.concat(setup.sides[1].generals).reduce((a, g) => a + g.troops / weightOf(g.unit), 0);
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
          routed: false, hero: null, ents: [], per: this.per * weightOf(gen.unit), startTroops: gen.troops, sprites0: 0, kills: 0, heroKills: 0,
          mp: gen.maxMp * 0.6, maxMp: gen.maxMp, cds: gen.skills.map(() => 0), heroDown: false, heroFled: false, enterT: 0,
          ax: 0, ay: 0, half: 60, near: 9999, nearY: FIELD_H / 2, thinkT: 0, refitT: 0, idleT: 0, cohesion: 1, nearCav: false, busy: 0, lastRefit: 0, fdir: side === 0 ? 1 : -1,
        };
        this.groups.push(g);
      });
    }
    if (setup.kind === 'siege' && setup.siege) {
      const ds = setup.siege.defenderSide;
      const wx = ds === 1 ? FIELD_W - 400 : 400;
      const maxHp = (240 + setup.siege.wall * 2.6) * this.k;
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
    const n = Math.ceil(gen.troops / g.per);
    g.sprites0 = n;
    const siege = this.setup.siege;
    const isDef = siege && siege.defenderSide === g.side;
    const dir = g.side === 0 ? 1 : -1;
    const bandY = 18 + slot * ((FIELD_H - 36) / MAX_ACTIVE);
    const midY = bandY + (FIELD_H - 36) / MAX_ACTIVE / 2;
    const onWall = !!(isDef && this.gate && !this.gate.broken && u.ranged);
    const pos = onWall ? wallSlots(n) : formationSlots(fm.layout, n, this.rng, spread(u));
    const depth = pos.reduce((m, p) => Math.max(m, p.x), 0);
    // 阵心（最前一列的中点）
    let baseX: number;
    if (isDef && this.gate) baseX = this.gate.x - dir * (onWall ? 8 : 46);
    else if (initial) baseX = g.side === 0 ? Math.max(90, Math.min(420, depth + 30)) : FIELD_W - Math.max(90, Math.min(420, depth + 30));
    else baseX = g.side === 0 ? -20 : FIELD_W + 20;
    g.ax = baseX; g.ay = midY; g.half = pos.reduce((m, p) => Math.max(m, Math.abs(p.y)), 20) + 6;
    const tm = this.terrainMods;
    // 骑兵一个单位顶两倍人数，火力更集中，攻击折为八成以维持相克关系
    const atkMul = (1 + (gen.wu - 60) / 200 + gen.lv * 0.005 + (gen.atkMul ?? 0)) * fm.atk * (u.cavalry ? tm.cavAtk * 0.8 : 1) * (u.ranged ? tm.rangedAtk * 0.8 : 1); // 列阵行进较慢，远程伤害相应下调
    const defMul = (1 + (gen.zhi - 60) / 300 + (gen.defMul ?? 0)) * fm.def * tm.def;
    const spdMul = fm.spd * tm.spd * (u.cavalry ? tm.cavSpd : 1) * (1 + gen.spdBonus / 100);
    const rangeMul = u.ranged ? tm.rangedRange : 1;
    const k = g.per / 10;
    for (let i = 0; i < n; i++) {
      const p = pos[i]!;
      const x = baseX - dir * p.x + (this.rng.next() - 0.5) * 2;
      const y = midY + p.y + (this.rng.next() - 0.5) * 2;
      const e = this.makeEnt(g, false, u, x, y, 1, atkMul, defMul, spdMul, rangeMul, k);
      e.sx = p.x; e.sy = p.y;
      g.ents.push(e);
      this.alive[g.side].push(e);
    }
    // 武将
    const hollow = fm.layout === 'crane' || fm.layout === 'crescent'; // 凹形阵主将居中
    const heroBack = onWall ? 30 : hollow ? 8 : -26;
    const hx = baseX - dir * heroBack;
    const hy = midY;
    const hero = this.makeHero(g, u, hx, hy, spdMul, rangeMul, fm.def);
    hero.sx = heroBack; hero.sy = 0;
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
      sx: 0, sy: 0, face: g.side === 0 ? 1 : -1, fighting: false, blocked: false, eng: 0, engN: 0,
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
      if (this.freeOf(g)) { g.mp = g.maxMp; g.cds.fill(0); }
      if (g.hero && !g.hero.dead && !g.hero.fled) {
        g.mp = Math.min(g.maxMp, g.mp + (1.4 + g.gen.zhi * 0.012) * (1 + (g.gen.mpRegen ?? 0)) * dt);
        for (let i = 0; i < g.cds.length; i++) g.cds[i] = Math.max(0, g.cds[i]! - dt);
      }
    }
    for (const g of this.groups) if (g.status === 'active') this.moveAnchor(g, dt);
    // 先后手逐步轮换，避免某一方总是后动而占便宜
    this.flip = !this.flip;
    for (const side of [0, 1] as const) for (const e of alive[side]) { e.eng = e.engN; e.engN = 0; }
    for (const side of this.flip ? ([0, 1] as const) : ([1, 0] as const)) {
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
      if (e.deadT > DYING_TIME) this.dying.splice(i, 1);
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

  /** 阵心推进：全队按阵形整体前进，接敌后缓缓压上，让后列补位 */
  private moveAnchor(g: Group, dt: number): void {
    const u = UNITS[g.gen.unit]!;
    g.thinkT -= dt;
    if (g.thinkT <= 0) {
      g.thinkT = u.cavalry ? 0.12 : 0.3;
      let dir: 1 | -1 = g.fdir;
      let best = Infinity; let by = g.ay; let bx = g.ax + dir * 100; let lag = 0; let n = 0; let busy = 0;
      for (const f of this.alive[1 - g.side]) {
        if (f.dead || f.fled) continue;
        const dx = Math.abs(f.x - g.ax); const dy = Math.max(0, Math.abs(f.y - g.ay) - g.half * 0.6);
        const d = dx + dy * 2.6; // 先打正面之敌
        if (d < best) { best = d; by = f.y; bx = f.x; g.nearCav = this.mounted(f); }
      }
      if ((bx - g.ax) * dir < -70 && !(this.gate && !this.gate.broken)) { dir = -dir as 1 | -1; g.fdir = dir; }
      for (const e of g.ents) { if (e.dead || e.fled || e.isSummon) continue; n++; if (e.fighting) busy++; else lag += Math.abs(g.ax - dir * e.sx - e.x); }
      g.near = best; g.nearY = by; g.busy = n ? busy / n : 0;
      g.idleT = best < 160 && busy === 0 ? g.idleT + g.thinkT : 0;
      g.cohesion = n > 0 && lag / n > 34 ? 0.45 : 1;
    }
    const dir = g.fdir;
    g.refitT -= dt;
    if (g.refitT <= 0) { g.refitT = 2.4; this.refit(g); }
    const order = g.order;
    if (order === 'flee' || order === 'hold' || g.routed) return;
    const spd = u.spd * (FORMATIONS[g.gen.formation]?.spd ?? 1) * this.terrainMods.spd * (u.cavalry ? this.terrainMods.cavSpd : 1) * (1 + g.gen.spdBonus / 100) * g.cohesion;
    if (order === 'fallback') {
      const home = g.side === 0 ? 220 : FIELD_W - 220;
      const back = g.side === 0 ? 1 : -1;
      const dist = (g.ax - home) * back;
      if (dist > 0) g.ax -= back * Math.min(dist, spd * 0.8 * dt);
      return;
    }
    const stop = u.ranged ? u.range * 0.82 : u.cavalry && g.nearCav ? JOUST + 10 : u.cavalry ? 20 : 12; // 骑兵相遇，阵线停在矛距之外
    let v = order === 'charge' ? spd * 1.25 : spd;
    if (g.near < stop && u.cavalry && g.nearCav) v = 0;
    else if (g.near < stop + 26) v = u.ranged || g.busy > 0.3 ? 0 : v * 0.35; // 前列已接战则后列止步，不往人堆里挤
    let nx = g.ax + dir * v * dt;
    const gate = this.gate;
    if (gate && !gate.broken && g.side === gate.attSide) {
      // 城门未破：阵线止于城下
      const lim = gate.x - dir * (u.ranged ? Math.min(150, u.range * 0.75) : 12);
      if ((nx - lim) * dir > 0) nx = (g.ax - lim) * dir > 0 ? g.ax : lim;
    }
    g.ax = Math.max(20, Math.min(FIELD_W - 20, nx));
    // 向敌阵所在的横列靠拢；破门后收拢到缺口
    const ty = gate && gate.broken && (gate.x - g.ax) * dir > -60 && g.side === gate.attSide ? gate.y : g.nearY;
    const room = Math.min(FIELD_H / 2 - 12, g.half);
    // 各队守住自己的横列，正面无敌时才向旁支援
    const lane = 18 + (g.slot + 0.5) * ((FIELD_H - 36) / MAX_ACTIVE);
    const drift = gate && gate.broken ? 400 : g.near < 330 && Math.abs(g.nearY - lane) < 90 ? 26 : 150;
    const goal = Math.max(room + 10, Math.min(FIELD_H - room - 10, Math.max(lane - drift, Math.min(lane + drift, ty))));
    if (g.near < 520) g.ay += Math.sign(goal - g.ay) * Math.min(Math.abs(goal - g.ay), spd * 0.45 * dt);
  }

  /** 减员后重整：以现有人数重新成阵，就近入位 */
  private refit(g: Group): void {
    if (g.routed || g.order === 'flee') return;
    const men = g.ents.filter((e) => !e.dead && !e.fled && !e.isHero && !e.isSummon);
    const siege = this.setup.siege;
    if (siege && siege.defenderSide === g.side && UNITS[g.gen.unit]!.ranged && this.gate && !this.gate.broken) return;
    if (men.length < 4 || men.length > g.lastRefit * 0.88) { if (!g.lastRefit) g.lastRefit = men.length; return; }
    g.lastRefit = men.length;
    const slots = formationSlots((FORMATIONS[g.gen.formation] ?? FORMATIONS[0]!).layout, men.length, this.rng, spread(UNITS[g.gen.unit]!));
    const dir = g.fdir;
    // 前排的位置给最靠前的人；同一深度内按上下次序，少走弯路
    slots.sort((a, b) => a.x - b.x || a.y - b.y);
    men.sort((a, b) => (b.x - a.x) * dir || a.id - b.id);
    for (let i = 0; i < men.length; i += 8) {
      const ss = slots.slice(i, i + 8).sort((a, b) => a.y - b.y);
      const ms = men.slice(i, i + 8).sort((a, b) => a.y - b.y || a.id - b.id);
      ms.forEach((m, k) => { m.sx = ss[k]!.x; m.sy = ss[k]!.y; });
    }
    g.half = slots.reduce((m, p) => Math.max(m, Math.abs(p.y)), 20) + 6;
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
        this.damage(null, best, (9 + wall / 45) * this.k, 1, defSide);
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
    if (e.dotT > 0) { e.dotT -= dt; this.damage(null, e, e.dotP * this.mass(e) * dt, 0, (1 - e.side) as 0 | 1, true); if (e.dead) return; }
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
      e.tgt = null; e.fighting = false; e.face = -dirFwd as 1 | -1;
      const run = spdNow * (1 + ((e.id * 7) % 10) * 0.025) * dt;
      // 破门入城后溃退：先奔向缺口，才出得去
      const wayOut = this.gate && e.side === this.gate.attSide && (e.x - this.gate.x) * dirFwd > -4 && Math.abs(e.y - this.gate.y) > this.gate.half * 0.7;
      if (wayOut) this.moveBy(e, (e.x - this.gate!.x) * dirFwd < 14 ? dirFwd * run * 0.3 : -dirFwd * run * 0.2, Math.sign(this.gate!.y - e.y) * run);
      else this.moveBy(e, -dirFwd * run, 0);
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
    if (t && e.range < 60) t.engN++;
    // 骑兵对骑兵隔着矛距交手，马头不相叠
    const joust = t !== null && this.mounted(e) && this.mounted(t) ? JOUST : 0;
    const reach = e.range + joust + (e.isHero ? 4 : 2);
    let moveX = 0;
    let moveY = 0;
    if (t) {
      const dx = t.x - e.x;
      const dy = t.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d <= reach) {
        if (e.cdLeft <= 0) this.attack(e, g, t);
        // 贴得太近便勒马后撤，让出回旋余地
        if (joust && !e.isHero && Math.abs(dx) < reach * 0.72 && order !== 'charge') moveX = -Math.sign(dx || dirFwd) * spdNow * 0.3 * dt;
      } else if (order !== 'hold' || d < e.range + 90) {
        const stepLen = Math.min(spdNow * dt, Math.max(0, d - reach * 0.9));
        const inv = 1 / (d || 1);
        moveX = dx * inv * stepLen;
        moveY = dy * inv * stepLen;
      }
    } else {
      // 无目标：守城方不动，攻城方叩门，其余归阵位
      const gate = this.gate;
      const wallGap = gate ? (gate.x - e.x) * dirFwd : 0;
      if (gate && !gate.broken && e.side === gate.attSide && !e.isSummon && order !== 'fallback' && order !== 'hold' && e.range < 60 && wallGap < 44 + e.range * 0.5) {
        if (e.cdLeft <= 0 && UNITS[e.unit]!.siege > 0) this.hitGate(e);
        if (wallGap > e.range * 0.6) moveX = dirFwd * Math.min(wallGap - e.range * 0.6, spdNow * dt * 0.6);
      } else if (gate && !gate.broken && e.side === gate.attSide && e.range >= 60 && order !== 'hold' && wallGap < e.range && e.cdLeft <= 0 && UNITS[e.unit]!.siege > 0) this.hitGate(e);
      if (!moveX) {
        const gx = e.isSummon ? e.x + dirFwd * 20 : g.ax - g.fdir * e.sx;
        const gy = e.isSummon ? e.y : Math.max(10, Math.min(FIELD_H - 10, g.ay + e.sy));
        const dx = gx - e.x; const dy = gy - e.y; const d = Math.hypot(dx, dy);
        if (d > 1.5 && !(e.blocked && dx * g.fdir > 0)) { const v = Math.min(d, spdNow * (d > 30 ? 1.3 : 1.05) * dt); moveX = (dx / d) * v; moveY = (dy / d) * v; }
      }
    }
    e.fighting = !!t;
    if (t) e.face = t.x >= e.x ? 1 : -1;
    else if (Math.abs(moveX) > 0.25) e.face = moveX > 0 ? 1 : -1;
    else e.face = g.fdir;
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

  /** 该单位代表的人数相对基准的倍数；范围伤害按此折算，免得打在骑兵身上减半 */
  private mass(e: Ent): number { return e.isHero || e.isSummon ? 1 : this.groups[e.gi]!.per / this.per; }
  private mounted(e: Ent): boolean { return UNITS[e.unit]!.cavalry; }

  private findTarget(e: Ent, g: Group, order: Order): Ent | null {
    const crowd = !e.isHero && !e.isSummon && e.range < 60 ? (UNITS[e.unit]!.cavalry ? 2 : 4) : 99; // 一个敌人至多容这么多人围攻，其余守住阵位
    const foes = this.alive[1 - e.side];
    let best: Ent | null = null;
    e.blocked = false;
    let bd = Infinity;
    const u = UNITS[e.unit]!;
    // 士兵只迎击近处之敌，平时守着阵位；残队或久无对手时才自由索敌
    const loose = e.isSummon || g.idleT > 3 || (e.isHero && g.heroOrder === 'duel') || g.ents.length < 9;
    const aggro = order === 'hold' ? e.range + 60 : order === 'fallback' ? e.range + 40 : loose ? 5000 : u.ranged ? e.range + 12 : (e.isHero ? 110 : u.cavalry ? 58 : 46) + (order === 'charge' ? 26 : 0);
    const aggro2 = aggro * aggro;
    const duel = e.isHero && g.heroOrder === 'duel';
    const wallBlock = this.gate && !this.gate.broken;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]!;
      if (f.dead || f.fled) continue;
      if (f !== e.tgt && f.eng >= crowd * (this.mounted(f) && !UNITS[e.unit]!.cavalry ? 2 : 1) + (f.isHero ? 3 : 0)) { if (Math.abs(f.x - e.x) < 74 && Math.abs(f.y - e.y) < 24) e.blocked = true; continue; }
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
    e.atkAnim = 0.34;
    const mul = (1 + e.atkUp - e.atkDn) * (order_is_charge(g) ? 1.2 : 1);
    let cover = 1;
    if (this.gate && !this.gate.broken) {
      if (e.side === this.gate.attSide) { if (u.splash === 0) cover = 0.8; } else if (u.ranged) cover = 0.6; // 攻城方有盾车、云梯遮护
    }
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
        if ((f.x - t.x) ** 2 + (f.y - t.y) ** 2 < u.splash * u.splash) this.damage(e, f, dmg * 0.5 * this.mass(f), u.pierce, e.side, false, true);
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
    e.atkAnim = 0.34;
    const dmg = e.atk * u.siege * (e.isHero ? 0.6 : 1) * (1 + e.atkUp);
    gate.hp -= dmg;
    gate.flash = 0.15;
    if (this.rng.chance(0.05)) this.events.push('gatehit');
    if (gate.hp <= 0 && !gate.broken) {
      gate.broken = true;
      gate.hp = 0;
      this.events.push('gatebreak');
      // 城门一破，守军胆寒
      for (const g of this.groups) if (g.status === 'active') g.morale = Math.min(100, g.morale + (g.side === gate.attSide ? 12 : -22));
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
    if (!dot) tgt.hit = 0.2;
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
    if (!tgt.isSummon) g.morale -= tgt.isHero ? 38 : (0.9 * (10 / this.per) + 0.1) * (g.per / this.per);
    if (att) {
      const ag = this.groups[att.gi]!;
      if (!tgt.isSummon) { ag.kills += g.per; if (tgt.isHero) ag.heroKills++; }
      ag.morale = Math.min(100, ag.morale + 0.15);
    } else {
      // 塔/持续伤害：给对方最近 group 记战功
      const ag = this.groups.find((x) => x.side === attSide && x.status === 'active');
      if (ag && !tgt.isSummon) ag.kills += g.per;
    }
    if (this.events.length < 40 && this.rng.chance(0.1)) this.events.push(tgt.isHero ? 'herodown' : 'die');
  }

  private gridHead = new Int32Array(0);
  private gridNext = new Int32Array(0);
  private sepList: Ent[] = [];

  /** 邻近分离，避免叠成一团 */
  private separate(): void {
    // 细网格：步兵只查相邻格，骑兵身长，前后多查一格
    const cw = 32;
    const ch = 18;
    const cols = Math.ceil((FIELD_W + 80) / cw);
    const rows = Math.ceil(FIELD_H / ch) + 2;
    if (this.gridHead.length !== cols * rows) this.gridHead = new Int32Array(cols * rows);
    this.gridHead.fill(-1);
    const list = this.sepList;
    list.length = 0;
    for (const side of [0, 1] as const) for (const e of this.alive[side]) list.push(e);
    if (this.gridNext.length < list.length) this.gridNext = new Int32Array(list.length * 2);
    const head = this.gridHead;
    const next = this.gridNext;
    const keyOf = (e: Ent) => Math.max(0, Math.min(rows - 1, Math.floor(e.y / ch))) * cols + Math.max(0, Math.min(cols - 1, Math.floor((e.x + 40) / cw)));
    for (let i = 0; i < list.length; i++) {
      const k = keyOf(list[i]!);
      next[i] = head[k]!;
      head[k] = i;
    }
    const gate = this.gate;
    for (let i = 0; i < list.length; i++) {
      const e = list[i]!;
      const cx = Math.max(1, Math.min(cols - 2, Math.floor((e.x + 40) / cw)));
      const cy = Math.max(1, Math.min(rows - 2, Math.floor(e.y / ch)));
      const eCav = UNITS[e.unit]!.cavalry;
      const sx = eCav ? 2 : 1;
      let px = 0;
      let py = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -sx; ox <= sx; ox++) {
          if (cx + ox < 0 || cx + ox >= cols) continue;
          let j = head[(cy + oy) * cols + cx + ox]!;
          while (j >= 0) {
            if (j !== i) {
              const o = list[j]!;
              const oCav = UNITS[o.unit]!.cavalry;
              const both = eCav && oCav;
              const dx = (e.x - o.x) * (both ? 0.44 : 1);
              const dy = (e.y - o.y) * (both ? (e.side !== o.side ? 1.5 : 1) : 1.12);
              const d2 = dx * dx + dy * dy;
              const big = eCav || oCav;
              const hostile = e.side !== o.side; // 两军之间让出一线，交战线看得清
              const r = hostile && both ? 27 : e.isHero || o.isHero ? 15 : big ? 14.5 : hostile ? 13 : 12;
              if (d2 < r * r) {
                const d = Math.sqrt(d2) || 0.01;
                const push = (r - d) * (both ? 0.36 : 0.27);
                px += (dx / d || (e.id % 2 ? 1 : -1)) * push;
                py += (dy / d || 0.5) * push;
              }
            }
            j = next[j]!;
          }
        }
      }
      if (px || py) {
        e.x += Math.max(-2, Math.min(2, px));
        e.y = Math.max(10, Math.min(FIELD_H - 10, e.y + Math.max(-2, Math.min(2, py))));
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

  private freeOf(g: Group): boolean { return !!this.setup.freeSkills && this.setup.sides[g.side].player; }

  castSkill(gi: number, slot: number): boolean {
    const g = this.groups[gi];
    if (!g || g.status !== 'active' || !g.hero || g.hero.dead || g.hero.fled || g.hero.stun > 0) return false;
    const id = g.gen.skills[slot];
    if (id === undefined) return false;
    const sk = SKILLS[id]!;
    if (g.cds[slot]! > 0 || g.mp < sk.cost) return false;
    const plan = this.planSkill(g, sk);
    if (!plan) return false;
    if (!this.freeOf(g)) { g.mp -= sk.cost; g.cds[slot] = sk.cd; }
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
          this.damage(hero, f, dmg * this.mass(f), 0.3, g.side, false, true);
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
        for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) troops += (e.hp / e.maxHp) * g.per;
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
        if (!e.dead) troops += (e.hp / e.maxHp) * g.per;
      }
      // 注意：g.ents 在清理时已去掉久死者，这里用 alive 统计更可靠
      troops = 0;
      for (const e of this.alive[g.side]) if (e.gi === g.idx && !e.isHero && !e.isSummon && !e.dead) troops += (e.hp / e.maxHp) * g.per;
      // 已逃走（fled）的士兵不在 alive 中，需从 g.ents 取
      for (const e of g.ents) if (e.fled && !e.isHero && !e.isSummon && !e.dead) troops += (e.hp / e.maxHp) * g.per;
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

export interface Slot { x: number; y: number }
const FX = 18; // 前后间距
const FY = 13; // 左右间距

/** 阵形：返回每名士兵的阵位（x 向后为正，y 以阵心为 0），七种阵形轮廓各不相同 */
export function formationSlots(layout: Layout, n: number, rng: Rng, wide: [number, number] = [1, 1]): Slot[] {
  return baseSlots(layout, n, rng).map((s) => ({ x: s.x * wide[0], y: s.y * wide[1] }));
}
/** 骑兵占地更大：前后一个马身，左右一臂 */
const spread = (u: UnitDef): [number, number] => (u.cavalry ? [2.75, 1.06] : [1, 1]);
/** 一个骑兵单位代表两倍人数：战力按倍数折算，单位数减半，马匹才不至于叠在一起 */
const weightOf = (unit: number): number => (UNITS[unit]!.cavalry ? 2 : 1);
function baseSlots(layout: Layout, n: number, rng: Rng): Slot[] {
  const out: Slot[] = [];
  const line = (count: number, x: (y: number) => number, dy = FY, shift = 0) => { for (let i = 0; i < count && out.length < n; i++) { const y = (i - (count - 1) / 2) * dy + shift; out.push({ x: x(y), y }); } };
  switch (layout) {
    case 'wedge': // 锋矢：一人为锋，逐列加宽，后接窄尾
      for (let c = 0; out.length < n; c++) { const w = c < 5 ? c * 2 + 1 : c < 7 ? 9 : 5; line(w, (y) => c * (FX - 2) + Math.abs(y) * 0.35); }
      break;
    case 'scale': // 鱼鳞：弧形小队前后错落
      for (let c = 0; out.length < n; c++) { const w = c % 2 ? 8 : 9; line(w, (y) => c * (FX - 4) + (y / 55) ** 2 * 24 + (Math.abs(Math.round(y / FY)) % 3 === 0 ? 0 : 5), FY); }
      break;
    case 'crane': { // 鹤翼：中军居后，两翼前伸，中空
      const w = 9; for (let c = 0; out.length < n; c++) line(w, (y) => c * FX + (1 - Math.abs(y) / 56) * 96, FY + 1);
      break;
    }
    case 'crescent': { // 偃月：中厚角薄的弯月
      const rows = [4, 3, 2, 1, 0]; let c = 0;
      while (out.length < n) { for (const r of rows) for (const s of r ? [1, -1] : [1]) { const thick = 1 - r / 5.2; if (out.length < n && (c * 0.36) % 1 <= thick) out.push({ x: c * (FX - 3) + (1 - (r / 4) ** 2) * 58, y: s * r * (FY + 0.5) }); } c++; }
      break;
    }
    case 'snake': // 长蛇：三列纵队蜿蜒
      for (let c = 0; out.length < n; c++) line(3, () => c * (FX - 3), FY, Math.sin(c * 0.55) * 26);
      break;
    case 'scatter': { // 散星：疏散而错落
      for (let c = 0; out.length < n; c++) for (let i = 0; i < 6 && out.length < n; i++) out.push({ x: c * 29 + (i % 2) * 14 + (rng.next() - 0.5) * 13, y: (i - 2.5) * 22 + (rng.next() - 0.5) * 11 });
      break;
    }
    default: { // 方圆：外方内空，主旗居中
      const w = n < 40 ? 7 : 8;
      for (let c = 0; out.length < n; c++) for (let i = 0; i < w && out.length < n; i++) { if (n >= 36 && c >= 2 && c <= 3 && i >= 3 && i <= w - 4) continue; out.push({ x: c * FX, y: (i - (w - 1) / 2) * (FY + 1) }); }
    }
  }
  return out;
}

/** 城头守军：前两列立于垛口之后，其余在城下待命 */
export function wallSlots(n: number): Slot[] {
  const out: Slot[] = [];
  for (let i = 0; i < n; i++) { const c = Math.floor(i / 9); out.push({ x: c < 2 ? c * 11 : 34 + (c - 2) * FX, y: ((i % 9) - 4) * (FY + 0.5) }); }
  return out;
}
