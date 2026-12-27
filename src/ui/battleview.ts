import { Battle, BattleResult } from '../core/battle';
import { bothAI } from '../core/battleAI';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { SKILLS } from '../data/skills';
import { FORMATIONS } from '../data/formations';
import { LIGHT_NAME, SCENERY_NAME, WEATHER_NAME } from './battlebg';
import { HeroOrder, Order, Group } from '../core/battle';
import { bar, clear, h } from './dom';
import { portrait } from './portrait';
import { audio } from './audio';
import { BattleStage, STEP } from './battlestage';

export interface BattleOpts {
  quality: 'low' | 'medium' | 'high';
  showFps: boolean;
  speed: number;
  onDone: (r: BattleResult, auto: boolean) => void;
  allowAuto: boolean;
}

const ORDERS: Array<[Order, string, string]> = [['advance', '前进', 'Q'], ['hold', '待命', 'W'], ['fallback', '后退', 'E'], ['charge', '突击', 'R'], ['flee', '撤退', 'T']];
const HORDERS: Array<[HeroOrder, string]> = [['follow', '随军'], ['duel', '寻敌将'], ['hold', '固守'], ['retreat', '撤出']];

export class BattleView extends BattleStage {
  el: HTMLElement;
  opts: BattleOpts;
  raf = 0;
  last = 0;
  done = false;
  frames: number[] = [];
  fps = 0;
  cost = 0;
  cards = new Map<number, { root: HTMLElement; troops: HTMLElement; hp: HTMLElement; mp: HTMLElement; skills: HTMLButtonElement[]; ord: HTMLButtonElement[]; hord: HTMLButtonElement[]; order?: Order }>();
  hudTime!: HTMLElement;
  hudBars!: HTMLElement;
  enemyBox!: HTMLElement;
  fpsEl!: HTMLElement;
  speedBtns: HTMLButtonElement[] = [];
  keyHandler: (e: KeyboardEvent) => void;
  resizeHandler: () => void;
  eventBudget = 0;
  lastFlash = 0;

