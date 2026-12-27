/** 小游戏版战斗界面：战场画在离屏画布，再贴到主画布；HUD 用触控按钮重做。 */
import { Battle, BattleResult, Group, HeroOrder, Order } from '../core/battle';
import { bothAI } from '../core/battleAI';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { SKILLS } from '../data/skills';
import { FORMATIONS } from '../data/formations';
import { LIGHT_NAME, SCENERY_NAME, WEATHER_NAME } from '../ui/battlebg';
import { BattleStage, Quality, STEP } from '../ui/battlestage';
import { audio } from '../ui/audio';
import { plat } from '../ui/platform';
import { C } from './theme';
import { Layer, Rect, Ui } from './ui';
import type { MiniApp } from './app';
import { dialogLayer } from './widgets';

const ORDERS: Array<[Order, string]> = [['advance', '前进'], ['hold', '待命'], ['fallback', '后退'], ['charge', '突击'], ['flee', '撤退']];
const HORDERS: Array<[HeroOrder, string, string]> = [['follow', '随军', '武将跟随部队推进'], ['duel', '寻敌将', '武将主动寻找敌将单挑'], ['hold', '固守', '武将原地固守'], ['retreat', '撤出', '武将撤出战场']];
const SPEEDS = [1, 2, 4];

export interface MiniBattleOpts { quality: Quality; showFps: boolean; speed: number; allowAuto: boolean; onDone: (r: BattleResult, auto: boolean) => void }

export class MiniBattle extends BattleStage implements Layer {
  id = 'battle';
  modal = true;
  opaque = true;
  done = false;
  private lastT = 0;
  private frames: number[] = [];
  fps = 0;
  private uiW = 0; private uiH = 0;
  private hudH = 120;
  private fieldHit: Rect = { x: 0, y: 0, w: 0, h: 0 };
  speedIdx = 0;
  /** 近景（士兵更大，镜头跟随交锋处）/ 远景（整幅战场入屏） */
  near = true;
  private manualUntil = 0;

  constructor(private app: MiniApp, battle: Battle, public opts: MiniBattleOpts) {
    super(battle, opts.quality, opts.speed);
    this.speedIdx = Math.max(0, SPEEDS.indexOf(opts.speed));
    this.topFrac = [0.33, 0.36];
    this.scrollable = true; this.sideRing = true; this.singleBubble = true;
    this.pauseText = '已暂停'; this.pauseSize = 28;
    this.canvas = app.env.createCanvas(2, 2);
    this.g = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    const first = battle.groups.findIndex((g) => g.side === this.mySide() && g.status === 'active');
    this.selected = first < 0 ? 0 : first;
    audio.music('battle'); audio.sfx('horn');
    this.relayout();
  }

  viewSize(): { W: number; H: number; dpr: number } { return { W: this.uiW, H: this.uiH, dpr: this.app.env.pixelRatio }; }
  override hiddenNow(): boolean { return this.app.hidden; }

  relayout(): void {
    const ui = this.app.ui;
    this.uiW = ui.W; this.uiH = ui.H;
    this.hudH = 100;
    this.hudBottom = this.hudH + ui.safe.b + 10;
    this.zoom = this.near ? this.nearZoom() : 1;
    this.topClamp = ui.area.y + 56;
    this.resize();
  }

  /** 近景倍率：让屏幕大约容纳 760 个战场单位的宽度 */
  private nearZoom(): number { const fit = Math.min(this.uiW / 1600, (this.uiH * 0.66) / 380); return Math.max(1, Math.min(2.6, this.uiW / 760 / fit)); }
  setNear(v: boolean): void { this.near = v; this.zoom = v ? this.nearZoom() : 1; this.resize(); if (!v) this.setCam(0); }

  /** 战斗期间的帧率与单位数（供性能记录） */
  stats(): { fps: number; units: number; costMs: number; dpr: number } { return { fps: this.fps, units: this.battle.alive[0].length + this.battle.alive[1].length, costMs: Math.round(this.cost * 100) / 100, dpr: this.dpr }; }
  /** 逻辑 + 战场绘制的每帧耗时（指数平均，毫秒） */
  cost = 0;

