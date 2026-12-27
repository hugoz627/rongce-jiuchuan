/** 战场绘制与布局：与平台无关，网页版（DOM HUD）与小游戏版（Canvas HUD）共用。
 *  只负责把 Battle 画到一块画布上、推进模拟与特效；HUD、输入、结算界面由各自的视图实现。 */
import { Battle, BattleLook, DYING_TIME, Ent, Fx, FIELD_H, FIELD_W, Group } from '../core/battle';
import { battleAI } from '../core/battleAI';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { sprite, HeroLook, Pose, weaponForHero } from './sprites';
import { WallGeo, paintBackdrop, paintGate, paintLadder, paintWallBack, paintWallFront, paintWeather } from './battlebg';
import { GENERALS } from '../data/generals';
import { audio } from './audio';
import { loreOf } from '../data/lore';
import { plat } from './platform';
import { rrect } from './gfx';

export type Quality = 'low' | 'medium' | 'high';
export const STEP = 1 / 30;
export const ATK_ANIM = 0.34;

export abstract class BattleStage {
  battle: Battle;
  quality: Quality;
  speed: number;
  paused = false;
  auto = false;
  selected = 0;
  canvas!: HTMLCanvasElement;
  g!: CanvasRenderingContext2D;
  sc = 1;
  ys = 1;
  /** 屏幕上的战场原点（= 世界原点 baseFx0 - 镜头偏移 cam） */
  fx0 = 0;
  /** 可横向卷动的战场（小游戏）：zoom 为相对“整幅入屏”的放大倍数；网页版不用 */
  scrollable = false;
  zoom = 1;
  baseFx0 = 0;
  cam = 0;
  camMax = 0;
  bgW = 0;
  /** 画面顶部被 HUD 占用的高度：名牌与气泡不得越过 */
  topClamp = 12;
  /** 脚下加敌我色环（手机上敌我难分时用） */
  sideRing = false;
  /** 气泡一次只显示一个（手机小屏） */
  singleBubble = false;
  /** 最近一帧名牌的矩形（测试用） */
  labelRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  fy0 = 0;
  W = 1280;
  H = 664;
  dpr = 1;
  /** 战场顶部留白占高度的比例（野战/攻城）与底部 HUD 预留像素 */
  topFrac: [number, number] = [0.27, 0.33];
  hudBottom = 176;
  pauseText = '已暂停（空格继续）';
  pauseSize = 36;
  bg: HTMLCanvasElement | null = null;
  shear = 0; // 攻城时整个战场斜置，城墙正面才看得见
  wallBack: HTMLCanvasElement | null = null;
  wallFront: HTMLCanvasElement | null = null;
  bubbles: Array<{ gi: number; text: string; t: number; dur: number }> = [];
  lastSpeak = new Map<number, number>();
  wasDying = new Set<Ent>();
  corpses = 0;
  slowT = 0;
  shown = 0;
  aiT = 0;
  acc = 0;
  looks = new Map<number, HeroLook>();
  warmQ: Array<() => void> | null = null;
  /** 本机跑得动的最高像素倍率；降过一次后，本次游玩的后续战斗直接沿用 */
  static maxDpr = 2;

  constructor(battle: Battle, quality: Quality, speed: number) {
    this.battle = battle; this.quality = quality; this.speed = speed;
  }

  /** 视图尺寸（逻辑像素）与设备像素比 */
  abstract viewSize(): { W: number; H: number; dpr: number };
  hiddenNow(): boolean { return false; }

  /** 重新计算布局并重建背景 */
  resize(): void {
    const v = this.viewSize();
    this.W = v.W; this.H = v.H;
    const want = this.quality === 'high' ? 2 : this.quality === 'medium' ? 1.5 : 1;
    this.dpr = Math.min(want, BattleStage.maxDpr, Math.max(1, v.dpr));
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.onCanvasResized();
    const siege = this.battle.setup.siege;
    this.shear = siege ? (siege.defenderSide === 1 ? 0.92 : -0.92) : 0;
    const fit = Math.min(this.W / FIELD_W, (this.H * 0.66) / FIELD_H);
    this.sc = fit * (this.scrollable ? this.zoom : 1);
    if (this.scrollable) {
      const pad = (Math.abs(this.shear) * (FIELD_H / 2) + 60) * this.sc;
      const worldPx = FIELD_W * this.sc + 2 * pad;
      this.bgW = Math.max(this.W, worldPx);
      this.baseFx0 = worldPx <= this.W ? (this.W - worldPx) / 2 + pad : pad;
      this.camMax = Math.max(0, this.bgW - this.W);
    } else { this.bgW = this.W; this.baseFx0 = (this.W - FIELD_W * this.sc) / 2; this.camMax = 0; }
    this.setCam(this.cam);
    this.fy0 = this.H * (siege ? this.topFrac[1] : this.topFrac[0]);
    this.ys = Math.max(0.5, Math.min(this.sc * 1.25, (this.H - this.fy0 - this.hudBottom) / FIELD_H));
    this.buildBg();
  }
  onCanvasResized(): void { /* 网页版在这里设置 style 尺寸 */ }

