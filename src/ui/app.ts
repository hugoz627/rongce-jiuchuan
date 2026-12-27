import { AppApi } from './appapi';
import { GameState } from '../core/types';
import { createGame, ownerCities, generalsInCity, DIFFICULTY_INFO } from '../core/world';
import { advanceDay } from '../core/game';
import { applyBattleResult, armyOf, armyTroops, autoResolve, buildSetup, PendingBattle, retreatArmy } from '../core/campaign';
import { Battle } from '../core/battle';
import { resolveChoice } from '../core/events';
import { SANDBOX_SLOT_IDS, autoSave, slotMeta, writeSlot } from '../core/save';
import { BattleSetup } from '../core/battle';
import { SandboxOpts } from '../core/types';
import { sandboxCopy, sandboxOf } from '../core/sandbox';
import { resTxt, troopTxt } from './sbx';
import { idleGenerals } from '../core/economy';
import { trendBlock } from './trend';
import { openDirect, openSandboxPanel } from './direct';
import { bar, clear, fmt, h, modal, toast as toastFn } from './dom';
import { MapView } from './mapview';
import { BattleView } from './battleview';
import { audio } from './audio';
import { loadSettings, saveSettings, Settings } from './settings';
import { buildNewGame, buildTitle, openSaveDialog, openSettings } from './screens';
import { helpBody, TUTORIAL } from './help';
import { openCityPanel, openExpedition, openFactionList, openGeneralList, openGeneralPanel } from './panels';
import { FACTIONS } from '../data/factions';
import { CITIES } from '../data/map';
import { SCENARIOS } from '../data/scenarios';
import { openQuestPanel, showScene } from './story';
import { monthlyStory } from '../core/quests';
import { loreOf } from '../data/lore';
import { UNITS } from '../data/units';
import { portrait } from './portrait';
import { Difficulty } from '../core/types';
import { isHostile } from '../core/world';
import { absMonth } from '../core/world';

const DAY_MS = 450;
const CITY_MODE_SHORT: Record<string, string> = { self: '', balanced: '【委任·均衡】', econ: '【委任·农商】', military: '【委任·军备】', wall: '【委任·城防】' };

export class App implements AppApi {
  root: HTMLElement;
  state!: GameState;
  settings: Settings;
  mapView!: MapView;
  screenEl: HTMLElement | null = null;
  gameEl: HTMLElement | null = null;
  speed = 0;
  accum = 0;
  last = 0;
  raf = 0;
  battleView: BattleView | null = null;
  battleQueue: PendingBattle[] = [];
  handling = false;
  topbar!: HTMLElement;
  side!: HTMLElement;
  logbox!: HTMLElement;
  dateEl!: HTMLElement;
  resEl!: HTMLElement;
  speedBtns: HTMLButtonElement[] = [];
  lastAutoSaveMonth = -1;
  sideKey = '';
  mapFrameTime = 0;
  ended = false;
  choicePrevSpeed = 0;
  logSeen = 0;
  sceneBusy = false;
  remindedMonth = -1;