  // ---------- 指令 ----------
  setSpeed(i: number): void { this.speedIdx = i; this.speed = SPEEDS[i]!; this.paused = false; }
  togglePause(): void { this.paused = !this.paused; }
  toggleAuto(): void { if (this.opts.allowAuto) this.auto = !this.auto; }
  quickResolve(): void {
    if (!this.opts.allowAuto || this.battle.result) return;
    this.battle.aiSide = [true, true];
    this.battle.runToEnd(0.1, (bb) => bothAI(bb));
  }
  cast(gi: number, slot: number): void {
    if (!this.battle.castSkill(gi, slot)) this.app.ui.sound('err');
  }
  retreatAll(): void {
    const my = this.mySide();
    this.battle.setSideOrder(my, 'flee');
    for (const g of this.battle.groups) if (g.side === my) g.heroOrder = 'retreat';
  }

  // ---------- 层接口 ----------
  back(): boolean { this.togglePause(); return true; }

  draw(ui: Ui): void {
    if (ui.W !== this.uiW || ui.H !== this.uiH) this.relayout();
    const t0 = plat.now();
    const active = ui.top() === this;
    const dtReal = this.lastT ? Math.min(0.1, (ui.time - this.lastT) / 1000) : 0;
    this.lastT = ui.time;
    this.frames.push(ui.time);
    while (this.frames.length > 1 && ui.time - this.frames[0]! > 1000) this.frames.shift();
    this.fps = this.frames.length;
    const b = this.battle;
    if (active) {
      this.tick(dtReal);
      if (this.near && ui.time > this.manualUntil) this.followAction(dtReal);
      if (b.result && !this.done) this.finish();
      this.warm();
    }
    this.paint(this.paused || !active ? 1 : this.acc / STEP);
    if (active) this.adapt(dtReal);
    const g = ui.g;
    g.drawImage(this.canvas, 0, 0, ui.W, ui.H);
    this.cost = this.cost * 0.9 + (plat.now() - t0) * 0.1;
    ui.resetFont();
    this.hud(ui);
    ui.anim = true; ui.animInterval = 0;
  }
  finish(): void {
    this.done = true;
    const r = this.battle.result!;
    const my = this.mySide();
    const won = r.winner === my;
    audio.music(won ? 'victory' : 'defeat');
    const reason = ({ annihilation: '歼灭对手', rout: '敌军溃败', timeout: '对峙超时', retreat: '一方撤退' } as Record<string, string>)[r.reason] ?? '';
    this.app.ui.push(dialogLayer('battle-result-dlg', {
      title: won ? '大获全胜' : '战败', width: 440, closable: false,
      body: (f) => f.kv([['战斗用时', `${Math.round(r.time)} 秒`], ['我方损兵', String(Math.round(r.lost[my]))], ['敌方损兵', String(Math.round(r.lost[1 - my as 0 | 1]))], ['结果', reason]]),
      buttons: [{ label: '继续', o: { primary: true }, tap: () => { this.app.ui.pop('battle-result-dlg'); this.opts.onDone(r, this.auto); } }],
    }));
  }

  // ---------- HUD ----------
  private mine(): Group[] { return this.battle.groups.filter((g) => g.side === this.mySide()); }