  constructor(root: HTMLElement, battle: Battle, opts: BattleOpts) {
    super(battle, opts.quality, opts.speed);
    this.opts = opts;
    this.el = h('div', { class: 'screen', id: 'battle' });
    this.canvas = h('canvas', { id: 'battlecanvas' });
    this.g = this.canvas.getContext('2d')!;
    this.el.appendChild(this.canvas);
    this.buildHud();
    root.appendChild(this.el);
    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);
    this.keyHandler = (e) => this.onKey(e);
    window.addEventListener('keydown', this.keyHandler);
    this.resize();
    const first = battle.groups.findIndex((g) => g.side === this.mySide() && g.status === 'active');
    this.selected = first < 0 ? 0 : first;
    audio.music('battle');
    audio.sfx('horn');
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  viewSize(): { W: number; H: number; dpr: number } { return { W: window.innerWidth, H: window.innerHeight - 56, dpr: window.devicePixelRatio || 1 }; }
  override hiddenNow(): boolean { return document.hidden; }
  override onCanvasResized(): void { this.canvas.style.width = this.W + 'px'; this.canvas.style.height = this.H + 'px'; }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyHandler);
    this.el.remove();
  }

  // ---------- HUD ----------
  buildHud(): void {
    const b = this.battle;
    const s0 = b.setup.sides[0];
    const s1 = b.setup.sides[1];
    this.hudTime = h('span', { class: 'gold', id: 'btime' }, '0:00');
    this.hudBars = h('div', { class: 'grow row', style: { gap: '10px' } });
    this.fpsEl = h('span', { class: 'dim', style: { fontSize: '12px', display: this.opts.showFps ? '' : 'none' } }, '');
    const mkSpeed = (label: string, v: number) => {
      const btn = h('button', { class: 'small', onclick: () => this.setSpeed(v) }, label) as HTMLButtonElement;
      this.speedBtns.push(btn);
      return btn;
    };
    const top = h('div', { id: 'bhud-top' },
      h('h2', {}, b.setup.title),
      h('span', { class: 'dim' }, `${SCENERY_NAME[this.look().scenery]}·${LIGHT_NAME[this.look().light]}·${WEATHER_NAME[this.look().weather]}`),
      h('span', {}, '用时 ', this.hudTime),
      this.hudBars,
      this.fpsEl,
      h('div', { class: 'row speed' }, mkSpeed('暂停', 0), mkSpeed('1x', 1), mkSpeed('2x', 2), mkSpeed('4x', 4)));
    void s0; void s1;
    this.el.appendChild(top);
    this.enemyBox = h('div', { class: 'enemybar' });
    this.el.appendChild(this.enemyBox);
    const bottom = h('div', { id: 'bhud-bottom' });
    const my = this.mySide();
    for (const g of b.groups.filter((x) => x.side === my)) this.makeCard(g, bottom);
    const glob = h('div', { class: 'bglobal' },
      h('div', { class: 'dim', style: { fontSize: '12px', textAlign: 'right' } }, '全军指令（Shift+键）'),
      h('div', { class: 'row' }, ...ORDERS.map(([o, name, key]) => h('button', { title: `全军${name} (Shift+${key})`, onclick: () => b.setSideOrder(my, o) }, name))),
      h('div', { class: 'row' },
        h('button', { id: 'btn-auto', class: this.opts.allowAuto ? '' : 'small', onclick: () => this.toggleAuto(), disabled: !this.opts.allowAuto, title: '自动战斗 (A)' }, '自动战斗'),
        h('button', { id: 'btn-quick', onclick: () => this.quickResolve(), disabled: !this.opts.allowAuto, title: '快速结算 (F)' }, '快速结算'),
        h('button', { class: 'danger', id: 'btn-retreat', onclick: () => { b.setSideOrder(my, 'flee'); for (const g of b.groups) if (g.side === my) g.heroOrder = 'retreat'; }, title: '全军撤退' }, '撤退')),
      h('div', { class: 'dim', style: { fontSize: '11px', textAlign: 'right' } }, '1-3 选将 · Q前进 W待命 E后退 R突击 T撤退 · Z/X/C/V 技能 · 空格暂停'));
    bottom.appendChild(glob);
    this.el.appendChild(bottom);
    this.setSpeed(this.speed);
  }

  makeCard(g: Group, parent: HTMLElement): void {
    const gen = g.gen;
    const fac = FACTIONS[this.battle.setup.sides[g.side].faction]!;
    const troops = h('span', { class: 'dim' }, '');
    const hp = bar(1, 'hp');
    const mp = bar(1, 'mp');
    const ordBtns: HTMLButtonElement[] = ORDERS.map(([o, name]) => h('button', { 'data-order': o, onclick: () => { this.selected = g.idx; this.battle.setGroupOrder(g.idx, o); } }, name) as HTMLButtonElement);
    const hordBtns: HTMLButtonElement[] = HORDERS.map(([o, name]) => h('button', { 'data-horder': o, title: '武将行动：' + name, onclick: () => { this.battle.setHeroOrder(g.idx, o); } }, name) as HTMLButtonElement);
    const skillBtns: HTMLButtonElement[] = gen.skills.map((sid, i) => {
      const sk = SKILLS[sid]!;
      const cdo = h('span', { class: 'cdo' });
      const btn = h('button', { class: 'skillbtn', title: `${sk.name}（${['Z', 'X', 'C', 'V'][i]}）技力${sk.cost} 冷却${sk.cd}s：${sk.desc}`, onclick: () => { this.selected = g.idx; this.cast(g.idx, i); } }, sk.name, cdo) as HTMLButtonElement;
      (btn as any)._cdo = cdo;
      return btn;
    });
    const u = UNITS[gen.unit]!;
    const root = h('div', { class: 'gcard', 'data-group': g.idx, onclick: () => { this.selected = g.idx; } },
      h('div', { class: 'row' },
        portrait(gen.id, 44, fac.color),
        h('div', { class: 'grow' },
          h('div', { class: 'gname' }, gen.name, h('div', { class: 'dim', style: { fontWeight: 'normal', fontSize: '11px' } }, `Lv${gen.lv} ${u.name}·${FORMATIONS[gen.formation]!.name}`)),
          troops, hp, mp)),
      h('div', { class: 'ords' }, ...ordBtns),
      h('div', { class: 'ords' }, ...hordBtns),
      h('div', { class: 'ords' }, ...skillBtns));
    parent.appendChild(root);
    this.cards.set(g.idx, { root, troops, hp: hp.firstChild as HTMLElement, mp: mp.firstChild as HTMLElement, skills: skillBtns, ord: ordBtns, hord: hordBtns });
  }

  setSpeed(v: number): void {
    this.speed = v;
    this.paused = v === 0;
    this.speedBtns.forEach((b, i) => b.classList.toggle('active', [0, 1, 2, 4][i] === v));
  }

  toggleAuto(): void {
    if (!this.opts.allowAuto) return;
    this.auto = !this.auto;
    document.getElementById('btn-auto')?.classList.toggle('active', this.auto);
  }

  cast(gi: number, slot: number): void {
    if (this.battle.castSkill(gi, slot)) return;
    // 失败提示
    const c = this.cards.get(gi);
    c?.root.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], { duration: 160 });
  }

  quickResolve(): void {
    if (!this.opts.allowAuto || this.battle.result) return;
    const b = this.battle;
    b.aiSide = [true, true];
    b.runToEnd(0.1, (bb) => bothAI(bb));
  }

  onKey(e: KeyboardEvent): void {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const b = this.battle;
    const my = this.mySide();
    const k = e.key.toLowerCase();
    const mine = b.groups.filter((g) => g.side === my);
    if (k === ' ') { e.preventDefault(); this.setSpeed(this.paused ? 1 : 0); return; }
    if (['1', '2', '3'].includes(k)) { const active = mine.filter((g) => g.status === 'active'); const g = active[Number(k) - 1]; if (g) this.selected = g.idx; return; }
    const ordMap: Record<string, Order> = { q: 'advance', w: 'hold', e: 'fallback', r: 'charge', t: 'flee' };
    if (ordMap[k]) { if (e.shiftKey) b.setSideOrder(my, ordMap[k]!); else b.setGroupOrder(this.selected, ordMap[k]!); return; }
    const sk = ['z', 'x', 'c', 'v'].indexOf(k);
    if (sk >= 0) { this.cast(this.selected, sk); return; }
    if (k === 'a') this.toggleAuto();
    if (k === 'f') this.quickResolve();
  }


  // ---------- 主循环 ----------
  loop(now: number): void {
    const tStart = performance.now();
    const dtReal = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.frames.push(now);
    while (this.frames.length > 1 && now - this.frames[0]! > 1000) this.frames.shift();
    this.fps = this.frames.length;
    (window as any).__battleFps = this.fps;
    const b = this.battle;
    this.tick(dtReal);
    if (b.result && !this.done) this.finish();
    this.warm();
    this.paint(this.paused ? 1 : this.acc / STEP);
    this.updateHud();
    this.cost = this.cost * 0.9 + (performance.now() - tStart) * 0.1;
    (window as any).__battleCost = this.cost;
    this.adapt(dtReal);
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }


  finish(): void {
    this.done = true;
    const r = this.battle.result!;
    const my = this.mySide();
    const won = r.winner === my;
    audio.music(won ? 'victory' : 'defeat');
    const panel = h('div', { class: 'modal-bg', style: { background: 'rgba(5,7,10,0.55)' } },
      h('div', { class: 'modal', style: { width: '520px' } },
        h('div', { class: 'modal-head' }, h('h2', {}, won ? '大获全胜' : '战败')),
        h('div', { class: 'modal-body' },
          h('div', { class: 'kv' },
            h('span', { class: 'k' }, '战斗用时'), h('span', {}, `${Math.round(r.time)} 秒`),
            h('span', { class: 'k' }, '我方损兵'), h('span', {}, String(Math.round(r.lost[my]))),
            h('span', { class: 'k' }, '敌方损兵'), h('span', {}, String(Math.round(r.lost[1 - my as 0 | 1]))),
            h('span', { class: 'k' }, '结果'), h('span', {}, ({ annihilation: '歼灭对手', rout: '敌军溃败', timeout: '对峙超时', retreat: '一方撤退' } as any)[r.reason]))),
        h('div', { class: 'modal-foot' }, h('button', { class: 'primary', id: 'btn-battle-done', onclick: () => { panel.remove(); cancelAnimationFrame(this.raf); this.opts.onDone(r, this.auto); } }, '继续'))));
    this.el.appendChild(panel);
  }

  updateHud(): void {
    const b = this.battle;
    const my = this.mySide();
    this.hudTime.textContent = `${Math.floor(b.time / 60)}:${String(Math.floor(b.time % 60)).padStart(2, '0')}`;
    if (this.opts.showFps) this.fpsEl.textContent = `${this.fps} 帧 · 单位 ${b.alive[0].length + b.alive[1].length}`;
    // 双方兵力条
    const rem = (side: 0 | 1) => {
      let t = 0;
      for (const g of b.groups) if (g.side === side) { if (g.status === 'queued') t += g.gen.troops; else if (g.status === 'active') for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) t += (e.hp / e.maxHp) * g.per; }
      return t;
    };
    clear(this.hudBars);
    for (const side of [my, (1 - my) as 0 | 1]) {
      const f = FACTIONS[b.setup.sides[side].faction]!;
      const cur = rem(side);
      this.hudBars.appendChild(h('div', { class: 'grow', style: { maxWidth: '300px' } },
        h('div', { class: 'row', style: { justifyContent: 'space-between', fontSize: '12px' } }, h('span', {}, h('span', { class: 'fdot', style: { background: f.color } }), f.name, side === my ? '（我方）' : ''), h('span', {}, String(Math.round(cur)))),
        bar(cur / Math.max(1, b.initialTroops[side]), side === my ? 'green' : 'hp')));
    }
    // 我方卡片
    for (const [gi, c] of this.cards) {
      const g = b.groups[gi]!;
      c.root.classList.toggle('sel', gi === this.selected);
      c.root.style.opacity = g.status === 'done' ? '0.35' : g.status === 'queued' ? '0.7' : '1';
      let troops = 0;
      for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) troops += (e.hp / e.maxHp) * g.per;
      if (g.status === 'queued') troops = g.gen.troops;
      const state = g.status === 'queued' ? '待命出战' : g.status === 'done' ? '已退出' : g.routed ? '溃败' : '';
      c.troops.textContent = `兵${Math.min(g.startTroops, Math.round(troops))}/${g.startTroops} 气${Math.round(g.morale)} ${state}${g.heroDown ? ' 将倒' : g.heroFled ? ' 将退' : ''}`;
      const hero = g.hero;
      c.hp.style.width = hero ? Math.max(0, (hero.hp / hero.maxHp) * 100) + '%' : '0%';
      c.mp.style.width = Math.max(0, (g.mp / g.maxMp) * 100) + '%';
      c.ord.forEach((btn) => btn.classList.toggle('active', btn.dataset.order === g.order));
      c.hord.forEach((btn) => btn.classList.toggle('active', btn.dataset.horder === g.heroOrder));
      c.skills.forEach((btn, i) => {
        const sk = SKILLS[g.gen.skills[i]!]!;
        const cd = g.cds[i]!;
        const ready = cd <= 0 && g.mp >= sk.cost && g.status === 'active';
        btn.style.opacity = ready ? '1' : '0.55';
        const cdo = (btn as any)._cdo as HTMLElement;
        cdo.style.width = cd > 0 ? Math.min(100, (cd / sk.cd) * 100) + '%' : '0%';
      });
    }
    // 敌方简表
    clear(this.enemyBox);
    for (const g of b.groups.filter((x) => x.side !== my)) {
      if (g.status !== 'active') continue;
      this.enemyBox.appendChild(h('div', { class: 'etag' }, `${g.gen.name} ${UNITS[g.gen.unit]!.name}`, bar(g.hero ? g.hero.hp / g.hero.maxHp : 0, 'hp')));
    }
    const q = b.groups.filter((x) => x.side !== my && x.status === 'queued').length;
    if (q) this.enemyBox.appendChild(h('div', { class: 'etag dim' }, `敌后续将领 ${q} 人`));
  }
}
