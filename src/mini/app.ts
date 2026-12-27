/** 小游戏主控：与网页版 App 同一套流程（日历推进、遭遇战、剧情、抉择、结局），界面换成 Canvas 触控层。 */
import { GameState, Difficulty, SandboxOpts } from '../core/types';
import { createGame, ownerCities } from '../core/world';
import { advanceDay } from '../core/game';
import { applyBattleResult, armyOf, autoResolve, buildSetup, PendingBattle, personalityOf } from '../core/campaign';
import { Battle, BattleSetup } from '../core/battle';
import { autoBattle } from '../core/battleAI';
import { resolveChoice } from '../core/events';
import { autoSave, writeSlot, slotMeta, SANDBOX_SLOT_IDS } from '../core/save';
import { sandboxCopy, sandboxOf } from '../core/sandbox';
import { monthlyStory } from '../core/quests';
import { absMonth } from '../core/world';
import { audio } from '../ui/audio';
import { Settings, loadSettings, saveSettings, setSettingsStore } from '../ui/settings';
import { MapView } from '../ui/mapview';
import { BattleStage } from '../ui/battlestage';
import { setPlatform } from '../ui/platform';
import { FACTIONS } from '../data/factions';
import { UNITS } from '../data/units';
import { loreOf } from '../data/lore';
import { Env, makeEnv } from './env';
import { Ui } from './ui';
import { PortraitStore } from './portraits';
import { MiniBattle } from './battle';
import { dialogLayer } from './widgets';
import { C } from './theme';
import { gameLayer } from './screens/game';
import { titleLayer } from './screens/title';
import { newGameLayer } from './screens/newgame';
import { showScene } from './screens/story';
import { openHelp, startTutorial } from './screens/help';
import { importSave, openSaves } from './screens/saves';
import { attackFlow, openMenu } from './screens/menu';
import { openSettings } from './screens/settings';
import { openExpedition } from './screens/expedition';
import { openCityPanel } from './screens/city';
import { openGeneralList, openGeneralPanel } from './screens/general';
import { openCityInfo, openFactionList, openLog } from './screens/lists';
import { openQuestPanel } from './screens/quests';
import { openDirect, openSandboxPanel } from './screens/sandbox';
import { idleGenerals } from '../core/economy';
import { rrect } from '../ui/gfx';

const DAY_MS = 450;

export class MiniApp {
  env!: Env;
  ui!: Ui;
  settings!: Settings;
  portraits!: PortraitStore;
  mapView: MapView | null = null;
  state!: GameState;
  speed = 0;
  accum = 0;
  last = 0;
  hidden = false;
  battle: MiniBattle | null = null;
  battleQueue: PendingBattle[] = [];
  handling = false;
  sceneBusy = false;
  ended = false;
  choicePrevSpeed = 0;
  logSeen = 0;
  lastAutoSaveMonth = -1;
  remindedMonth = -1;
  idleBanner = false;
  mapFrameDay = -1;
  /** 测试与性能记录用：最近一次战斗的统计 */
  battleStats: { fps: number; units: number; costMs: number; dpr: number } | null = null;

  /** 创建并启动。touch 回调要在 Env 之前绑定，所以 Ui 在 Env 之后补接。 */
  static boot(): MiniApp {
    const app = new MiniApp();
    app.env = makeEnv({
      start: (a, b) => app.ui?.touchStart(a, b), move: (a, b) => app.ui?.touchMove(a, b), end: (a, b) => app.ui?.touchEnd(a, b),
    });
    app.init();
    return app;
  }