  private hud(ui: Ui): void {
    const g = ui.g;
    const b = this.battle; const my = this.mySide();
    const a = ui.area;
    // 战场手势：点按选中己方武将；单指拖动平移镜头；双指张合切换近景/远景
    this.fieldHit = { x: 0, y: 0, w: ui.W, h: ui.H - this.hudH - ui.safe.b };
    ui.hot(this.fieldHit, (x, y) => {
      let best = -1; let bd = 70 * 70;
      for (const gp of this.mine()) {
        const hero = gp.hero; if (!hero || gp.status !== 'active') continue;
        const sx = this.X(hero.x, hero.y); const sy = this.Y(hero.y) - 40 * this.sc;
        const d = (sx - x) ** 2 + (sy - y) ** 2;
        if (d < bd) { bd = d; best = gp.idx; }
      }
      if (best >= 0) { this.selected = best; ui.sound('click'); }
    }, {
      quiet: true,
      drag: (e) => { if (e.phase === 'move' && this.camMax > 0) { this.setCam(this.cam - e.dx); this.manualUntil = ui.time + 4500; } },
      pinch: (fct) => { if (fct > 1.15 && !this.near) this.setNear(true); else if (fct < 0.87 && this.near) this.setNear(false); },
    });

    // 顶部条：双方兵力（不透明，盖住后面的名牌与气泡）
    const topH = 40;
    const right = ui.topRight;
    g.fillStyle = 'rgba(8,10,16,0.97)'; g.fillRect(0, 0, ui.W, a.y + topH);
    g.fillStyle = C.line; g.fillRect(0, a.y + topH, ui.W, 1);
    const rem = (side: 0 | 1) => {
      let t = 0;
      for (const gp of b.groups) if (gp.side === side) { if (gp.status === 'queued') t += gp.gen.troops; else if (gp.status === 'active') for (const e of gp.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) t += (e.hp / e.maxHp) * gp.per; }
      return t;
    };
    const btnY = a.y + 3; const bh = 34;
    let bx = right;
    const addBtn = (w: number, label: string, tap: () => void, o: Parameters<Ui['button']>[3] = {}) => { bx -= w; ui.button({ x: bx, y: btnY, w, h: bh }, label, tap, { size: 14, ...o }); bx -= 5; };
    addBtn(46, '更多', () => this.moreMenu());
    addBtn(50, this.near ? '近景' : '远景', () => this.setNear(!this.near), { sub: undefined });
    addBtn(52, '自动', () => this.toggleAuto(), { active: this.auto, disabled: !this.opts.allowAuto });
    addBtn(46, `${SPEEDS[this.speedIdx]}x`, () => this.setSpeed((this.speedIdx + 1) % SPEEDS.length));
    addBtn(52, this.paused ? '继续' : '暂停', () => this.togglePause(), { active: this.paused, size: 14 });
    const left = a.x + 4;
    const barsW = Math.max(70, (bx - left - 62) / 2 - 8);
    const tm = `${Math.floor(b.time / 60)}:${String(Math.floor(b.time % 60)).padStart(2, '0')}`;
    ui.text(tm, left, a.y + 14, { size: 14, bold: true, color: C.gold });
    ui.text(ui.ellipsize(b.setup.title, 52, 11), left, a.y + 30, { size: 11, color: C.dim });
    let sx = left + 58;
    const queuedEnemy = b.groups.filter((x) => x.side !== my && x.status === 'queued').length;
    for (const side of [my, (1 - my) as 0 | 1]) {
      const fo = FACTIONS[b.setup.sides[side].faction]!;
      const cur = rem(side);
      g.fillStyle = side === my ? '#59b0ff' : '#ff6a58'; g.beginPath(); g.arc(sx + 5, a.y + 11, 4, 0, 7); g.fill();
      ui.text(`${fo.name}${side === my ? '·我' : '·敌'}${side !== my && queuedEnemy ? ` (后续${queuedEnemy}将)` : ''}`, sx + 14, a.y + 11, { size: 12 });
      ui.text(String(Math.round(cur)), sx + barsW, a.y + 11, { size: 12, align: 'right', color: C.gold });
      ui.bar({ x: sx, y: a.y + 22, w: barsW, h: 9 }, cur / Math.max(1, b.initialTroops[side]), side === my ? '#59b0ff' : '#ff6a58');
      sx += barsW + 12;
    }
    if (this.opts.showFps) ui.text(`${this.fps} 帧 · ${b.alive[0].length + b.alive[1].length} 单位 · 像素倍率 ${this.dpr.toFixed(1)}`, ui.W / 2, a.y + topH + 12, { size: 12, color: C.dim, align: 'center', shadow: true });

    // 底部：部队头像条 + 所选部队的指令、武将指令与技能（总高 100）
    const y0 = ui.H - ui.safe.b - this.hudH;
    g.fillStyle = 'rgba(8,10,16,0.92)'; g.fillRect(0, y0 - 4, ui.W, this.hudH + 4 + ui.safe.b);
    g.fillStyle = C.line; g.fillRect(0, y0 - 4, ui.W, 1);
    const mine = this.mine();
    const tw = 48; const tg = 4;
    mine.forEach((gp, i) => this.tile(ui, gp, { x: a.x + i * (tw + tg), y: y0 + 1, w: tw, h: 60 }));
    const tilesW = Math.max(3, mine.length) * (tw + tg);
    const sel = b.groups[this.selected];
    if (sel && sel.side === my) {
      let troops = 0;
      for (const e of sel.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) troops += (e.hp / e.maxHp) * sel.per;
      if (sel.status === 'queued') troops = sel.gen.troops;
      ui.text(`${sel.gen.name} Lv${sel.gen.lv} ${UNITS[sel.gen.unit]!.name}`, a.x + 2, y0 + 70, { size: 13, bold: true });
      ui.text(`兵 ${Math.min(sel.startTroops, Math.round(troops))}/${sel.startTroops}  气 ${Math.round(sel.morale)}`, a.x + 2, y0 + 88, { size: 12, color: C.dim });
    }
    const mx = a.x + tilesW + 8;
    const rightW = 170;
    const midW = ui.W - ui.safe.r - mx - rightW - 8;
    if (sel && sel.side === my) {
      const ow = (midW - 4 * 4) / 5;
      ORDERS.forEach(([o, name], i) => ui.button({ x: mx + i * (ow + 4), y: y0 + 1, w: ow, h: 42 }, name, () => { b.setGroupOrder(sel.idx, o); }, { size: 15, active: sel.order === o, danger: o === 'flee' && sel.order === o }));
      const hw = (midW - 3 * 4) / 4;
      HORDERS.forEach(([o, name, desc], i) => ui.button({ x: mx + i * (hw + 4), y: y0 + 47, w: hw, h: 36 }, name, () => b.setHeroOrder(sel.idx, o), { size: 13, active: sel.heroOrder === o, long: () => { ui.popup = { lines: [desc], x: mx + i * (hw + 4), y: y0 + 47, title: `武将：${name}` }; } }));
      ui.text('部队指令 / 武将指令', mx + midW / 2, y0 + 92, { size: 11, color: C.dim, align: 'center' });
      const kw = (rightW - 6) / 2;
      sel.gen.skills.slice(0, 4).forEach((sid, i) => {
        const sk = SKILLS[sid]!; const cd = sel.cds[i]!;
        const r = { x: ui.W - ui.safe.r - rightW + (i % 2) * (kw + 6), y: y0 + 1 + Math.floor(i / 2) * 44, w: kw, h: 40 };
        const ready = cd <= 0 && sel.mp >= sk.cost && sel.status === 'active';
        ui.button(r, sk.name, () => this.cast(sel.idx, i), { size: 13, disabled: !ready, sub: cd > 0 ? `冷却 ${Math.ceil(cd)}s` : `技力 ${sk.cost}`, long: () => { ui.popup = { title: sk.name, lines: [`技力 ${sk.cost}  冷却 ${sk.cd}s`, sk.desc], x: r.x, y: r.y }; } });
        if (cd > 0) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(r.x + 2, r.y + r.h - 5, (r.w - 4) * Math.min(1, cd / sk.cd), 3); }
      });
      if (!sel.gen.skills.length) ui.text('该将没有武将技', ui.W - ui.safe.r - rightW + 4, y0 + 20, { size: 13, color: C.dim });
      ui.text('长按技能键看说明', ui.W - ui.safe.r - rightW / 2, y0 + 92, { size: 11, color: C.dim, align: 'center' });
    }
  }

  /** 头像条上的一格：头像、体力条、技力条；点按选中，长按看详情 */
  private tile(ui: Ui, gp: Group, r: Rect): void {
    const g = ui.g; const b = this.battle;
    const fac = FACTIONS[b.setup.sides[gp.side].faction]!;
    const sel = gp.idx === this.selected;
    const key = ui.keyOf(r, 'gtile');
    ui.box(r, sel ? '#33405f' : '#1c2333', sel ? C.gold : C.lineSoft, 8, sel ? 2 : 1);
    this.app.portraits.draw(g, gp.gen.id, r.x + 3, r.y + 3, 42, { color: fac.color, dim: gp.status === 'done' || gp.status === 'queued' });
    const hero = gp.hero;
    ui.bar({ x: r.x + 4, y: r.y + 48, w: r.w - 8, h: 5 }, hero ? hero.hp / hero.maxHp : 0, C.good);
    ui.bar({ x: r.x + 4, y: r.y + 54, w: r.w - 8, h: 4 }, gp.mp / gp.maxMp, '#6aa8ff');
    const state = gp.status === 'queued' ? '待' : gp.status === 'done' ? '退' : gp.routed ? '溃' : gp.heroDown ? '倒' : gp.heroFled ? '退' : '';
    if (state) { ui.box({ x: r.x + 3, y: r.y + 3, w: 18, h: 18 }, 'rgba(120,30,26,0.92)', null, 4); ui.text(state, r.x + 12, r.y + 12.5, { size: 12, bold: true, align: 'center' }); }
    ui.addHit({ r, key, tap: () => { if (gp.status !== 'queued' && gp.status !== 'done') { this.selected = gp.idx; ui.sound('click'); } else ui.toast(gp.status === 'queued' ? `${gp.gen.name} 尚未出阵，前方有部队倒下后会补上。` : `${gp.gen.name} 已退出战斗。`); }, long: () => { ui.popup = { title: gp.gen.name, lines: [`Lv${gp.gen.lv} ${UNITS[gp.gen.unit]!.name} · ${FORMATIONS[gp.gen.formation]!.name}`, `出战兵力 ${gp.startTroops}  士气 ${Math.round(gp.morale)}`], x: r.x, y: r.y }; }, quiet: true });
  }

  private moreMenu(): void {
    const ui = this.app.ui;
    const my = this.mySide();
    const b = this.battle;
    this.paused = true;
    ui.push(dialogLayer('battle-more', {
      title: '战斗菜单', width: 420, closable: true, onClose: () => { this.paused = false; },
      body: (f) => {
        f.dim('对全军下达指令，或结束战斗。');
        f.btns(ORDERS.map(([o, name]) => ({ label: `全军${name}`, tap: () => { b.setSideOrder(my, o); ui.toast(`全军${name}`); } })), { minW: 90, h: 42 });
        f.btns([
          { label: '快速结算', tap: () => { ui.pop('battle-more'); this.paused = false; this.quickResolve(); }, o: { disabled: !this.opts.allowAuto } },
          { label: '全军撤退', tap: () => { ui.pop('battle-more'); this.paused = false; this.retreatAll(); }, o: { danger: true } },
        ]);
        const lk = this.look();
        f.dim(`${SCENERY_NAME[lk.scenery]}·${LIGHT_NAME[lk.light]}·${WEATHER_NAME[lk.weather]}  画质：${({ low: '低', medium: '中', high: '高' })[this.quality]}（当前像素倍率 ${this.dpr.toFixed(1)}）`);
      },
      buttons: [{ label: '继续战斗', o: { primary: true }, tap: () => { ui.pop('battle-more'); this.paused = false; } }],
    }));
  }

  destroy(): void { /* 离屏画布交给 GC */ }
  /** 性能自检用：当前离屏像素数 */
  pixels(): number { return this.canvas.width * this.canvas.height; }
  nowMs(): number { return plat.now(); }
}