  /** 推进模拟：dtReal 为真实秒数。返回是否已有结果 */
  tick(dtReal: number): boolean {
    const b = this.battle;
    if (!b.result) {
      if (!this.paused) {
        this.acc += dtReal * this.speed;
        let n = 0;
        while (this.acc >= STEP && n++ < 12) {
          b.step(STEP);
          this.aiT -= STEP;
          if (this.aiT <= 0) {
            this.aiT = 1;
            for (const side of [0, 1] as const) {
              const my = this.mySide();
              if (side !== my || this.auto) battleAI(b, side);
            }
          }
          this.acc -= STEP;
        }
        if (this.acc > STEP * 12) this.acc = 0;
      }
      this.playEvents();
    }
    return !!b.result;
  }

  /** 单位配色：手机版统一用蓝（我方）/红（敌方），网页版沿用势力色 */
  unitColor(side: 0 | 1): string { return this.sideRing ? (side === this.mySide() ? '#3f8cff' : '#e8483a') : FACTIONS[this.battle.setup.sides[side].faction]!.color; }
  lookOf(gp: Group): HeroLook {
    let l = this.looks.get(gp.idx);
    if (!l) {
      const def = GENERALS[gp.gen.id];
      const arch = def?.arch ?? 'B';
      const unitCav = gp.gen.unit === 5 || gp.gen.unit === 6;
      const mounted = unitCav || ((arch === 'C' || arch === 'L' || arch === 'W' || arch === 'B') && gp.gen.id % 3 !== 0);
      const col = this.unitColor(gp.side);
      l = { id: gp.gen.id, ch: gp.gen.name[0] ?? '将', weapon: weaponForHero(arch, gp.gen.id), mounted, cape: col, female: def?.female, scholar: arch === 'Z' || arch === 'M' };
      this.looks.set(gp.idx, l);
    }
    return l;
  }

  look(): BattleLook { return this.battle.setup.look ?? { scenery: this.battle.setup.terrain, weather: 'clear', light: 'day' }; }
  /** 战场坐标 → 屏幕坐标（近大远小；攻城时随纵深斜移） */
  X(x: number, y: number): number { return this.fx0 + x * this.sc + (y - FIELD_H / 2) * this.shear * this.sc; }
  /** 世界像素横坐标（不含镜头偏移）：背景层、尸体层用 */
  Xw(x: number, y: number): number { return this.baseFx0 + x * this.sc + (y - FIELD_H / 2) * this.shear * this.sc; }
  setCam(c: number): void { this.cam = Math.max(0, Math.min(this.camMax, c)); this.fx0 = this.baseFx0 - this.cam; }
  /** 镜头跟随两军交锋处（dt 为真实秒数） */
  followAction(dt: number): void {
    if (!this.scrollable || this.camMax <= 0) return;
    let sx = 0; let n = 0;
    for (const side of [0, 1] as const) for (const e of this.battle.alive[side]) if (!e.isSummon) { sx += e.x; n++; }
    if (!n) return;
    const target = this.baseFx0 + (sx / n) * this.sc - this.W / 2;
    this.setCam(this.cam + (Math.max(0, Math.min(this.camMax, target)) - this.cam) * Math.min(1, dt * 2.5));
  }
  Y(y: number): number { return this.fy0 + y * this.ys; }

  mySide(): 0 | 1 {
    return this.battle.setup.sides[0].player ? 0 : this.battle.setup.sides[1].player ? 1 : 0;
  }