  private init(): void {
    const env = this.env;
    setPlatform({ createCanvas: (w, h) => env.createCanvas(w, h), canFilter: false, now: () => Date.now() });
    setSettingsStore(env.kv);
    this.settings = loadSettings();
    audio.factory = env.audioFactory;
    audio.setVolumes(this.settings.musicVol, this.settings.sfxVol);
    const ctx = env.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.ui = new Ui(ctx, env.safe, env.capsule);
    this.ui.fontScale = 1;
    this.ui.sound = (n) => audio.sfx(n);
    this.ui.haptic = () => env.vibrate();
    this.portraits = new PortraitStore(env);
    this.portraits.onChange = () => this.ui.invalidate();
    this.applySize();
    env.onResize(() => { env.refresh(); this.applySize(); });
    env.onShow(() => { this.hidden = false; audio.resume(); this.last = performance.now(); this.ui.invalidate(); });
    env.onHide(() => { this.hidden = true; audio.suspend(); this.setSpeed(0); this.autoSaveNow(); });
    env.setKeepScreenOn();
    // 首次触摸再唤醒音频（部分系统要求手势）
    const unlock = () => { audio.ensure(); };
    const origStart = this.ui.touchStart.bind(this.ui);
    this.ui.touchStart = (a, b) => { unlock(); origStart(a, b); };
    this.showTitle();
    // 立绘分包在标题页就开始后台加载（首屏不依赖它），到选势力页时多半已就绪；没就绪的画占位，加载完会自动重绘
    setTimeout(() => void this.portraits.loadPack(), 300);
    this.last = performance.now();
    const loop = (t: number) => { this.loop(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  /** 像素比：画质低档 1，中档 1.5，高档 2；不超过设备像素比 */
  uiDpr(): number {
    const want = this.settings.quality === 'low' ? 1 : this.settings.quality === 'medium' ? 1.5 : 2;
    return Math.max(1, Math.min(want, this.env.pixelRatio));
  }
  applySize(): void {
    const env = this.env; const dpr = this.uiDpr();
    env.canvas.width = Math.round(env.W * dpr); env.canvas.height = Math.round(env.H * dpr);
    this.ui.setSize(env.W, env.H, dpr, env.safe, env.capsule);
    this.mapView?.setViewport(env.W, env.H, dpr);
  }

  // ---------- 通用 ----------
  toast(msg: string, err = false): void { this.ui.toast(msg, err); }
  sfx(n: string): void { audio.sfx(n); }
  refresh(): void { this.ui.invalidate(); }
  saveSettings(): void { saveSettings(this.settings); audio.setVolumes(this.settings.musicVol, this.settings.sfxVol); this.applySize(); this.battle?.relayout(); if (this.mapView) this.mapView.quality = this.settings.quality; }
  setSpeed(v: number): void { if (this.state) { this.speed = v; this.ui.invalidate(); } }
  speedValue(): number { return this.speed; }

  private setBase(l: Parameters<Ui['push']>[0]): void {
    this.ui.layers.length = 0;
    this.ui.push(l);
  }
  showTitle(): void {
    this.speed = 0;
    this.battle = null;
    this.setBase(titleLayer(this));
    audio.music('title');
  }
  showNewGame(): void { this.setBase(newGameLayer(this)); }

  openHelp(): void { openHelp(this); }
  openMenu(): void { openMenu(this); }
  openSettings(): void { openSettings(this); }
  openExpedition(from: number, target?: number): void { openExpedition(this, from, target); }
  attackFlow(target: number): void { attackFlow(this, target); }
  openImport(): void { void importSave(this); }
  openCity(id: number, tab?: string): void { openCityPanel(this, id, tab); }
  openCurrentCity(): void {
    const s = this.state; const mv = this.mapView!;
    let id = mv.selectedCity;
    if (id < 0 || s.cities[id]!.owner !== s.player) id = this.homeCity();
    if (id >= 0) this.openCity(id);
  }
  openCityInfo(id: number): void { openCityInfo(this, id); }
  openGeneral(id: number): void { openGeneralPanel(this, id); }
  openGeneralList(): void { openGeneralList(this); }
  openQuests(): void { openQuestPanel(this); }
  openFactions(): void { openFactionList(this); }
  openLog(): void { openLog(this); }
  openSandbox(): void { openSandboxPanel(this); }
  openDirect(): void { openDirect(this); }
  /** 跳到下一座有空闲武将的亲自管理城池，并打开其内政页 */
  jumpIdle(): void {
    const s = this.state; const mv = this.mapView!;
    const ids = [...new Set(idleGenerals(s).map((g) => g.loc))].sort((a, b) => a - b);
    if (!ids.length) { this.toast('亲自管理的城池里没有空闲武将。'); return; }
    const next = ids.find((id) => id > mv.selectedCity) ?? ids[0]!;
    mv.selectedCity = next; mv.selectedArmy = -1; mv.centerOn(next);
    this.openCity(next, '内政');
  }
  openSaves(mode: 'save' | 'load'): void { openSaves(this, mode); }

  /** 把当前局面复制为体验存档并切换过去；原局面与原存档不改动 */
  enableSandbox(): void {
    if (!this.state || sandboxOf(this.state)) return;
    const c = sandboxCopy(this.state);
    const slots = SANDBOX_SLOT_IDS.filter((x) => x !== 'xauto');
    const free = slots.find((id) => !slotMeta(this.env.kv, id)) ?? [...slots].sort((a, b) => (slotMeta(this.env.kv, a)?.meta?.savedAt ?? 0) - (slotMeta(this.env.kv, b)?.meta?.savedAt ?? 0))[0]!;
    const r = writeSlot(this.env.kv, free, c, '体验存档（复制自正式局）');
    this.loadState(c);
    this.toast(r.ok ? `已另存为体验存档位 ${free.slice(1)}，原存档未改动。` : `体验局已开启，但存档失败：${r.error}`, !r.ok);
  }

  startNewGame(scenarioId: number, faction: number, diff: Difficulty, sandbox?: SandboxOpts): void {
    const fixed = (globalThis as any).__rongceSeed as number | undefined;
    const seed = fixed ?? ((Date.now() & 0x3fffffff) ^ (scenarioId * 7919));
    const s = createGame(scenarioId, faction, diff, seed);
    if (sandbox) s.sandbox = { ...sandbox, on: true, temp: false };
    monthlyStory(s);
    this.loadState(s);
    if (!this.settings.tutorialDone) startTutorial(this);
  }

  loadState(s: GameState): void {
    this.state = s;
    for (const a of s.armies) a.engaged = false;
    this.ended = !!s.ending;
    this.logSeen = s.log.length;
    this.sceneBusy = false;
    this.battleQueue = [];
    this.handling = false;
    this.battle = null;
    this.idleBanner = false;
    this.mapFrameDay = -1;
    if (!this.mapView) {
      const mv = new MapView(this.env.canvas, false);
      mv.touchRadius = 30; mv.labelScale = 1.25; mv.edgePad = 320;
      this.mapView = mv;
    }
    this.mapView.quality = this.settings.quality;
    this.mapView.getState = () => this.state;
    this.mapView.setViewport(this.env.W, this.env.H, this.ui.dpr);
    this.mapView.selectedArmy = -1;
    this.mapView.hoverCity = -1;
    this.setBase(gameLayer(this));
    this.setSpeed(0);
    audio.music('map');
    const cap = this.homeCity();
    if (cap >= 0) { this.mapView.selectedCity = cap; this.mapView.cam.zoom = Math.max(this.mapView.cam.zoom, 0.7); this.mapView.centerOn(cap); }
    if (!s.pendingScenes.length && !s.story.started) monthlyStory(s);
    void this.portraits.loadPack();
    if (s.ending) this.showEnding();
    else this.drainChoices();
  }

  homeCity(): number {
    const s = this.state;
    const r = s.generals[s.factions[s.player]!.ruler]!;
    if (r.status === 'active' && r.loc >= 0 && s.cities[r.loc]!.owner === s.player) return r.loc;
    return ownerCities(s, s.player)[0]?.id ?? -1;
  }

  // ---------- 主循环 ----------
  /** 有模态层、战斗、剧情时时间停止 */
  blocked(): boolean { return this.ui.layers.length > 1 || this.handling || this.sceneBusy || !!this.battle; }

  loop(now: number): void {
    const dt = Math.min(200, now - this.last);
    this.last = now;
    if (this.hidden) return;
    if (this.state && this.mapView && this.ui.layers[0]?.id === 'game') {
      if (this.speed > 0 && !this.blocked() && !this.state.ending) {
        this.accum += dt * this.speed;
        let n = 0;
        while (this.accum >= DAY_MS && n++ < 40 && !this.blocked() && !this.state.ending) { this.accum -= DAY_MS; this.stepDay(); }
        if (this.blocked()) this.accum = 0;
        this.ui.anim = true;
      }
      if (this.state.pendingScenes.length && !this.sceneBusy && !this.handling && this.ui.layers.length === 1) void this.drainScenes();
      if (this.state.absDay !== this.mapFrameDay) { this.mapFrameDay = this.state.absDay; this.announceLog(); this.ui.invalidate(); }
    }
    this.ui.frame(now);
  }

  stepDay(): void {
    const s = this.state;
    const r = advanceDay(s);
    this.remindIdle(r.newMonth);
    if (r.newMonth) {
      if (this.settings.autoSave && (s.month - 1) % 3 === 0 && absMonth(s) !== this.lastAutoSaveMonth) { this.lastAutoSaveMonth = absMonth(s); autoSave(this.env.kv, s); }
      this.drainChoices();
    }
    for (const pb of r.pending) {
      if (this.involvesPlayer(pb)) this.battleQueue.push(pb);
      else autoResolve(s, pb);
    }
    if (this.battleQueue.length) void this.processBattles();
    if (s.ending && !this.ended) { this.ended = true; this.showEnding(); } else if (!s.ending) this.drainChoices();
    this.ui.invalidate();
  }

  autoSaveNow(): void { if (this.state && this.ui.layers[0]?.id === 'game' && !this.state.ending) { try { autoSave(this.env.kv, this.state); } catch { /* 忽略 */ } } }

  private remindIdle(newMonth: boolean): void {
    const s = this.state;
    if (newMonth) this.idleBanner = false;
    if (!this.settings.idleRemind || s.ending || s.day !== 30 || this.remindedMonth === absMonth(s)) return;
    // 空闲武将数由 game 层计算；这里只负责触发横幅与自动暂停
    this.remindedMonth = absMonth(s);
    this.idleBanner = true;
    if (this.settings.idleAutoPause) this.setSpeed(0);
  }

  involvesPlayer(pb: PendingBattle): boolean {
    const s = this.state;
    const a = armyOf(s, pb.armyA);
    if (a && a.faction === s.player) return true;
    if (pb.armyB !== undefined) { const b = armyOf(s, pb.armyB); if (b && b.faction === s.player) return true; }
    if (pb.cityId !== undefined && s.cities[pb.cityId]!.owner === s.player) return true;
    return false;
  }

  announceLog(): void {
    const s = this.state;
    for (let i = this.logSeen; i < s.log.length; i++) {
      const t = s.log[i]!.text;
      if (/^【(任务|军情|抉择|结局)/.test(t) || t.includes('志向达成')) this.toast(t);
    }
    this.logSeen = s.log.length;
  }

  // ---------- 剧情与抉择 ----------
  async drainScenes(): Promise<void> {
    if (this.sceneBusy) return;
    this.sceneBusy = true;
    const prev = this.speed;
    try {
      while (this.state.pendingScenes.length && !this.battle) {
        const ps = this.state.pendingScenes.shift()!;
        this.setSpeed(0);
        await showScene(this, ps.id, ps.ctx);
      }
    } finally {
      this.sceneBusy = false;
      if (prev > 0 && !this.state.ending) this.setSpeed(prev);
      this.ui.invalidate();
    }
  }

  drainChoices(): void {
    const s = this.state;
    if (!s.pendingChoices.length || this.ui.has('choice')) return;
    const c = s.pendingChoices.shift()!;
    if (this.speed > 0) this.choicePrevSpeed = this.speed;
    this.setSpeed(0);
    this.ui.push(dialogLayer('choice', {
      title: c.title, width: 560, closable: false,
      body: (f) => f.text(c.text, { size: 16, lh: 25 }),
      buttons: c.options.map((o) => ({
        label: o.label, o: { primary: true },
        tap: () => {
          const msg = resolveChoice(s, c.eventId, o.id, c.ctx);
          this.ui.pop('choice'); this.toast(msg); this.refresh(); this.drainChoices();
          if (!s.pendingChoices.length && this.choicePrevSpeed > 0 && !this.battle) { this.setSpeed(this.choicePrevSpeed); this.choicePrevSpeed = 0; }
        },
      })),
    }));
  }

  // ---------- 战斗 ----------
  async processBattles(): Promise<void> {
    if (this.handling) return;
    this.handling = true;
    this.accum = 0;
    const prevSpeed = this.speed;
    try {
      while (this.battleQueue.length) {
        const pb = this.battleQueue.shift()!;
        await this.playBattle(pb);
        if (this.state.ending) break;
      }
    } finally {
      this.handling = false;
      if (!this.state.ending) audio.music('map');
      this.setSpeed(prevSpeed);
      if (this.state.ending && !this.ended) { this.ended = true; this.showEnding(); }
      this.drainChoices();
      this.ui.invalidate();
    }
  }

  private playBattle(pb: PendingBattle): Promise<void> {
    return new Promise((resolve) => {
      const s = this.state;
      const setup = buildSetup(s, pb);
      const my = setup.sides[0].player ? 0 : 1;
      this.setSpeed(0);
      audio.sfx('horn');
      const lead = setup.sides[my].generals.find((g) => g.id >= 0);
      const ui = this.ui;
      const side = (si: 0 | 1) => (f: import('./ui').Flow) => {
        const fac = FACTIONS[setup.sides[si].faction]!;
        f.text(`${fac.name}${si === my ? '（我方）' : ''}`, { size: 16, bold: true, color: fac.color, gapAfter: 6 });
        for (const g of setup.sides[si].generals) {
          f.row(46, (r) => {
            this.portraits.draw(ui.g, g.id, r.x + 4, r.y + 3, 40, { color: fac.color });
            ui.text(`${g.name} Lv${g.lv}`, r.x + 52, r.y + 14, { size: 15, bold: true });
            ui.text(`${UNITS[g.unit]!.name}  兵 ${g.troops}`, r.x + 52, r.y + 33, { size: 13, color: C.dim });
          }, undefined, { fill: C.card });
        }
      };
      ui.push(dialogLayer('battle-prompt', {
        title: setup.title, width: 700, closable: false,
        body: (f) => {
          if (lead) f.text(`「${loreOf(lead.id).lines.sortie}」——${lead.name}`, { size: 16, color: C.gold, serif: true, gapAfter: 6 });
          f.dim(setup.kind === 'siege' ? `守方据城墙与箭塔，攻方需先攻破城门。${setup.siege!.defenderSide === my ? '你是守军。' : '你是攻军。'}` : '野外遭遇，双方列阵对冲。');
          f.cols([1, 1], [side(0), side(1)]);
        },
        buttons: [
          { label: '亲自指挥', o: { primary: true }, tap: () => { ui.pop('battle-prompt'); this.runBattleView(pb, setup, false, resolve); } },
          { label: '自动战斗', tap: () => { ui.pop('battle-prompt'); this.runBattleView(pb, setup, true, resolve); } },
          { label: '快速结算', tap: () => { ui.pop('battle-prompt'); const lines = this.autoResolveWithSetup(pb, setup); this.showResult(lines, resolve); } },
        ],
      }));
    });
  }

  private autoResolveWithSetup(pb: PendingBattle, setup: BattleSetup): string[] {
    const b = new Battle(setup);
    const res = autoBattle(b, personalityOf(setup.sides[0].faction), personalityOf(setup.sides[1].faction), 0.1);
    return applyBattleResult(this.state, pb, setup, res);
  }

  /** 开一场战斗视图；onDone 在“继续”之后回调 */
  openBattle(setup: BattleSetup, auto: boolean, onDone: (res: import('../core/battle').BattleResult) => void, allowAuto = true): MiniBattle {
    const battle = new Battle(setup);
    if (this.mapView) this.mapView.hoverCity = -1;
    const view = new MiniBattle(this, battle, {
      quality: this.settings.quality, showFps: this.settings.showFps, speed: auto ? 4 : 1, allowAuto,
      onDone: (res) => {
        this.battleStats = view.stats();
        this.ui.pop('battle');
        this.battle = null;
        onDone(res);
      },
    });
    this.battle = view;
    this.ui.push(view);
    if (auto) view.toggleAuto();
    return view;
  }

  private runBattleView(pb: PendingBattle, setup: BattleSetup, auto: boolean, resolve: () => void): void {
    const s = this.state;
    this.openBattle(setup, auto, (res) => {
      const lines = applyBattleResult(s, pb, setup, res);
      this.showResult(lines, resolve, res.winner === (setup.sides[0].player ? 0 : 1));
    });
  }

  /** 直接体验：不依赖存档的战斗，结束只弹战果 */
  runDirectBattle(setup: BattleSetup): void {
    if (this.state) this.setSpeed(0);
    this.openBattle(setup, false, (res) => {
      const win = res.winner === 0;
      audio.sfx(win ? 'win' : 'lose'); audio.music(this.state ? 'map' : 'title');
      this.ui.push(dialogLayer('direct-result', {
        title: '直接体验 · 战果', width: 440, closable: false,
        body: (f) => { f.text(win ? '我方获胜。' : '我方败北。', { size: 17 }); f.text(`我方损兵 ${Math.round(res.lost[0])}，敌方损兵 ${Math.round(res.lost[1])}。`); f.dim('体验战斗不改变任何存档。'); },
        buttons: [{ label: '确定', o: { primary: true }, tap: () => this.ui.pop('direct-result') }],
      }));
    });
  }

  private showResult(lines: string[], resolve: () => void, won?: boolean): void {
    audio.music('map');
    audio.sfx(won === false ? 'lose' : 'win');
    this.ui.push(dialogLayer('battle-result', {
      title: '战果', width: 560, closable: false,
      body: (f) => { for (const l of lines) f.text(l, { size: 15, lh: 23 }); },
      buttons: [{ label: '确定', o: { primary: true }, tap: () => { this.ui.pop('battle-result'); resolve(); } }],
    }));
    this.ui.invalidate();
  }

  // ---------- 结局 ----------
  showEnding(): void {
    const e = this.state.ending!;
    this.setSpeed(0);
    const win = e.kind === 'victory';
    audio.music(win ? 'victory' : 'defeat');
    const s = this.state;
    const ui = this.ui;
    ui.push({
      id: 'ending', modal: true, opaque: true,
      draw: (u) => {
        const g = u.g;
        g.fillStyle = 'rgba(5,7,10,0.94)'; g.fillRect(0, 0, u.W, u.H);
        const a = u.area; const cx = a.x + a.w / 2;
        u.text(win ? '天下一统' : e.kind === 'defeat' ? '败亡' : e.kind === 'timeup' ? '天下未定' : '大局已定', cx, a.y + 56, { size: 40, bold: true, color: C.gold, align: 'center' });
        const lines = u.wrap(e.text, Math.min(620, a.w - 40), 18, false, true);
        lines.slice(0, 6).forEach((l, i) => u.text(l, cx, a.y + 110 + i * 28, { size: 18, align: 'center', serif: true }));
        u.text(`历时 ${s.year - s.startYear} 年 · 共经历 ${s.stats.battles} 场战斗 · 攻占 ${s.stats.captures} 次城池`, cx, a.y + 110 + Math.min(lines.length, 6) * 28 + 24, { size: 14, color: C.dim, align: 'center' });
        if (sandboxOf(s)) u.text('体验模式：这一局的结局不计入正式记录。', cx, a.y + a.h - 100, { size: 14, color: C.gold, align: 'center' });
        const bw = 180; const by = a.y + a.h - 62;
        if (win || e.kind === 'timeup') u.button({ x: cx - bw - 8, y: by, w: bw, h: 48 }, '继续游戏', () => { u.pop('ending'); s.ending = null; s.yearLimit += 100; this.ended = false; });
        u.button({ x: win || e.kind === 'timeup' ? cx + 8 : cx - bw / 2, y: by, w: bw, h: 48 }, '返回标题', () => { u.pop('ending'); this.showTitle(); }, { primary: true });
      },
    });
    void rrect;
  }

  // 测试夹具入口
  fixtures(): Record<string, unknown> { return { BattleStage }; }
}