  constructor(root: HTMLElement) {
    this.root = root;
    this.settings = loadSettings();
    audio.setVolumes(this.settings.musicVol, this.settings.sfxVol);
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('resize', () => { if (this.mapView) this.mapView.resize(); });
    this.showTitle();
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  sfx(name: string): void { audio.sfx(name); }
  toast(msg: string, err = false): void { toastFn(this.root, msg, err); }
  speedValue(): number { return this.speed; }

  // ---------- 屏幕切换 ----------
  private setScreen(el: HTMLElement): void {
    this.screenEl?.remove();
    this.gameEl = null;
    this.screenEl = el;
    this.root.appendChild(el);
  }
  showTitle(): void {
    this.speed = 0;
    this.closeAllModals();
    this.setScreen(buildTitle(this));
    audio.music('title');
  }
  showNewGame(): void {
    this.setScreen(buildNewGame(this));
  }
  openHelp(): void {
    const m = modal(this.root, '游戏帮助', helpBody(), { width: 860, id: 'help', buttons: h('div', { class: 'row' }, this.state ? h('button', { onclick: () => { m.close(); this.startTutorial(); } }, '重看新手引导') : null, h('button', { class: 'primary', onclick: () => m.close() }, '关闭')) });
  }
  openSettings(): void { openSettings(this); }
  openDirect(): void { openDirect(this); }
  openSandbox(): void { openSandboxPanel(this); }

  /** 把当前局面复制为新的体验存档并切换过去；原局面与原存档都不改动 */
  enableSandbox(): void {
    if (!this.state || sandboxOf(this.state)) return;
    const c = sandboxCopy(this.state);
    const slots = SANDBOX_SLOT_IDS.filter((x) => x !== 'xauto');
    const free = slots.find((id) => !slotMeta(localStorage, id)) ?? [...slots].sort((a, b) => (slotMeta(localStorage, a)?.meta?.savedAt ?? 0) - (slotMeta(localStorage, b)?.meta?.savedAt ?? 0))[0]!;
    const r = writeSlot(localStorage, free, c, '体验存档（复制自正式局）');
    this.loadState(c);
    this.toast(r.ok ? `已另存为体验存档位 ${free.slice(1)}，原存档未改动。` : `体验局已开启，但存档失败：${r.error}`, !r.ok);
  }

  /** 直接开战：不依赖任何存档；战斗结果只弹出一次战报 */
  runDirectBattle(setup: BattleSetup): void {
    if (this.state) this.setSpeed(0);
    const battle = new Battle(setup);
    const view = new BattleView(this.root, battle, {
      quality: this.settings.quality, showFps: this.settings.showFps, speed: 1, allowAuto: true,
      onDone: (res) => {
        view.destroy();
        this.battleView = null;
        const win = res.winner === 0;
        audio.sfx(win ? 'win' : 'lose');
        const m = modal(this.root, '直接体验 · 战果', h('div', { class: 'col', style: { lineHeight: '1.7' } },
          h('div', {}, win ? '我方获胜。' : '我方败北。'), h('div', {}, `我方损兵 ${Math.round(res.lost[0])}，敌方损兵 ${Math.round(res.lost[1])}。`),
          h('div', { class: 'dim' }, '体验战斗不改变任何存档。')), { width: 460, id: 'direct-result', closable: false, buttons: h('button', { class: 'primary', id: 'btn-direct-done', onclick: () => m.close() }, '确定') });
      },
    });
    this.battleView = view;
  }
  closeAllModals(): void { this.root.querySelectorAll('.modal-bg, .coach').forEach((e) => e.remove()); }

  startNewGame(scenarioId: number, faction: number, diff: Difficulty, sandbox?: SandboxOpts): void {
    const fixed = (window as any).__rongceSeed as number | undefined; // 测试可固定种子
    const seed = fixed ?? ((Date.now() & 0x3fffffff) ^ (scenarioId * 7919));
    const s = createGame(scenarioId, faction, diff, seed);
    if (sandbox) s.sandbox = { ...sandbox, on: true, temp: false };
    monthlyStory(s); // 本势力的序章随开局出现
    this.loadState(s);
    if (!this.settings.tutorialDone) this.startTutorial();
  }

  loadState(s: GameState): void {
    this.state = s;
    for (const a of s.armies) a.engaged = false; // 读档后重新判定遭遇，避免遗留的战斗锁定
    this.ended = !!s.ending;
    this.logSeen = s.log.length;
    this.sceneBusy = false;
    this.battleQueue = [];
    this.handling = false;
    this.battleView?.destroy();
    this.battleView = null;
    this.closeAllModals();
    this.buildGame();
    this.setSpeed(0);
    audio.music('map');
    const cap = this.homeCity();
    if (cap >= 0) { this.mapView.selectedCity = cap; this.mapView.centerOn(cap); }
    this.mapView.selectedArmy = -1;
    this.sideKey = '';
    this.refresh();
    if (!s.pendingScenes.length && !s.story.started) monthlyStory(s); // 旧档升级后补发序章
    if (s.ending) this.showEnding();
    else this.drainChoices();
  }

  // ---------- 游戏界面 ----------
  buildGame(): void {
    const el = h('div', { class: 'screen', id: 'game' });
    const canvas = h('canvas', { id: 'mapcanvas' });
    const wrap = h('div', { id: 'mapwrap' }, canvas);
    const tip = h('div', { style: { position: 'absolute', display: 'none', background: 'rgba(14,17,24,0.95)', border: '1px solid #6b5a3a', borderRadius: '4px', padding: '6px 10px', pointerEvents: 'none', fontSize: '13px', lineHeight: '1.5', zIndex: '4' } });
    wrap.appendChild(tip);
    this.logbox = h('div', { id: 'logbox' });
    wrap.appendChild(this.logbox);
    wrap.appendChild(h('div', { style: { position: 'absolute', right: '10px', top: '10px', display: 'flex', gap: '6px', zIndex: '3' } },
      h('button', { class: 'small', id: 'btn-zin', title: '放大 (+)', onclick: () => this.mapView.zoomAt(this.mapView.w / 2, this.mapView.h / 2, 1.2) }, '＋'),
      h('button', { class: 'small', id: 'btn-zout', title: '缩小 (-)', onclick: () => this.mapView.zoomAt(this.mapView.w / 2, this.mapView.h / 2, 1 / 1.2) }, '－'),
      h('button', { class: 'small', id: 'btn-overview', title: '全图 (O)', onclick: () => { this.mapView.cam.zoom = 0.1; this.mapView.clampCam(); } }, '全图'),
      h('button', { class: 'small', id: 'btn-home', title: '回到首府 (M)', onclick: () => { const c = this.homeCity(); if (c >= 0) { this.mapView.cam.zoom = Math.max(this.mapView.cam.zoom, 0.7); this.mapView.centerOn(c); } } }, '首府')));
    wrap.appendChild(h('div', { id: 'hint' }, '拖动平移 · 滚轮缩放 · 双击己方城池进入内政 · F1 帮助'));
    this.dateEl = h('div', { class: 'date', id: 'dateEl' });
    this.resEl = h('div', { class: 'res', id: 'resEl' });
    const mk = (label: string, v: number) => { const b = h('button', { class: 'small', 'data-speed': v, onclick: () => this.setSpeed(v) }, label) as HTMLButtonElement; this.speedBtns.push(b); return b; };
    this.speedBtns = [];
    this.topbar = h('div', { id: 'topbar' }, this.dateEl, this.resEl, h('div', { class: 'spacer' }),
      h('div', { class: 'row speed' }, mk('暂停', 0), mk('1x', 1), mk('2x', 2), mk('4x', 4), mk('8x', 8)),
      h('div', { class: 'row' },
        h('button', { class: 'small', id: 'btn-city', title: '内政 (C)', onclick: () => this.openCurrentCity() }, '内政'),
        h('button', { class: 'small', id: 'btn-gens', title: '武将总览 (G)', onclick: () => openGeneralList(this) }, '武将'),
        h('button', { class: 'small', id: 'btn-quests', title: '任务 (Q)', onclick: () => openQuestPanel(this) }, '任务'),
        h('button', { class: 'small', id: 'btn-facs', title: '势力一览 (F)', onclick: () => openFactionList(this) }, '势力'),
        h('button', { class: 'small', id: 'btn-save', onclick: () => openSaveDialog(this, 'save') }, '存档'),
        h('button', { class: 'small', id: 'btn-loadg', onclick: () => openSaveDialog(this, 'load') }, '读档'),
        h('button', { class: 'small', id: 'btn-set', onclick: () => this.openSettings() }, '设置'),
        h('button', { class: 'small', id: 'btn-helpg', onclick: () => this.openHelp() }, '帮助'),
        h('button', { class: 'small', id: 'btn-menu', onclick: () => { this.setSpeed(0); const m = modal(this.root, '返回标题？', h('div', {}, '未存档的进度将会丢失。建议先存档。'), { width: 420, buttons: h('div', { class: 'row' }, h('button', { onclick: () => { m.close(); openSaveDialog(this, 'save'); } }, '先去存档'), h('button', { class: 'danger', id: 'btn-confirm-title', onclick: () => { m.close(); this.showTitle(); } }, '返回标题'), h('button', { onclick: () => m.close() }, '取消')) }); } }, '标题')));
    this.side = h('div', { id: 'side' });
    el.append(this.topbar, wrap, this.side);
    this.setScreen(el);
    this.gameEl = el;
    this.mapView = new MapView(canvas);
    this.mapView.quality = this.settings.quality;
    this.mapView.tooltip = tip;
    this.mapView.getState = () => this.state;
    this.mapView.onSelect = (kind) => {
      if (kind === 'city') { this.mapView.selectedArmy = -1; this.sfx('click'); } else if (kind === 'army') { this.mapView.selectedCity = -1; this.sfx('click'); }
      this.sideKey = '';
      this.refresh();
    };
    this.mapView.onOpen = (id) => { if (this.state.cities[id]!.owner === this.state.player) this.openCity(id); };
    requestAnimationFrame(() => { this.mapView.resize(); const c = this.mapView.selectedCity; if (c >= 0) this.mapView.centerOn(c); });
    (window as any).__mapView = this.mapView;
  }

  setSpeed(v: number): void {
    if (!this.state) return;
    this.speed = v;
    this.speedBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.speed) === v));
  }

  openCity(id: number, tab?: string): void { openCityPanel(this, id, tab); }
  openGeneral(id: number): void { openGeneralPanel(this, id); }
  openExpedition(from: number, target?: number): void { openExpedition(this, from, target); }
  homeCity(): number {
    const s = this.state;
    const r = s.generals[s.factions[s.player]!.ruler]!;
    if (r.status === 'active' && r.loc >= 0 && s.cities[r.loc]!.owner === s.player) return r.loc;
    return ownerCities(s, s.player)[0]?.id ?? -1;
  }
  openCurrentCity(): void {
    const s = this.state;
    let id = this.mapView.selectedCity;
    if (id < 0 || s.cities[id]!.owner !== s.player) id = this.homeCity();
    if (id >= 0) this.openCity(id);
  }

  // ---------- 刷新 ----------
  refresh(): void {
    const s = this.state;
    if (!s || !this.gameEl) return;
    const my = ownerCities(s, s.player);
    const idle = idleGenerals(s).length;
    const food = my.reduce((a, c) => a + c.food, 0);
    const sb = sandboxOf(s);
    const unitTroops = s.generals.filter((g) => g.status === 'active' && g.faction === s.player).reduce((a, g) => a + g.troops, 0);
    const reserve = my.reduce((a, c) => a + c.reserve, 0);
    const f = FACTIONS[s.player]!;
    this.dateEl.textContent = `星历 ${s.year} 年 ${s.month} 月 ${s.day} 日`;
    this.resEl.innerHTML = '';
    this.resEl.append(
      h('span', {}, h('span', { class: 'fdot', style: { background: f.color } }), f.name), h('span', {}, '城 ', h('b', {}, String(my.length))), h('span', { title: '国库：全国通用的金钱，任何城池的开发、征兵、修城、赏赐都从这里支出' }, '国库 ', h('b', { id: 'treasury-val' }, resTxt(s, s.player, s.factions[s.player]!.treasury))),
      h('span', {}, '粮 ', h('b', {}, resTxt(s, s.player, food))), h('span', {}, '兵 ', h('b', {}, troopTxt(s, s.player, unitTroops, reserve))),
      h('button', { class: 'small idle-btn' + (idle ? ' warn' : ''), id: 'btn-idle', title: '亲自管理的城池里本月尚未行动的武将，点击跳转（委任的城池会在月末自动处理）', onclick: () => this.jumpIdle() }, `闲将 ${idle}`),
      ...(sb ? [h('button', { class: 'small sbx-badge', id: 'sbx-badge', title: '体验模式：点击调整开关、直接开战或进剧情', onclick: () => this.openSandbox() }, sb.temp ? '体验·临时' : '体验')] : []));
    this.announceLog();
    this.renderLog();
    this.renderSide();
  }

  /** 跳到下一座有空闲武将的亲自管理城池，并打开其内政页 */
  jumpIdle(): void {
    const s = this.state;
    const ids = [...new Set(idleGenerals(s).map((g) => g.loc))].sort((a, b) => a - b);
    if (!ids.length) { this.toast('亲自管理的城池里没有空闲武将。'); return; }
    const cur = this.mapView.selectedCity;
    const next = ids.find((id) => id > cur) ?? ids[0]!;
    this.mapView.selectedCity = next; this.mapView.selectedArmy = -1; this.mapView.centerOn(next);
    this.sideKey = '';
    this.refresh();
    this.openCity(next, '内政');
  }

  /** 月末最后一天：亲自管理的城里还有空闲武将时，给出可关闭的提醒（设置里可选自动暂停） */
  private remindIdle(): void {
    const s = this.state;
    this.root.querySelector('#idle-banner')?.remove();
    if (!this.settings.idleRemind || s.ending || s.day !== 30 || this.remindedMonth === absMonth(s)) return;
    const n = idleGenerals(s).length;
    if (!n) return;
    this.remindedMonth = absMonth(s);
    if (this.settings.idleAutoPause) this.setSpeed(0);
    const el = h('div', { id: 'idle-banner', class: 'idle-banner' }, h('span', {}, `月末将至：亲自管理的城里还有 ${n} 名武将空闲，不处理就浪费这个月了。`),
      h('button', { class: 'small primary', id: 'btn-idle-go', onclick: () => { el.remove(); this.jumpIdle(); } }, '去处理'),
      h('button', { class: 'small', id: 'btn-idle-off', title: '以后不再提醒（可在设置里重新打开）', onclick: () => { this.settings.idleRemind = false; saveSettings(this.settings); el.remove(); } }, '不再提醒'),
      h('button', { class: 'small', onclick: () => el.remove() }, '知道了'));
    this.gameEl?.appendChild(el);
  }

  renderLog(): void {
    const s = this.state;
    const tail = s.log.slice(-8);
    clear(this.logbox);
    for (const l of tail) this.logbox.appendChild(h('div', { class: 'l-' + l.kind }, `[${l.y}年${l.m}月] ${l.text}`));
    this.logbox.scrollTop = this.logbox.scrollHeight;
  }

  renderSide(): void {
    const s = this.state;
    const mv = this.mapView;
    const side = this.side;
    const key = `${mv.selectedCity}|${mv.selectedArmy}|${s.absDay}|${s.player}|${s.cities.map((c) => c.owner).join('')}`;
    if (key === this.sideKey) return;
    this.sideKey = key;
    clear(side);
    if (mv.selectedArmy >= 0) {
      const a = armyOf(s, mv.selectedArmy);
      if (a) {
        const f = FACTIONS[a.faction]!;
        side.appendChild(h('div', { class: 'card col' },
          h('h3', {}, h('span', { class: 'fdot', style: { background: f.color } }), `${f.name}部队`),
          h('div', { class: 'dim' }, `${a.kind === 'attack' ? '出征' : a.kind === 'transport' ? '运输（不带武将，可被敌军截获）' : '调动'} → ${CITIES[a.path[a.path.length - 1]!]!.name}`),
          h('div', {}, a.kind === 'transport' ? `载粮 ${fmt(a.cargo.food)} · 预备兵 ${fmt(a.cargo.reserve)}` : `兵力 ${fmt(armyTroops(s, a))}`),
          ...a.generals.map((id) => { const g = s.generals[id]!; return h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => this.openGeneral(id) }, portrait(id, 36, f.color), h('span', {}, `${g.name} Lv${g.lv}`), h('span', { class: 'dim' }, `${UNITS[g.unit]!.name} ${g.troops}`)); }),
          a.faction === s.player && !a.engaged && a.kind !== 'transport' ? h('button', { id: 'btn-recall', onclick: () => { retreatArmy(s, a); this.toast('部队正在撤回。'); this.sideKey = ''; this.refresh(); } }, '撤回最近城池') : null));
        return;
      }
    }
    const cid = mv.selectedCity;
    if (cid >= 0) {
      const c = s.cities[cid]!;
      const def = CITIES[cid]!;
      const f = FACTIONS[c.owner]!;
      const own = c.owner === s.player;
      const gens = generalsInCity(s, cid, c.owner);
      const troops = gens.reduce((a, g) => a + g.troops, 0);
      side.appendChild(h('div', { class: 'card col' },
        h('h2', {}, def.name),
        h('div', {}, h('span', { class: 'fdot', style: { background: f.color } }), f.name, own ? h('span', { class: 'gold' }, '（我方）') : null),
        h('div', { class: 'dim' }, `${def.region} · ${def.size === 'L' ? '大城' : def.size === 'M' ? '中城' : '小城'}`),
        h('div', { class: 'kv' },
          h('span', { class: 'k' }, '农业'), h('span', {}, String(c.farm)), h('span', { class: 'k' }, '商业'), h('span', {}, String(c.commerce)),
          h('span', { class: 'k' }, '城防'), h('span', {}, String(c.wall)), h('span', { class: 'k' }, '民忠'), h('span', {}, String(Math.round(c.loyalty))),
          own ? h('span', { class: 'k' }, '粮草') : null, own ? h('span', {}, resTxt(s, c.owner, c.food)) : null,
          h('span', { class: 'k' }, '驻军'), h('span', {}, `${gens.length} 将 / ${own ? troopTxt(s, c.owner, troops, c.reserve) : fmt(troops + c.reserve)} 兵`)),
        h('div', { class: 'mini-btns' },
          own ? h('button', { class: 'primary', id: 'btn-enter', onclick: () => this.openCity(cid) }, '进入内政') : null,
          own ? h('button', { id: 'btn-expd', onclick: () => this.openExpedition(cid) }, '出征/调动') : null,
          !own ? h('button', { class: 'primary', id: 'btn-attack', onclick: () => this.attackFlow(cid) }, '出兵攻打') : null)));
      if (!own) side.appendChild(trendBlock(s, c));
      side.appendChild(h('div', { class: 'card col' }, h('b', {}, '驻将'),
        ...gens.map((g) => h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => this.openGeneral(g.id) }, portrait(g.id, 36, f.color), h('div', {}, h('div', {}, `${g.name} Lv${g.lv}`), h('div', { class: 'dim', style: { fontSize: '12px' } }, `武${g.wu} 智${g.zhi} · ${UNITS[g.unit]!.name} ${g.troops}`)))),
        gens.length === 0 ? h('div', { class: 'dim' }, '无驻将') : null));
    } else {
      const my = ownerCities(s, s.player);
      side.appendChild(h('div', { class: 'card col' }, h('h3', {}, FACTIONS[s.player]!.name), h('div', { class: 'dim' }, '单击城池或部队查看详情。'),
        ...my.map((c) => h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => { this.mapView.selectedCity = c.id; this.mapView.centerOn(c.id); this.sideKey = ''; this.refresh(); } }, h('span', {}, CITIES[c.id]!.name), h('span', { class: 'dim' }, `${CITY_MODE_SHORT[c.mode]}兵${troopTxt(s, c.owner, generalsInCity(s, c.id, c.owner).reduce((a, g) => a + g.troops, 0), c.reserve)}`)))));
    }
    // 进行中的己方部队
    const mine = s.armies.filter((a) => a.faction === s.player);
    if (mine.length) side.appendChild(h('div', { class: 'card col' }, h('b', {}, `行军中的部队（${mine.length}）`), ...mine.map((a) => h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => { this.mapView.selectedArmy = a.id; this.mapView.selectedCity = -1; this.sideKey = ''; this.refresh(); } }, h('span', {}, a.kind === 'transport' ? '运输队' : `${s.generals[a.generals[0]!]!.name}军`), h('span', { class: 'dim' }, a.kind === 'transport' ? `→${CITIES[a.path[a.path.length - 1]!]!.name} 粮${fmt(a.cargo.food)} 兵${fmt(a.cargo.reserve)}` : `→${CITIES[a.path[a.path.length - 1]!]!.name} ${fmt(armyTroops(s, a))}兵`)))));
    // 难度/剧本
    side.appendChild(h('div', { class: 'dim', style: { fontSize: '12px' } }, `剧本：${SCENARIOS[s.scenarioId]!.name} · 难度：${DIFFICULTY_INFO[s.difficulty].name}`));
    side.appendChild(h('div', { class: 'dim', style: { fontSize: '12px' } }, `天下形势：${s.factions.filter((f2) => f2.alive).length} 个势力存续`));
    void bar;
  }

  /** 出兵攻打：选择出发城 */
  attackFlow(target: number): void {
    const s = this.state;
    const tc = s.cities[target]!;
    if (!isHostile(s, s.player, tc.owner)) { this.toast('与该势力处于停战状态，无法攻打。', true); return; }
    const mine = ownerCities(s, s.player).filter((c) => generalsInCity(s, c.id, s.player).length > 0).sort((a, b) => Math.hypot(CITIES[a.id]!.x - CITIES[target]!.x, CITIES[a.id]!.y - CITIES[target]!.y) - Math.hypot(CITIES[b.id]!.x - CITIES[target]!.x, CITIES[b.id]!.y - CITIES[target]!.y));
    if (!mine.length) { this.toast('没有可出征的城池。', true); return; }
    const m = modal(this.root, `攻打${CITIES[target]!.name}：选择出发城池`, h('div', { class: 'col' }, ...mine.slice(0, 8).map((c) => h('button', { 'data-from': c.id, onclick: () => { m.close(); this.openExpedition(c.id, target); } },
      `${CITIES[c.id]!.name}（驻将 ${generalsInCity(s, c.id, s.player).length}，兵 ${fmt(generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0))}）`))), { width: 460, buttons: h('button', { onclick: () => m.close() }, '取消') });
  }

  // ---------- 主循环 ----------
  blocked(): boolean {
    return !!this.battleView || this.handling || this.sceneBusy || !!this.root.querySelector('.scene-overlay') || !!this.root.querySelector('.modal-bg') || !!this.root.querySelector('.endscreen') || !!this.root.querySelector('.coach');
  }

  loop(now: number): void {
    const dt = Math.min(200, now - this.last);
    this.last = now;
    if (this.state && this.gameEl && this.mapView) {
      if (this.speed > 0 && !this.blocked() && !this.state.ending) {
        this.accum += dt * this.speed;
        let n = 0;
        while (this.accum >= DAY_MS && n++ < 40 && !this.blocked() && !this.state.ending) {
          this.accum -= DAY_MS;
          this.stepDay();
        }
        if (this.blocked()) this.accum = 0;
      }
      if (!this.battleView) {
        this.mapView.render(now);
        if (this.state.pendingScenes.length && !this.sceneBusy && !this.handling && !this.root.querySelector('.modal-bg') && !this.root.querySelector('.coach') && !this.root.querySelector('.endscreen')) void this.drainScenes();
        // 每日刷新顶栏（轻量）
        if (this.state.absDay !== this.mapFrameTime) { this.mapFrameTime = this.state.absDay; this.refresh(); }
      }
    }
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  stepDay(): void {
    const s = this.state;
    const prevMonth = s.month;
    const r = advanceDay(s);
    if (r.newMonth) this.root.querySelector('#idle-banner')?.remove();
    this.remindIdle();
    if (r.newMonth) {
      if (this.settings.autoSave && (s.month - 1) % 3 === 0 && absMonth(s) !== this.lastAutoSaveMonth) { this.lastAutoSaveMonth = absMonth(s); autoSave(localStorage, s); }
      void prevMonth;
      this.drainChoices();
    }
    for (const pb of r.pending) {
      if (this.involvesPlayer(pb)) this.battleQueue.push(pb);
      else autoResolve(s, pb);
    }
    if (this.battleQueue.length) void this.processBattles();
    if (s.ending && !this.ended) { this.ended = true; this.showEnding(); }
    else if (!s.ending) this.drainChoices();
  }

  involvesPlayer(pb: PendingBattle): boolean {
    const s = this.state;
    const a = armyOf(s, pb.armyA);
    if (a && a.faction === s.player) return true;
    if (pb.armyB !== undefined) { const b = armyOf(s, pb.armyB); if (b && b.faction === s.player) return true; }
    if (pb.cityId !== undefined && s.cities[pb.cityId]!.owner === s.player) return true;
    return false;
  }

  async drainScenes(): Promise<void> {
    if (this.sceneBusy) return;
    this.sceneBusy = true;
    const prev = this.speed;
    try {
      while (this.state.pendingScenes.length && !this.battleView) {
        const ps = this.state.pendingScenes.shift()!;
        this.setSpeed(0);
        await showScene(this, ps.id, ps.ctx);
      }
    } finally {
      this.sceneBusy = false;
      if (prev > 0 && !this.state.ending) this.setSpeed(prev);
      this.sideKey = '';
      this.refresh();
    }
  }

  /** 把新增的任务/志向日志以提示条形式告知玩家 */
  announceLog(): void {
    const s = this.state;
    for (let i = this.logSeen; i < s.log.length; i++) {
      const t = s.log[i]!.text;
      if (/^【(任务|军情|抉择|结局)/.test(t) || t.includes('志向达成')) this.toast(t);
    }
    this.logSeen = s.log.length;
  }

  drainChoices(): void {
    const s = this.state;
    if (!s.pendingChoices.length || this.root.querySelector('[data-modal-id="choice"]')) return;
    const c = s.pendingChoices.shift()!;
    if (this.speed > 0) this.choicePrevSpeed = this.speed;
    this.setSpeed(0);
    const m = modal(this.root, c.title, h('div', { class: 'col' }, h('div', { style: { lineHeight: '1.7', fontSize: '15px' } }, c.text)), {
      width: 520, id: 'choice', closable: false,
      buttons: h('div', { class: 'row' }, ...c.options.map((o) => h('button', { class: 'primary', 'data-choice': o.id, onclick: () => { const msg = resolveChoice(s, c.eventId, o.id, c.ctx); m.close(); this.toast(msg); this.refresh(); this.drainChoices(); if (!s.pendingChoices.length && this.choicePrevSpeed > 0 && !this.battleView) { this.setSpeed(this.choicePrevSpeed); this.choicePrevSpeed = 0; } } }, o.label))),
    });
  }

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
      if (!this.state.ending) { audio.music('map'); }
      this.setSpeed(prevSpeed);
      this.sideKey = '';
      this.refresh();
      if (this.state.ending && !this.ended) { this.ended = true; this.showEnding(); }
      this.drainChoices();
    }
  }

  private playBattle(pb: PendingBattle): Promise<void> {
    return new Promise((resolve) => {
      const s = this.state;
      const setup = buildSetup(s, pb);
      const my = setup.sides[0].player ? 0 : 1;
      const mk = (si: 0 | 1) => h('div', { class: 'card col grow' }, h('b', {}, h('span', { class: 'fdot', style: { background: FACTIONS[setup.sides[si].faction]!.color } }), FACTIONS[setup.sides[si].faction]!.name, si === my ? '（我方）' : ''),
        ...setup.sides[si].generals.map((g) => h('div', { class: 'row' }, portrait(g.id, 32, FACTIONS[setup.sides[si].faction]!.color), h('span', {}, `${g.name} Lv${g.lv}`), h('span', { class: 'dim' }, `${UNITS[g.unit]!.name} ${g.troops}`))));
      this.setSpeed(0);
      audio.sfx('horn');
      const m = modal(this.root, setup.title, h('div', { class: 'col' },
        (() => { const lead = setup.sides[my].generals.find((g) => g.id >= 0); return lead ? h('div', { style: { fontFamily: 'var(--serif)', fontSize: '16px', color: '#f0d68a' } }, `「${loreOf(lead.id).lines.sortie}」——${lead.name}`) : null; })(),
        h('div', { class: 'dim' }, setup.kind === 'siege' ? `守方据城墙与箭塔，攻方需先攻破城门。${setup.siege!.defenderSide === my ? '你是守军。' : '你是攻军。'}` : '野外遭遇，双方列阵对冲。'),
        h('div', { class: 'row', style: { alignItems: 'stretch' } }, mk(0), mk(1))), {
        width: 760, id: 'battle-prompt', closable: false,
        buttons: h('div', { class: 'row' },
          h('button', { class: 'primary', id: 'btn-command', onclick: () => { m.close(); this.runBattleView(pb, setup, false, resolve); } }, '亲自指挥'),
          h('button', { id: 'btn-autobattle', onclick: () => { m.close(); this.runBattleView(pb, setup, true, resolve); } }, '自动战斗'),
          h('button', { id: 'btn-quickresolve', onclick: () => { m.close(); const lines = autoResolveWithSetup(s, pb, setup); this.showResult(lines, resolve); } }, '快速结算')),
      });
    });
  }

  private runBattleView(pb: PendingBattle, setup: ReturnType<typeof buildSetup>, auto: boolean, resolve: () => void): void {
    const s = this.state;
    const battle = new Battle(setup);
    if (this.mapView) this.mapView.hoverCity = -1;
    const view = new BattleView(this.root, battle, {
      quality: this.settings.quality, showFps: this.settings.showFps, speed: auto ? 4 : 1, allowAuto: true,
      onDone: (res) => {
        view.destroy();
        this.battleView = null;
        const lines = applyBattleResult(s, pb, setup, res);
        this.showResult(lines, resolve, res.winner === (setup.sides[0].player ? 0 : 1));
      },
    });
    this.battleView = view;
    if (auto) view.toggleAuto();
  }

  private showResult(lines: string[], resolve: () => void, won?: boolean): void {
    audio.music('map');
    audio.sfx(won === false ? 'lose' : 'win');
    const m = modal(this.root, '战果', h('div', { class: 'col', style: { lineHeight: '1.7' } }, ...lines.map((l) => h('div', {}, l))), { width: 560, id: 'battle-result', closable: false, buttons: h('button', { class: 'primary', id: 'btn-result-ok', onclick: () => { m.close(); resolve(); } }, '确定') });
    this.sideKey = '';
    this.refresh();
  }

  showEnding(): void {
    const e = this.state.ending!;
    this.setSpeed(0);
    const win = e.kind === 'victory';
    audio.music(win ? 'victory' : 'defeat');
    const s = this.state;
    const el = h('div', { class: 'endscreen', id: 'endscreen', 'data-ending': e.kind },
      h('h1', {}, win ? '天下一统' : e.kind === 'defeat' ? '败亡' : e.kind === 'timeup' ? '天下未定' : '大局已定'),
      h('div', { style: { fontSize: '20px', maxWidth: '640px', lineHeight: '1.8' } }, e.text),
      h('div', { class: 'dim' }, `历时 ${s.year - s.startYear} 年 · 共经历 ${s.stats.battles} 场战斗 · 攻占 ${s.stats.captures} 次城池`),
      sandboxOf(s) ? h('div', { class: 'gold', id: 'end-sbx-note' }, '体验模式：这一局的结局不计入正式记录。') : null,
      h('div', { class: 'row' },
        win || e.kind === 'timeup' ? h('button', { id: 'btn-continue', onclick: () => { el.remove(); s.ending = null; s.yearLimit += 100; this.ended = false; } }, '继续游戏') : null,
        h('button', { class: 'primary', id: 'btn-end-title', onclick: () => { el.remove(); this.showTitle(); } }, '返回标题')));
    this.root.appendChild(el);
  }

  // ---------- 新手引导 ----------
  startTutorial(): void {
    let i = 0;
    const show = () => {
      this.root.querySelectorAll('.coach').forEach((e) => e.remove());
      if (i >= TUTORIAL.length) { this.settings.tutorialDone = true; saveSettings(this.settings); return; }
      const t = TUTORIAL[i]!;
      const el = h('div', { class: 'coach', id: 'coach', style: { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' } },
        h('div', { class: 'dim' }, `新手引导 ${i + 1} / ${TUTORIAL.length}`), h('h3', {}, t.title), h('div', { style: { margin: '8px 0 12px', lineHeight: '1.7' } }, t.text),
        h('div', { class: 'row' }, h('button', { class: 'small', id: 'btn-tut-skip', onclick: () => { i = TUTORIAL.length; show(); } }, '跳过'), h('div', { class: 'grow' }),
          i > 0 ? h('button', { class: 'small', onclick: () => { i--; show(); } }, '上一步') : null,
          h('button', { class: 'primary small', id: 'btn-tut-next', onclick: () => { i++; show(); } }, i === TUTORIAL.length - 1 ? '开始游戏' : '下一步')));
      this.root.appendChild(el);
    };
    show();
  }

  // ---------- 键盘 ----------
  onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (this.battleView) return;
    const k = e.key;
    if (e.ctrlKey && (k === 's' || k === 'S')) { e.preventDefault(); if (this.state && this.gameEl) openSaveDialog(this, 'save'); return; }
    if (e.ctrlKey && (k === 'l' || k === 'L')) { e.preventDefault(); openSaveDialog(this, 'load'); return; }
    if (k === 'F1' || ((k === 'h' || k === 'H') && !e.ctrlKey)) { e.preventDefault(); if (!this.root.querySelector('[data-modal-id="help"]')) this.openHelp(); return; }
    if (k === 'Escape') {
      const mods = this.root.querySelectorAll('.modal-bg');
      const last = mods[mods.length - 1] as HTMLElement | undefined;
      if (last && !last.dataset.modalId?.match(/^(choice|battle-prompt|battle-result)$/)) last.remove();
      return;
    }
    if (!this.state || !this.gameEl || this.root.querySelector('.modal-bg') || this.root.querySelector('.endscreen')) return;
    const mv = this.mapView;
    if (k === ' ') { e.preventDefault(); this.setSpeed(this.speed === 0 ? this.settings.speed : 0); }
    else if (k === '1') this.setSpeed(1); else if (k === '2') this.setSpeed(2); else if (k === '3') this.setSpeed(4); else if (k === '4') this.setSpeed(8);
    else if (k === 'c' || k === 'C') this.openCurrentCity();
    else if (k === 'g' || k === 'G') openGeneralList(this);
    else if (k === 'q' || k === 'Q') openQuestPanel(this);
    else if (k === 'f' || k === 'F') openFactionList(this);
    else if (k === 'Tab') {
      e.preventDefault();
      const my = ownerCities(this.state, this.state.player);
      if (my.length) { const idx = my.findIndex((c) => c.id === mv.selectedCity); const n = my[(idx + 1) % my.length]!; mv.selectedCity = n.id; mv.selectedArmy = -1; mv.centerOn(n.id); this.sideKey = ''; this.refresh(); }
    } else if (k === 'm' || k === 'M') {
      const cap = this.homeCity();
      if (cap >= 0) { mv.centerOn(cap); }
    } else if (k === '+' || k === '=') mv.zoomAt(mv.w / 2, mv.h / 2, 1.15);
    else if (k === '-' || k === '_') mv.zoomAt(mv.w / 2, mv.h / 2, 1 / 1.15);
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') mv.pan(-60, 0);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') mv.pan(60, 0);
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') mv.pan(0, -60);
    else if (k === 'ArrowDown' || k === 's' || k === 'S') mv.pan(0, 60);
  }

  // 供测试使用
  saveToSlot(slot: string): boolean { return writeSlot(localStorage, slot, this.state).ok; }
}

import { autoBattle } from '../core/battleAI';
import { personalityOf } from '../core/campaign';
function autoResolveWithSetup(s: GameState, pb: PendingBattle, setup: ReturnType<typeof buildSetup>): string[] {
  const b = new Battle(setup);
  const res = autoBattle(b, personalityOf(setup.sides[0].faction), personalityOf(setup.sides[1].faction), 0.1);
  return applyBattleResult(s, pb, setup, res);
}
