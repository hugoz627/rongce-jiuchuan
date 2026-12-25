import { Battle, BattleResult, Ent, Fx, FIELD_H, FIELD_W, Group, HeroOrder, Order } from '../core/battle';
import { battleAI } from '../core/battleAI';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { SKILLS } from '../data/skills';
import { FORMATIONS } from '../data/formations';
import { sprite, HERO_DIMS, SOLDIER_DIMS, HeroLook, weaponForHero } from './sprites';
import { GENERALS } from '../data/generals';
import { bar, clear, h } from './dom';
import { portrait } from './portrait';
import { audio } from './audio';
import { loreOf } from '../data/lore';

export interface BattleOpts {
  quality: 'low' | 'medium' | 'high';
  showFps: boolean;
  speed: number;
  onDone: (r: BattleResult, auto: boolean) => void;
  allowAuto: boolean;
}

const ORDERS: Array<[Order, string, string]> = [['advance', '前进', 'Q'], ['hold', '待命', 'W'], ['fallback', '后退', 'E'], ['charge', '突击', 'R'], ['flee', '撤退', 'T']];
const HORDERS: Array<[HeroOrder, string]> = [['follow', '随军'], ['duel', '寻敌将'], ['hold', '固守'], ['retreat', '撤出']];
const STEP = 1 / 30;

export class BattleView {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  battle: Battle;
  opts: BattleOpts;
  speed: number;
  paused = false;
  auto = false;
  selected = 0;
  sc = 1;
  ys = 1;
  fx0 = 0;
  fy0 = 0;
  W = 1280;
  H = 664;
  bg: HTMLCanvasElement | null = null;
  raf = 0;
  last = 0;
  acc = 0;
  aiT = 0;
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
  bubbles: Array<{ gi: number; text: string; t: number; dur: number }> = [];
  lastSpeak = new Map<number, number>();
  lastFlash = 0;