  // ---------- 背景 ----------
  layer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = plat.createCanvas(Math.round(this.bgW * this.dpr), this.canvas.height);
    const g = c.getContext('2d')!; g.scale(this.dpr, this.dpr);
    return [c, g];
  }
  wallGeo(world = false): WallGeo {
    const gate = this.battle.gate!; const side = this.battle.setup.siege!.defenderSide === 1 ? 1 : -1;
    const h = 92 * this.sc;
    return { P: (y, dx = 0, up = 0) => [world ? this.Xw(gate.x + dx, y) : this.X(gate.x + dx, y), this.Y(y) - up], h, walk: 26, side, y0: -34, y1: FIELD_H + 34, gateY: gate.y, k: this.sc, color: FACTIONS[this.battle.setup.sides[this.battle.setup.siege!.defenderSide].faction]!.color, snow: this.look().scenery === 'snow' ? 1 : 0 };
  }
  buildBg(): void {
    this.warmQ = null;
    const [c, g] = this.layer();
    const gate = this.battle.gate; const siege = this.battle.setup.siege;
    paintBackdrop(g, { W: this.bgW, H: this.H, horizon: this.fy0 - (this.look().scenery === 'river' ? 74 : 44), top: this.fy0 - 14, bottom: this.Y(FIELD_H), look: this.look(), seed: (this.battle.setup.seed % 9973) + 3, sc: this.sc },
      siege && gate ? { side: siege.defenderSide === 1 ? 1 : -1, x: (py) => this.Xw(gate.x, (py - this.fy0) / this.ys) } : null);
    this.bg = c; this.corpses = 0;
    this.wallBack = this.wallFront = null;
    if (siege && gate) {
      const w = this.wallGeo(true);
      const [b, gb] = this.layer(); paintWallBack(gb, w); this.wallBack = b;
      const [fr, gf] = this.layer(); paintWallFront(gf, w); this.wallFront = fr;
    }
  }

  playEvents(): void {
    const sp = this.battle.speeches;
    if (sp.length) {
      for (const q of sp) {
        const g = this.battle.groups[q.gi]!;
        if (g.gen.id < 0) continue;
        const last = this.lastSpeak.get(q.gi) ?? -99;
        const now = this.battle.time;
        if (q.kind === 'skill' && (now - last < 7 || Math.random() < 0.4)) continue;
        if (q.kind === 'enter' && now > 1 && now - last < 3) continue;
        this.lastSpeak.set(q.gi, now);
        const text = loreOf(g.gen.id).lines[q.kind];
        if (this.singleBubble) { if (this.bubbles.length && this.bubbles[0]!.t < 1.5) continue; this.bubbles = []; }
        this.bubbles = this.bubbles.filter((b) => b.gi !== q.gi);
        this.bubbles.push({ gi: q.gi, text, t: 0, dur: q.kind === 'fall' ? 3.2 : 2.6 });
        if (this.bubbles.length > 2) this.bubbles.shift();
      }
      sp.length = 0;
    }
    const ev = this.battle.events;
    if (ev.length) {
      const seen = new Set<string>();
      for (const e of ev) if (!seen.has(e)) { seen.add(e); audio.sfx(e); }
      ev.length = 0;
    }
  }

  paint(alpha: number): void {
    const g = this.g;
    const b = this.battle;
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.layCorpses();
    if (this.bg) g.drawImage(this.bg, Math.round(-this.cam * this.dpr), 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const q = this.quality;
    const list: Ent[] = [];
    for (const e of b.dying) list.push(e);
    for (const e of b.alive[0]) list.push(e);
    for (const e of b.alive[1]) list.push(e);
    list.sort((p, r) => p.y - r.y);
    const my = this.mySide();
    const labels: Array<{ x: number; y: number; text: string; sel: boolean; w: number; side?: number }> = [];
    const gate = b.gate;
    if (!gate) { for (const e of list) this.drawEnt(g, e, alpha, my, q, labels, 0); }
    else {
      // 由远及近：城内 → 马道与城头守军 → 墙面城楼 → 城外
      const def = (1 - gate.attSide) as 0 | 1; const inward = def === 1 ? 1 : -1; const geo = this.wallGeo();
      const inside: Ent[] = []; const top: Ent[] = []; const outside: Ent[] = [];
      for (const e of list) {
        const d = (e.x - gate.x) * inward;
        if (e.side === def && d >= 0 && d < 30 && (UNITS[e.unit]!.ranged)) top.push(e); else if (d > 0) inside.push(e); else outside.push(e);
      }
      for (const e of inside) this.drawEnt(g, e, alpha, my, q, labels, 0);
      const blit = (c: HTMLCanvasElement | null) => { if (!c) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, Math.round(-this.cam * this.dpr), 0); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); };
      blit(this.wallBack);
      for (const e of top) this.drawEnt(g, e, alpha, my, q, labels, geo.h);
      blit(this.wallFront);
      paintGate(g, geo, gate.hp / gate.maxHp, gate.broken, gate.flash);
      // 攻城方抵近城下后架起云梯
      if (!gate.broken) for (const [i, ly] of [40, 78, 118, 262, 300, 340].entries()) if (outside.some((e) => e.side === gate.attSide && !e.isHero && Math.abs(e.x - gate.x) < 70 && Math.abs(e.y - ly) < 26)) { void i; paintLadder(g, geo, ly); }
      for (const e of outside) this.drawEnt(g, e, alpha, my, q, labels, 0);
      this.drawGateBar(g, geo, gate.hp / gate.maxHp, gate.broken);
    }
    const lk = this.look();
    if (q !== 'low' && lk.weather !== 'clear' && lk.weather !== 'cloudy') paintWeather(g, this.W, this.Y(FIELD_H) + 40, lk, plat.now() / 1000, q === 'high' ? 1 : 0.6);
    // 武将名牌：按 y 排序后逐个避让，保证互不重叠
    labels.sort((p, r) => p.y - r.y);
    const placed: Array<{ x: number; y: number; w: number; side?: number }> = [];
    const loY = this.topClamp; const hiY = Math.max(loY + 20, this.Y(FIELD_H) + 6);
    const clampX = (x: number, w: number) => Math.max(w / 2 + 4, Math.min(this.W - w / 2 - 4, x));
    const overlaps = (list: Array<{ x: number; y: number; w: number }>, x: number, y: number, w: number, h: number) => list.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - y) < h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of labels) {
      const lx = clampX(l.x, l.w);
      // 先试原位，再交替向上、向下错开；全部限制在战场可视区内
      let ly = Math.max(loY, Math.min(hiY, l.y));
      if (overlaps(placed, lx, ly, l.w, 17)) {
        let found = false;
        for (let k = 1; k <= 10 && !found; k++) for (const dir of [-1, 1]) { const cy = ly + dir * k * 17; if (cy < loY || cy > hiY) continue; if (!overlaps(placed, lx, cy, l.w, 17)) { ly = cy; found = true; break; } }
      }
      placed.push({ x: lx, y: ly, w: l.w });
      l.x = lx;
      g.fillStyle = 'rgba(12,14,20,0.82)'; rrect(g, lx - l.w / 2, ly - 8, l.w, 16, 4); g.fill();
      g.strokeStyle = l.sel ? '#ffe28a' : this.sideRing ? (l.side === my ? '#59b0ff' : '#ff6a58') : 'rgba(217,180,91,0.55)'; g.lineWidth = this.sideRing ? 1.6 : 1; g.stroke();
      g.fillStyle = l.sel ? '#ffe28a' : '#f4efe0'; g.font = 'bold 12px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
      g.fillText(l.text, lx, ly + 0.5);
    }
    g.textBaseline = 'alphabetic';
    this.labelRects = placed.map((p) => ({ x: p.x - p.w / 2, y: p.y - 8, w: p.w, h: 16 }));
    // 台词气泡：不压在任何名牌上（先试名牌上方，再试下方），且不出可视区
    const bd = 1 / 60;
    for (const bb of this.bubbles) bb.t += this.paused ? 0 : bd * Math.max(1, this.speed);
    this.bubbles = this.bubbles.filter((bb) => bb.t < bb.dur);
    const bplaced: Array<{ x: number; y: number; w: number }> = [];
    for (const bb of this.bubbles) {
      const grp = b.groups[bb.gi]!;
      const li = labels.findIndex((l) => l.text === grp.gen.name);
      const lab = li >= 0 ? placed[li] : undefined;
      const hero = grp.hero;
      if (!lab || !hero) continue;
      g.font = '14px "KaiTi","STKaiti","Noto Serif CJK SC","Microsoft YaHei",serif';
      const txt = '「' + bb.text + '」';
      const w = Math.min(this.W - 16, g.measureText(txt).width + 18);
      const others = placed.filter((_, i) => i !== li);
      let by = -1; let bx = clampX(lab.x, w);
      search: for (const dx of [0, -(w / 2 + 24), w / 2 + 24, -(w + 40), w + 40]) for (const cy of [lab.y - 26, lab.y + 26, lab.y - 52, lab.y + 52, lab.y - 78, lab.y + 78]) {
        if (cy < loY + 6 || cy > hiY + 20) continue;
        const cx = clampX(lab.x + dx, w);
        if (!overlaps(others, cx, cy, w, 26) && !overlaps(bplaced, cx, cy, w, 30)) { by = cy; bx = cx; break search; }
      }
      if (by < 0) by = Math.max(loY + 6, Math.min(hiY, lab.y - 26));
      bplaced.push({ x: bx, y: by, w });
      const a = Math.min(1, (bb.dur - bb.t) * 2, bb.t * 6);
      g.globalAlpha = a;
      g.fillStyle = 'rgba(244,236,214,0.97)'; g.strokeStyle = 'rgba(40,30,10,0.9)'; g.lineWidth = 1.2;
      rrect(g, bx - w / 2, by - 13, w, 26, 6); g.fill(); g.stroke();
      const up = by < lab.y; const px = Math.max(bx - w / 2 + 10, Math.min(bx + w / 2 - 10, lab.x));
      g.beginPath(); if (up) { g.moveTo(px - 5, by + 12.5); g.lineTo(px, by + 19); g.lineTo(px + 5, by + 12.5); } else { g.moveTo(px - 5, by - 12.5); g.lineTo(px, by - 19); g.lineTo(px + 5, by - 12.5); } g.fill();
      g.fillStyle = '#2a2014'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, bx, by + 0.5);
      g.globalAlpha = 1; g.textBaseline = 'alphabetic';
    }
    // 特效
    const maxFx = q === 'low' ? 40 : q === 'medium' ? 120 : 260;
    let fi = 0;
    for (const f of b.fx) { if (fi++ > maxFx) break; this.drawFx(g, f, q); }
    // 暂停提示
    if (this.paused && !b.result) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, this.W, this.H);
      g.fillStyle = '#ffe28a'; g.font = `bold ${this.pauseSize}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`; g.textAlign = 'center'; g.fillText(this.pauseText, this.W / 2, this.H * 0.18);
    }
  }

  /** 自适应画质：以真实帧间隔为准，持续低于约 57 帧就降一级像素倍率（2 → 1.5 → 1） */
  adapt(dt: number): void {
    this.shown += dt;
    if (this.dpr <= 1 || this.shown < 2 || (this.warmQ && this.warmQ.length > 0) || this.hiddenNow()) return;
    this.slowT = Math.max(0, this.slowT + (dt > 0.0205 ? dt : -dt * 0.22));
    if (this.slowT < 0.45) return;
    BattleStage.maxDpr = this.dpr > 1.5 ? 1.5 : 1; this.slowT = 0; this.shown = 0.2; this.resize();
  }

  /** 预热精灵帧：接敌前分摊到每帧几毫秒，避免交战瞬间集中生成而掉帧 */
  warm(): void {
    if (!this.warmQ) {
      const q: Array<() => void> = []; const b = this.battle;
      for (const [kind, n] of [['walk', 6], ['idle', 2], ['attack', 4], ['hit', 1], ['fall', 3], ['flee', 6]] as const) for (const g of b.groups) {
        if (g.status === 'done') continue;
        const col = this.unitColor(g.side); const tint = this.sideRing ? col : ''; const dir = (g.side === 0 ? 1 : -1) * (kind === 'flee' ? -1 : 1) as 1 | -1; const lv = g.slot >= 0 ? g.slot : 1; const unit = g.gen.unit === 7 ? 9 : g.gen.unit;
        const res = Math.round(this.sc * 0.88 * (0.9 + lv * 0.07) * this.dpr * 100) / 100;
        for (let f = 0; f < n; f++) for (let v = 0; v < 3; v++) q.push(() => { sprite(unit, col, { kind, frame: f }, dir, null, v, res, tint); });
      }
      this.warmQ = q.reverse();
    }
    const t0 = plat.now(); while (this.warmQ.length && plat.now() - t0 < 4) this.warmQ.pop()!();
  }

  /** 倒下者留在战场上：画进背景层，不再逐帧重绘 */
  layCorpses(): void {
    const now = new Set(this.battle.dying);
    for (const e of this.wasDying) if (!now.has(e) && this.bg && this.corpses < 700 && !e.isSummon) {
      this.corpses++;
      const g = this.bg.getContext('2d')!; const gate = this.battle.gate;
      if (gate && Math.abs(e.x - gate.x) < 30 && UNITS[e.unit]!.ranged && e.side !== gate.attSide) continue;
      g.save(); g.globalAlpha = 0.82; g.fillStyle = 'rgba(52,22,16,0.22)'; const x = this.Xw(e.x, e.y); const y = this.Y(e.y);
      g.beginPath(); g.ellipse(x, y + 1, 9 * this.sc, 2.6 * this.sc, 0, 0, 7); g.fill();
      this.blitSprite(g, e, { kind: 'fall', frame: 2 }, x, y); g.restore();
    }
    this.wasDying = now;
  }
  blitSprite(g: CanvasRenderingContext2D, e: Ent, pose: Pose, x: number, y: number): number {
    const gp = this.battle.groups[e.gi]!; const col = this.unitColor(gp.side); const look = e.isHero ? this.lookOf(gp) : null;
    // 远近分三档，各按实际像素预渲染，贴图时一比一，不缩放
    const lv = Math.max(0, Math.min(2, Math.floor((e.y / FIELD_H) * 3))); const u = this.sc * (look ? 0.86 : 0.88) * (0.9 + lv * 0.07);
    const unit = e.unit === 7 && e.id % 9 !== 0 ? 9 : e.unit; // 一架器械配八名兵士
    const s = sprite(unit, col, pose, e.face, look, unit === 7 ? (e.id / 9) % 3 | 0 : e.id % 3, Math.round(u * this.dpr * 100) / 100, this.sideRing && !look ? col : '');
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.c, Math.round(x * this.dpr + s.x), Math.round(y * this.dpr + s.y)); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    return u;
  }
  poseOf(e: Ent, moving: boolean): Pose {
    if (e.dead) return { kind: 'fall', frame: e.deadT < DYING_TIME * 0.22 ? 0 : e.deadT < DYING_TIME * 0.48 ? 1 : 2 };
    const gp = this.battle.groups[e.gi]!; const anim = this.battle.time;
    if ((gp.order === 'flee' || gp.routed || (e.isHero && gp.heroOrder === 'retreat')) && moving) return { kind: 'flee', frame: Math.floor((anim * 11 + e.anim) % 6) };
    if (e.atkAnim > 0) return { kind: 'attack', frame: Math.min(3, Math.floor((1 - e.atkAnim / ATK_ANIM) * 4)) };
    if (e.hit > 0.06 && !e.isHero && (e.id + Math.floor(anim * 2)) % 2 === 0) return { kind: 'hit', frame: 0 };
    if (moving) return { kind: 'walk', frame: Math.floor((anim * (e.isHero ? 8 : 9) + (e.fighting ? e.anim : (e.sx * 0.05))) % 6) };
    return { kind: 'idle', frame: Math.floor(anim * 0.9 + e.id * 0.37) % 2 };
  }
  drawEnt(g: CanvasRenderingContext2D, e: Ent, alpha: number, my: number, q: string, labels: Array<{ x: number; y: number; text: string; sel: boolean; w: number; side?: number }>, lift: number): void {
    const gp = this.battle.groups[e.gi]!; const moving = Math.abs(e.x - e.px) + Math.abs(e.y - e.py) > 0.12;
    const ix = e.px + (e.x - e.px) * alpha; const iy = e.py + (e.y - e.py) * alpha; const x = this.X(ix, iy); const y = this.Y(iy) - lift;
    const cav = UNITS[e.unit]!.cavalry || (e.isHero && this.lookOf(gp).mounted);
    if (moving && cav && q !== 'low' && !e.dead) { const k = (this.battle.time * 2.2 + e.id * 0.31) % 1; g.fillStyle = `rgba(196,180,146,${0.24 * (1 - k)})`; g.beginPath(); g.ellipse(x - e.face * (16 + k * 20) * this.sc, y - (2 + k * 7) * this.sc, (6 + k * 11) * this.sc, (3 + k * 5) * this.sc, 0, 0, 7); g.fill(); }
    if (e.isHero && gp.idx === this.selected && !e.dead) { g.strokeStyle = 'rgba(255,226,138,0.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + 1, 26 * this.sc, 8 * this.sc, 0, 0, 7); g.stroke(); }
    if (this.sideRing && !e.dead) { const rx = (e.isHero ? 15 : 8) * this.sc; g.fillStyle = e.side === my ? 'rgba(90,180,255,0.45)' : 'rgba(255,92,70,0.45)'; g.beginPath(); g.ellipse(x, y + 1, rx, rx * 0.38, 0, 0, 7); g.fill(); if (e.isHero) { g.strokeStyle = e.side === my ? '#59b0ff' : '#ff6a58'; g.lineWidth = 1.6; g.stroke(); } }
    if (e.stun > 0) g.globalAlpha = 0.78;
    const u = this.blitSprite(g, e, this.poseOf(e, moving), x, y); g.globalAlpha = 1;
    if (e.dead) return;
    if (e.hit > 0.13 && q !== 'low' && (e.id * 7 + Math.floor(e.anim * 9)) % 3 === 0) { // 兵刃相击的火星
      const hx = x + e.face * 6 * u; const hy = y - (cav ? 52 : 30) * u; g.strokeStyle = 'rgba(255,236,190,0.9)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 1.6 + e.id; g.moveTo(hx + Math.cos(a) * 1.5, hy + Math.sin(a) * 1.5); g.lineTo(hx + Math.cos(a) * 5 * u, hy + Math.sin(a) * 5 * u); } g.stroke();
    }
    if (e.stun > 0) { g.fillStyle = '#ffe28a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('✦', x, y - (cav ? 74 : 54) * u); }
    if (e.isHero) {
      const topY = y - (this.lookOf(gp).mounted ? 140 : 107) * u; const bw = 46;
      g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x - bw / 2 - 1, y + 5, bw + 2, 6); g.fillStyle = e.side === my ? '#6ed08a' : '#e46a5e'; g.fillRect(x - bw / 2, y + 6, bw * Math.max(0, e.hp / e.maxHp), 4);
      g.font = 'bold 12px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'; labels.push({ x, y: Math.max(this.topClamp + 2, topY - 6), side: e.side, text: gp.gen.name, sel: gp.idx === this.selected, w: g.measureText(gp.gen.name).width + 8 });
    }
    if (e.dotT > 0 && q !== 'low') { g.fillStyle = 'rgba(150,220,90,0.8)'; g.fillRect(x - 1, y - 24 * u, 2, 2); }
  }
  drawGateBar(g: CanvasRenderingContext2D, w: WallGeo, frac: number, broken: boolean): void {
    const [x, y] = w.P(w.gateY, -w.side * 4, -10);
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x - 38, y, 76, 8); g.fillStyle = frac > 0.4 ? '#d9b45b' : '#d1524a'; g.fillRect(x - 37, y + 1, 74 * frac, 6);
    g.font = '12px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.textAlign = 'center'; const s = broken ? '城门已破' : `城门 ${Math.round(frac * 100)}%`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(s, x, y + 21); g.fillStyle = '#fff'; g.fillText(s, x, y + 21);
  }

  drawFx(g: CanvasRenderingContext2D, f: Fx, q: string): void {
    const sc = this.sc;
    const lift = this.battle.gate && f.kind === 'arrow' && Math.abs(f.x - this.battle.gate.x) < 28 ? this.wallGeo().h : 0; // 城头放箭
    const X = (v: number, w = f.y) => this.X(v, w);
    const Y = (v: number) => this.Y(v);
    const k = f.t / f.dur;
    const a = Math.max(0, 1 - k);
    const x = X(f.x); const y = Y(f.y) - lift - (f.kind === 'arrow' ? 22 * sc : 0);
    const x2 = X(f.x2, f.y2); const y2 = Y(f.y2) - (f.kind === 'arrow' ? 18 * sc : 0);
    const r = f.r * sc;
    const rnd = (n: number) => { const s = Math.sin(f.seed * 9999 + n * 12.9898) * 43758.5453; return s - Math.floor(s); };
    g.save();
    g.globalAlpha = a;
    g.strokeStyle = f.color; g.fillStyle = f.color; g.lineWidth = 3; g.lineCap = 'round';
    const ring = (cx: number, cy: number, rad: number, lw = 3) => { g.lineWidth = lw; g.beginPath(); g.ellipse(cx, cy, rad, rad * 0.55, 0, 0, 7); g.stroke(); };
    const glow = (cx: number, cy: number, rad: number, alpha: number) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, f.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = a * alpha; g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rad, rad * 0.6, 0, 0, 7); g.fill(); g.globalAlpha = a; g.fillStyle = f.color;
    };
    const ang = f.dir;
    const cheap = q === 'low';
    switch (f.kind) {
      case 'arrow': { g.globalAlpha = 1; const arc = 10 + Math.hypot(x2 - x, y2 - y) * 0.12; const at = (t: number): [number, number] => [x + (x2 - x) * t, y + (y2 - y) * t - Math.sin(t * Math.PI) * arc]; const t = Math.min(1, k * 1.15); const p = at(t); const p0 = at(Math.max(0, t - 0.09)); const L = 11 * sc / (Math.hypot(p[0] - p0[0], p[1] - p0[1]) || 1); g.strokeStyle = '#2b241a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...p); g.lineTo(p[0] - (p[0] - p0[0]) * L, p[1] - (p[1] - p0[1]) * L); g.stroke(); g.strokeStyle = '#d9d0b8'; g.lineWidth = 0.7; g.stroke(); break; }
      case 'fireball': { const t = Math.min(1, k * 1.2); const px = x + (x2 - x) * t; const py = y + (y2 - y) * t - Math.sin(t * Math.PI) * 24; g.beginPath(); g.arc(px, py, 4, 0, 7); g.fill(); break; }
      case 'burst': ring(x, y, r * (0.3 + k), 2); glow(x, y, r, 0.6); break;
      case 'banner': g.fillStyle = f.color; for (let i = 0; i < 5; i++) { g.fillRect(x - 30 + i * 14, y - 70 - k * 30 - i * 4, 8, 3); } break;
      case 'cast': ring(x, y, 12 + k * 40, 3); glow(x, y, 40, 0.5); break;
      case 'quake': { ring(x2 || x, y2 || y, r * (0.4 + k * 0.6), 4); const cx = f.x2 === 0 && f.y2 === 0 ? x : x2; const cy = f.x2 === 0 && f.y2 === 0 ? y : y2; glow(cx, cy, r, 0.4); g.strokeStyle = '#2a1a0a'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const an = i * 0.8 + rnd(i); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * r * (0.5 + k * 0.5), cy + Math.sin(an) * r * 0.5 * (0.5 + k * 0.5)); g.stroke(); } break; }
      case 'slash': case 'blood': { const t = Math.min(1, k * 2.4); g.lineWidth = 8 * (1 - t) + 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (x2 - x) * 0.5 - (y2 - y) * 0.15, y + (y2 - y) * 0.5 + (x2 - x) * 0.15, x + (x2 - x) * t, y + (y2 - y) * t); g.stroke(); g.globalAlpha = a * 0.35; g.lineWidth = f.w * sc * 1.6; g.stroke(); break; }
      case 'beam': g.lineWidth = Math.max(2, 10 * (1 - k)); g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x2, y2 - 10); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); break;
      case 'dash': for (let i = 0; i < 6; i++) { g.globalAlpha = a * (0.6 - i * 0.09); g.lineWidth = 6 - i; g.beginPath(); g.moveTo(x - (x2 - x) * i * 0.02, y + i * 3 - 8); g.lineTo(x + (x2 - x) * Math.min(1, k * 3), y + (y2 - y) * Math.min(1, k * 3) + i * 3 - 8); g.stroke(); } break;
      case 'spin': case 'blades': for (let i = 0; i < 4; i++) { const an = k * 12 + i * Math.PI / 2; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, an, an + 1.0); g.stroke(); } ring(x, y, r * 0.6, 1.5); break;
      case 'bolt': case 'lightning': { const n = f.kind === 'lightning' ? 3 : 1; for (let j = 0; j < n; j++) { const bx = (f.kind === 'lightning' ? x2 + (rnd(j) - 0.5) * r * 1.4 : x2); const by = (f.kind === 'lightning' ? y2 + (rnd(j + 5) - 0.5) * r * 0.6 : y2); if (k > 0.6 - j * 0.1) continue; g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); let px = bx + (rnd(j + 9) - 0.5) * 30; let py = by - 220; g.moveTo(px, py); for (let s = 1; s <= 7; s++) { px = bx + (rnd(j * 7 + s) - 0.5) * 36 * (1 - s / 8); py = by - 220 + s * (220 / 7); g.lineTo(px, py); } g.stroke(); g.strokeStyle = f.color; g.lineWidth = 7; g.globalAlpha = a * 0.4; g.stroke(); g.globalAlpha = a; ring(bx, by, r * 0.5 * (1 - k), 3); } break; }
      case 'roar': ring(x, y, r * (0.2 + k * 0.8), 4); ring(x, y, r * (0.1 + k * 0.5), 2); break;
      case 'aura': case 'focus': glow(x, y, 36 + 20 * Math.sin(k * 9), 0.55); if (!cheap) for (let i = 0; i < 8; i++) { g.fillRect(x - r + rnd(i) * r * 2, y - k * 60 - rnd(i + 3) * 20, 3, 3); } if (f.kind === 'focus') ring(x, y, r * 0.8, 2); break;
      case 'shield': case 'ward': g.lineWidth = 3; g.beginPath(); g.ellipse(x, y - 8, r, r * 0.85, 0, 0, 7); g.stroke(); glow(x, y - 8, r, 0.25); if (f.kind === 'ward') for (let i = 0; i < 6; i++) { g.fillRect(X(f.x) - r + rnd(i) * 2 * r, y - 30 + rnd(i + 2) * 40, 12, 3); } break;
      case 'arrows': { const cx = x2; const cy = y2; glow(cx, cy, r, 0.18); g.strokeStyle = f.color; g.lineWidth = 1.6; for (let i = 0; i < 26; i++) { const t = (k * 3 + i * 0.07) % 1; const ax = cx - r + rnd(i) * r * 2; const ay = cy - r * 0.5 + rnd(i + 40) * r; g.beginPath(); g.moveTo(ax - 8, ay - 90 + t * 90); g.lineTo(ax - 6, ay - 76 + t * 90); g.stroke(); } break; }
      case 'meteor': case 'fire': case 'fireline': case 'poison': case 'frost': case 'fog': case 'break': case 'curse': case 'tide': case 'wave': case 'shock': case 'bind': {
        const cx = f.kind === 'wave' || f.kind === 'tide' || f.kind === 'shock' || f.kind === 'fireline' ? (x + x2) / 2 : x2 || x;
        const cy = f.kind === 'wave' || f.kind === 'tide' || f.kind === 'shock' || f.kind === 'fireline' ? (y + y2) / 2 : y2 || y;
        if (f.kind === 'meteor' && k < 0.5) { const t = k * 2; g.beginPath(); g.arc(cx + (1 - t) * 90, cy - (1 - t) * 260, 10 + t * 8, 0, 7); g.fill(); g.lineWidth = 6; g.beginPath(); g.moveTo(cx + (1 - t) * 90, cy - (1 - t) * 260); g.lineTo(cx + (1 - t) * 130, cy - (1 - t) * 330); g.stroke(); break; }
        const lineKind = f.kind === 'wave' || f.kind === 'tide' || f.kind === 'shock' || f.kind === 'fireline';
        if (lineKind) {
          const n = 6;
          for (let i = 0; i < n; i++) { const t = ((i + k * n * 1.2) / n) % 1; const px = x + (x2 - x) * t; const py = y + (y2 - y) * t; g.lineWidth = 3; g.beginPath(); g.ellipse(px, py, 10 + t * f.w * sc * 0.8, 6 + t * f.w * sc * 0.4, ang, -1.2, 1.2); g.stroke(); if (f.kind === 'fireline') { g.fillStyle = f.kind === 'fireline' ? '#ffb040' : f.color; g.beginPath(); g.moveTo(px - 6, py + 6); g.quadraticCurveTo(px, py - 28 - 10 * Math.sin(t * 9 + k * 20), px + 6, py + 6); g.fill(); } }
          break;
        }
        glow(cx, cy, r * (f.kind === 'meteor' ? 1.1 : 1), 0.5);
        ring(cx, cy, r * (f.kind === 'meteor' ? 0.4 + k : 1), 2);
        const n = cheap ? 6 : 16;
        for (let i = 0; i < n; i++) {
          const px = cx + (rnd(i) - 0.5) * r * 2; const py = cy + (rnd(i + 30) - 0.5) * r * 1.1;
          if (f.kind === 'fire') { g.fillStyle = i % 2 ? '#ffb040' : '#ff5a20'; g.beginPath(); g.moveTo(px - 5, py + 6); g.quadraticCurveTo(px, py - 24 - 8 * Math.sin(k * 14 + i), px + 5, py + 6); g.fill(); }
          else if (f.kind === 'frost') { g.fillStyle = '#d8f4ff'; g.beginPath(); g.moveTo(px, py - 14); g.lineTo(px + 4, py); g.lineTo(px, py + 4); g.lineTo(px - 4, py); g.closePath(); g.fill(); }
          else if (f.kind === 'poison') { g.fillStyle = 'rgba(120,220,80,0.7)'; g.beginPath(); g.arc(px, py - k * 20, 3 + rnd(i) * 4, 0, 7); g.fill(); }
          else if (f.kind === 'fog') { g.fillStyle = 'rgba(200,205,220,0.35)'; g.beginPath(); g.ellipse(px, py, 20, 10, 0, 0, 7); g.fill(); }
          else if (f.kind === 'break') { g.strokeStyle = f.color; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + 10, py + 6 + k * 8); g.lineTo(px + 4, py + 14); g.stroke(); }
          else if (f.kind === 'curse') { g.strokeStyle = f.color; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 4 + k * 6, 0, 5); g.stroke(); }
          else if (f.kind === 'bind') { g.strokeStyle = f.color; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py - 30); g.lineTo(px + 4, py); g.stroke(); }
          else { g.fillStyle = f.color; g.fillRect(px, py - k * 30, 3, 3); }
        }
        break;
      }
      case 'heal': case 'light': case 'wind': case 'summon': case 'ultimate': {
        if (f.kind === 'ultimate') { g.globalAlpha = a * 0.25; g.fillStyle = f.color; g.fillRect(0, 0, this.W, this.H); g.globalAlpha = a; for (let i = 0; i < 3; i++) ring(x, y, (k * 700 + i * 120) % 700, 4); break; }
        if (f.kind === 'light') { g.globalAlpha = a * 0.3; g.fillStyle = f.color; for (let i = 0; i < 12; i++) g.fillRect(this.fx0 + rnd(i) * FIELD_W * sc, this.fy0 - 20, 18, FIELD_H * this.ys + 30); break; }
        if (f.kind === 'wind') { g.lineWidth = 2; for (let i = 0; i < 16; i++) { const yy = this.fy0 + rnd(i) * FIELD_H * this.ys; const xx = this.fx0 + ((rnd(i + 20) + k * 1.2) % 1) * FIELD_W * sc; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 60, yy); g.stroke(); } break; }
        if (f.kind === 'summon') { ring(x, y, r * 0.9 * (0.5 + k), 3); ring(x, y, r * 0.5, 2); break; }
        // heal
        glow(x, y, r, 0.25); g.lineWidth = 3; for (let i = 0; i < 9; i++) { const px = x - r + rnd(i) * r * 2; const py = y + 10 - k * 60 - rnd(i + 8) * 30; g.beginPath(); g.moveTo(px - 4, py); g.lineTo(px + 4, py); g.moveTo(px, py - 4); g.lineTo(px, py + 4); g.stroke(); }
        break;
      }
      default: ring(x, y, r || 30, 3); break;
    }
    g.restore();
  }
}