  constructor(root: HTMLElement, battle: Battle, opts: BattleOpts) {
    this.battle = battle;
    this.opts = opts;
    this.speed = opts.speed;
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

  private looks = new Map<number, HeroLook>();
  lookOf(gp: Group): HeroLook {
    let l = this.looks.get(gp.idx);
    if (!l) {
      const def = GENERALS[gp.gen.id];
      const arch = def?.arch ?? 'B';
      const unitCav = gp.gen.unit === 5 || gp.gen.unit === 6;
      const mounted = unitCav || ((arch === 'C' || arch === 'L' || arch === 'W' || arch === 'B') && gp.gen.id % 3 !== 0);
      const col = FACTIONS[this.battle.setup.sides[gp.side].faction]!.color;
      l = { id: gp.gen.id, ch: gp.gen.name[0] ?? '将', weapon: weaponForHero(arch, gp.gen.id), mounted, cape: col };
      this.looks.set(gp.idx, l);
    }
    return l;
  }

  mySide(): 0 | 1 {
    return this.battle.setup.sides[0].player ? 0 : this.battle.setup.sides[1].player ? 1 : 0;
  }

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
      h('span', { class: 'dim' }, b.setup.terrain === 'forest' ? '林地' : b.setup.terrain === 'hill' ? '山地' : b.setup.terrain === 'river' ? '水畔' : '平原'),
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
    b.runToEnd(0.1, (bb) => { battleAI(bb, 0); battleAI(bb, 1); });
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

  resize(): void {
    this.W = window.innerWidth;
    this.H = window.innerHeight - 56;
    const dpr = 1;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.sc = Math.min(this.W / FIELD_W, (this.H * 0.6) / FIELD_H);
    this.fx0 = (this.W - FIELD_W * this.sc) / 2;
    this.fy0 = this.H * 0.17;
    this.ys = Math.max(0.5, Math.min(this.sc * 1.5, (this.H - this.fy0 - 182) / FIELD_H));
    this.buildBg();
  }

  // ---------- 背景 ----------
  buildBg(): void {
    const c = document.createElement('canvas');
    c.width = this.W; c.height = this.H;
    const g = c.getContext('2d')!;
    const t = this.battle.setup.terrain;
    const pal = { plain: ['#2a3c5e', '#d9a86a', '#58703a', '#3a4c28'], forest: ['#1f3a3a', '#a8b890', '#2e5a34', '#1e3a24'], hill: ['#3a3050', '#e0b078', '#6a6048', '#4a4232'], river: ['#25405e', '#b8d0e0', '#4a7048', '#2c4a3a'] }[t];
    const sky = g.createLinearGradient(0, 0, 0, this.H * 0.45);
    sky.addColorStop(0, pal[0]!); sky.addColorStop(1, pal[1]!);
    g.fillStyle = sky; g.fillRect(0, 0, this.W, this.H);
    // 日轮
    g.fillStyle = 'rgba(255,240,200,0.5)'; g.beginPath(); g.arc(this.W * 0.78, this.H * 0.16, 38, 0, 7); g.fill();
    // 远山
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = ['#46506a', '#38425a', '#2c3548'][layer]!;
      g.beginPath(); g.moveTo(0, this.H * 0.3);
      for (let x = 0; x <= this.W; x += 20) {
        const y = this.H * (0.27 - layer * 0.02) - (Math.sin(x * 0.007 + layer * 2) * 28 + Math.sin(x * 0.019 + layer) * 14) * (1 - layer * 0.2);
        g.lineTo(x, y);
      }
      g.lineTo(this.W, this.H * 0.4); g.lineTo(0, this.H * 0.4); g.closePath(); g.fill();
    }
    // 地面
    const gr = g.createLinearGradient(0, this.H * 0.26, 0, this.H);
    gr.addColorStop(0, pal[2]!); gr.addColorStop(1, pal[3]!);
    g.fillStyle = gr; g.fillRect(0, this.fy0 - 18, this.W, this.H);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 9; i++) g.fillRect(0, this.fy0 + i * ((FIELD_H * this.ys) / 8), this.W, 1);
    // 草丛/石块
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 160; i++) {
      const x = rnd() * this.W; const y = this.fy0 - 10 + rnd() * (this.H - this.fy0 + 10);
      g.fillStyle = rnd() < 0.5 ? 'rgba(30,60,30,0.5)' : 'rgba(120,100,70,0.35)';
      g.beginPath(); g.ellipse(x, y, 6 + rnd() * 8, 2 + rnd() * 2, 0, 0, 7); g.fill();
    }
    if (t === 'forest') {
      for (let i = 0; i < 28; i++) { const x = rnd() * this.W; const y = this.fy0 - 14; g.fillStyle = '#1e3a24'; g.beginPath(); g.moveTo(x - 14, y + 16); g.lineTo(x, y - 30); g.lineTo(x + 14, y + 16); g.fill(); }
    }
    // 城市剪影（攻城）
    const siege = this.battle.setup.siege;
    if (siege && this.battle.gate) {
      const gate = this.battle.gate;
      const defRight = siege.defenderSide === 1;
      const wx = this.fx0 + gate.x * this.sc;
      const x0 = defRight ? wx : 0;
      const x1 = defRight ? this.W : wx;
      g.fillStyle = '#2d2a30';
      for (let x = x0 + 10; x < x1 - 10; x += 34 + rnd() * 20) {
        const hgt = 40 + rnd() * 60;
        g.fillRect(x, this.fy0 - hgt, 30, hgt + 6);
        g.fillStyle = '#4a2a2a';
        g.beginPath(); g.moveTo(x - 4, this.fy0 - hgt); g.lineTo(x + 15, this.fy0 - hgt - 16); g.lineTo(x + 34, this.fy0 - hgt); g.fill();
        g.fillStyle = '#2d2a30';
      }
    }
    this.bg = c;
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
    } else if (!this.done) {
      this.finish();
    }
    this.draw(this.paused ? 1 : this.acc / STEP);
    this.updateHud();
    this.cost = this.cost * 0.9 + (performance.now() - tStart) * 0.1;
    (window as any).__battleCost = this.cost;
    this.raf = requestAnimationFrame((t) => this.loop(t));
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
        this.bubbles = this.bubbles.filter((b) => b.gi !== q.gi);
        this.bubbles.push({ gi: q.gi, text, t: 0, dur: q.kind === 'fall' ? 3.2 : 2.6 });
        if (this.bubbles.length > 4) this.bubbles.shift();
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
    if (this.opts.showFps) this.fpsEl.textContent = `FPS ${this.fps} · 单位 ${b.alive[0].length + b.alive[1].length}`;
    // 双方兵力条
    const rem = (side: 0 | 1) => {
      let t = 0;
      for (const g of b.groups) if (g.side === side) { if (g.status === 'queued') t += g.gen.troops; else if (g.status === 'active') for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) t += (e.hp / e.maxHp) * b.per; }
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
      for (const e of g.ents) if (!e.dead && !e.fled && !e.isHero && !e.isSummon) troops += (e.hp / e.maxHp) * b.per;
      if (g.status === 'queued') troops = g.gen.troops;
      const state = g.status === 'queued' ? '待命出战' : g.status === 'done' ? '已退出' : g.routed ? '溃败' : '';
      c.troops.textContent = `兵${Math.round(troops)}/${g.startTroops} 气${Math.round(g.morale)} ${state}${g.heroDown ? ' 将倒' : g.heroFled ? ' 将退' : ''}`;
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

  // ---------- 绘制 ----------
  draw(alpha: number): void {
    const g = this.g;
    const b = this.battle;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) g.drawImage(this.bg, 0, 0);
    const sc = this.sc;
    const ys = this.ys;
    const ox = this.fx0;
    const oy = this.fy0;
    const q = this.opts.quality;
    // 城墙
    if (b.gate) this.drawWall(g);
    // 单位（按 y 排序）
    const list: Ent[] = [];
    for (const e of b.alive[0]) list.push(e);
    for (const e of b.alive[1]) list.push(e);
    list.sort((p, r) => p.y - r.y);
    const dyingCap = q === 'low' ? 20 : 120;
    let di = 0;
    const my = this.mySide();
    const U = sc * 0.82; // 精灵逻辑单位 → 屏幕像素（士兵）
    const UH = sc * 1.0; // 武将更大，便于辨认
    const labels: Array<{ x: number; y: number; text: string; sel: boolean; w: number }> = [];
    for (const e of b.dying) {
      if (di++ > dyingCap) break;
      const gp = b.groups[e.gi]!;
      const col = FACTIONS[b.setup.sides[gp.side].faction]!.color;
      const dir = (e.side === 0 ? 1 : -1) as 1 | -1;
      const look = e.isHero ? this.lookOf(gp) : null;
      const sp = sprite(e.unit, col, { kind: 'idle', frame: 0 }, dir, false, look);
      const dm = look ? HERO_DIMS : SOLDIER_DIMS;
      const k = Math.min(1, e.deadT / 0.9);
      const fall = Math.min(1, e.deadT / 0.28);
      g.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.45) / 0.55);
      const x = ox + e.x * sc;
      const y = oy + e.y * ys;
      g.save(); g.translate(x, y); g.rotate((e.side === 0 ? -1 : 1) * fall * 1.45); g.translate(0, fall * 2);
      const uu = look ? UH : U;
      g.drawImage(sp, -dm.W * uu / 2, -dm.FOOT * uu, dm.W * uu, dm.H * uu);
      g.restore();
    }
    g.globalAlpha = 1;
    const anim = performance.now() / 1000;
    for (const e of list) {
      const gp = b.groups[e.gi]!;
      const col = FACTIONS[b.setup.sides[gp.side].faction]!.color;
      const dir = (e.side === 0 ? 1 : -1) as 1 | -1;
      const moving = Math.abs(e.x - e.px) + Math.abs(e.y - e.py) > 0.05;
      let pose: { kind: 'walk' | 'attack' | 'idle'; frame: number };
      if (e.atkAnim > 0) pose = { kind: 'attack', frame: Math.min(2, Math.floor((1 - e.atkAnim / 0.22) * 3)) };
      else if (moving) pose = { kind: 'walk', frame: Math.floor((anim * (e.isHero ? 6 : 8) + e.anim) % 4) };
      else pose = { kind: 'idle', frame: 0 };
      const look = e.isHero ? this.lookOf(gp) : null;
      const sp = sprite(e.unit, col, pose, dir, e.hit > 0 && q !== 'low', look);
      const dm = look ? HERO_DIMS : SOLDIER_DIMS;
      const ix = e.px + (e.x - e.px) * alpha;
      const iy = e.py + (e.y - e.py) * alpha;
      const x = ox + ix * sc;
      const y = oy + iy * ys;
      if (e.stun > 0) g.globalAlpha = 0.75;
      const uu = look ? UH : U;
      g.drawImage(sp, x - dm.W * uu / 2, y - dm.FOOT * uu, dm.W * uu, dm.H * uu);
      if (e.stun > 0) { g.globalAlpha = 1; g.fillStyle = '#ffe28a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('✦', x, y - dm.FOOT * uu * 0.8); }
      if (e.isHero) {
        const topY = y - (look!.mounted ? 84 : 76) * UH;
        const bw = 46;
        g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x - bw / 2 - 1, y + 4, bw + 2, 6);
        g.fillStyle = e.side === my ? '#6ed08a' : '#e46a5e'; g.fillRect(x - bw / 2, y + 5, bw * Math.max(0, e.hp / e.maxHp), 4);
        g.font = 'bold 12px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
        labels.push({ x, y: Math.max(14, topY - 6), text: gp.gen.name, sel: gp.idx === this.selected, w: g.measureText(gp.gen.name).width + 8 });
        if (gp.idx === this.selected) { g.strokeStyle = 'rgba(255,226,138,0.9)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y + 2, 22, 7, 0, 0, 7); g.stroke(); }
      } else if (q === 'high' && e.hp < e.maxHp * 0.55) {
        const hh = 34 * U;
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 7, y - hh - 1, 14, 3);
        g.fillStyle = e.side === my ? '#6ed08a' : '#e46a5e'; g.fillRect(x - 6.5, y - hh - 0.5, 13 * Math.max(0, e.hp / e.maxHp), 2);
      }
      if (e.dotT > 0 && q !== 'low') { g.fillStyle = 'rgba(120,255,80,0.8)'; g.fillRect(x - 1, y - 16 * U, 2, 2); }
    }
    // 武将名牌：按 y 排序后逐个避让，保证互不重叠
    labels.sort((p, r) => p.y - r.y);
    const placed: Array<{ x: number; y: number; w: number }> = [];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of labels) {
      let ly = l.y;
      for (let tries = 0; tries < 12; tries++) {
        const hit = placed.find((p) => Math.abs(p.x - l.x) < (p.w + l.w) / 2 && Math.abs(p.y - ly) < 16);
        if (!hit) break;
        ly = hit.y - 16;
      }
      ly = Math.max(12, ly);
      placed.push({ x: l.x, y: ly, w: l.w });
      g.fillStyle = 'rgba(12,14,20,0.72)'; g.beginPath(); g.roundRect(l.x - l.w / 2, ly - 8, l.w, 16, 4); g.fill();
      g.strokeStyle = l.sel ? '#ffe28a' : 'rgba(217,180,91,0.55)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = l.sel ? '#ffe28a' : '#f4efe0'; g.font = 'bold 12px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
      g.fillText(l.text, l.x, ly + 0.5);
    }
    g.textBaseline = 'alphabetic';
    // 台词气泡（跟随武将名牌，互相避让）
    const bd = 1 / 60;
    for (const bb of this.bubbles) bb.t += this.paused ? 0 : bd * Math.max(1, this.speed);
    this.bubbles = this.bubbles.filter((bb) => bb.t < bb.dur);
    const bplaced: Array<{ x: number; y: number; w: number }> = [];
    for (const bb of this.bubbles) {
      const grp = b.groups[bb.gi]!;
      const lab = placed.find((_, i) => labels[i] && labels[i]!.text === grp.gen.name);
      const hero = grp.hero;
      if (!lab || !hero) continue;
      g.font = '14px "KaiTi","STKaiti","Noto Serif CJK SC","Microsoft YaHei",serif';
      const txt = '「' + bb.text + '」';
      const w = g.measureText(txt).width + 18;
      let by = lab.y - 30;
      for (let k = 0; k < 8; k++) { const hit = bplaced.find((p) => Math.abs(p.x - lab.x) < (p.w + w) / 2 && Math.abs(p.y - by) < 26); if (!hit) break; by = hit.y - 28; }
      bplaced.push({ x: lab.x, y: by, w });
      const a = Math.min(1, (bb.dur - bb.t) * 2, bb.t * 6);
      g.globalAlpha = a;
      g.fillStyle = 'rgba(244,236,214,0.96)'; g.strokeStyle = 'rgba(40,30,10,0.9)'; g.lineWidth = 1.2;
      g.beginPath(); g.roundRect(lab.x - w / 2, by - 13, w, 26, 6); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(lab.x - 5, by + 12.5); g.lineTo(lab.x, by + 19); g.lineTo(lab.x + 5, by + 12.5); g.fill();
      g.fillStyle = '#2a2014'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, lab.x, by + 0.5);
      g.globalAlpha = 1; g.textBaseline = 'alphabetic';
    }
    // 特效
    const maxFx = q === 'low' ? 40 : q === 'medium' ? 120 : 260;
    let fi = 0;
    for (const f of b.fx) { if (fi++ > maxFx) break; this.drawFx(g, f, q); }
    // 暂停提示
    if (this.paused && !b.result) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, this.W, this.H);
      g.fillStyle = '#ffe28a'; g.font = 'bold 36px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.textAlign = 'center'; g.fillText('已暂停（空格继续）', this.W / 2, this.H * 0.18);
    }
  }

  drawWall(g: CanvasRenderingContext2D): void {
    const b = this.battle;
    const gate = b.gate!;
    const sc = this.sc;
    const x = this.fx0 + gate.x * sc;
    const top = this.fy0 - 34;
    const bot = this.fy0 + FIELD_H * this.ys + 8;
    const frac = gate.hp / gate.maxHp;
    const w = 26;
    const defRight = b.setup.siege!.defenderSide === 1;
    // 墙体
    g.fillStyle = '#6f695c';
    g.fillRect(x - w / 2, top, w, bot - top);
    g.fillStyle = '#8a8372';
    g.fillRect(x - w / 2, top, 8, bot - top);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = top; y < bot; y += 18) g.fillRect(x - w / 2, y, w, 1);
    for (let y = top; y < bot; y += 36) g.fillRect(x - 2, y, 1, 18);
    // 垛口
    g.fillStyle = '#857d6c';
    for (let y = top; y < bot; y += 22) g.fillRect(defRight ? x + w / 2 - 6 : x - w / 2 - 2, y, 8, 12);
    // 城楼
    const gy = this.fy0 + gate.y * this.ys;
    const gh = gate.half * this.ys * 2;
    if (!gate.broken) {
      g.fillStyle = gate.flash > 0 ? '#fff0d0' : '#5a3b20';
      g.fillRect(x - w / 2 - 4, gy - gh / 2, w + 8, gh);
      g.strokeStyle = '#1b1208'; g.lineWidth = 2; g.strokeRect(x - w / 2 - 4, gy - gh / 2, w + 8, gh);
      g.fillStyle = '#8a8f98'; for (let i = 0; i < 4; i++) g.fillRect(x - w / 2 - 4, gy - gh / 2 + 8 + i * (gh / 4.4), w + 8, 4);
      // 裂纹
      g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1.5;
      const cracks = Math.floor((1 - frac) * 7);
      for (let i = 0; i < cracks; i++) { g.beginPath(); g.moveTo(x - 10 + i * 3, gy - gh / 2 + (i * 17) % gh); g.lineTo(x + 8 - i * 2, gy - gh / 2 + ((i * 17) % gh) + 18); g.stroke(); }
    } else {
      g.fillStyle = '#2a241c'; g.fillRect(x - w / 2 - 4, gy - gh / 2, w + 8, gh);
      g.fillStyle = '#7a7060'; for (let i = 0; i < 6; i++) g.fillRect(x - 12 + i * 4, gy + gh / 2 - 6 - (i % 3) * 3, 6, 6);
    }
    // 门血条
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x - 32, top - 14, 64, 8);
    g.fillStyle = frac > 0.4 ? '#d9b45b' : '#d1524a'; g.fillRect(x - 31, top - 13, 62 * frac, 6);
    g.fillStyle = '#fff'; g.font = '12px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.textAlign = 'center';
    g.fillText(gate.broken ? '城门已破' : `城门 ${Math.round(frac * 100)}%`, x, top - 20);
  }

  drawFx(g: CanvasRenderingContext2D, f: Fx, q: string): void {
    const sc = this.sc;
    const X = (v: number) => this.fx0 + v * sc;
    const Y = (v: number) => this.fy0 + v * this.ys;
    const k = f.t / f.dur;
    const a = Math.max(0, 1 - k);
    const x = X(f.x); const y = Y(f.y);
    const x2 = X(f.x2); const y2 = Y(f.y2);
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
      case 'arrow': g.strokeStyle = f.color; g.lineWidth = 1.5; g.beginPath(); { const t = Math.min(1, k * 1.3); const px = x + (x2 - x) * t; const py = y + (y2 - y) * t - Math.sin(t * Math.PI) * 14; g.moveTo(px, py); g.lineTo(px - (x2 - x) * 0.05, py - (y2 - y) * 0.05 + 2); } g.stroke(); break;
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
