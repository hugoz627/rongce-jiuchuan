/** 大地图层：地图本身沿用 MapView 绘制，手势与 HUD 为触控重做。 */
import type { MiniApp } from '../app';
import { ownerCities, generalsInCity, DIFFICULTY_INFO } from '../../core/world';
import { armyOf, armyPos, armyTroops, retreatArmy } from '../../core/campaign';
import { idleGenerals } from '../../core/economy';
import { sandboxOf } from '../../core/sandbox';
import { isHostile } from '../../core/world';
import { FACTIONS } from '../../data/factions';
import { CITIES } from '../../data/map';
import { SCENARIOS } from '../../data/scenarios';
import { UNITS } from '../../data/units';
import { fmt } from '../../ui/dom';
import { resTxt, troopTxt } from '../../ui/sbx';
import { trendTip } from '../../ui/trend';
import { C } from '../theme';
import type { Layer, Ui } from '../ui';
import { dialogLayer } from '../widgets';
import { saveSettings } from '../../ui/settings';

const SPEEDS = [1, 2, 4, 8];

export function gameLayer(app: MiniApp): Layer {
  let lastTapCity = -1; let lastTapAt = 0;
  /** 选中后把目标移到“顶栏与信息卡之间”的空档：平滑追随的镜头目标 */
  let focus: { x: number; y: number } | null = null;
  let lastSel = '';
  return {
    id: 'game', modal: false, opaque: true,
    back: () => { app.openMenu(); return true; },
    draw: (ui) => {
      const mv = app.mapView!;
      const s = app.state;
      mv.setViewport(ui.W, ui.H, ui.dpr);
      const barBottom = ui.area.y + 40;
      const cardTop = ui.H - ui.safe.b - 116;
      /** 选中的城（连同城名）必须完整露在顶栏与信息卡之间；不满足就平滑挪镜头 */
      const selKey = `${mv.selectedCity}|${mv.selectedArmy}`;
      if (selKey !== lastSel) {
        lastSel = selKey;
        let b: { x: number; y: number; w: number; h: number } | null = null;
        if (mv.selectedCity >= 0) b = mv.labelRect(mv.selectedCity);
        else if (mv.selectedArmy >= 0) { const ar = armyOf(s, mv.selectedArmy); if (ar) { const q = armyPos(ar); const p = mv.toScreen(q.x, q.y); b = { x: p.x - 24, y: p.y - 40, w: 48, h: 64 }; } }
        if (b) {
          const top = barBottom + 8; const bot = cardTop - 8; const left = ui.safe.l + 8; const right = ui.W - ui.safe.r - 64;
          let dy = 0; let dx = 0;
          if (b.y < top || b.y + b.h > bot) dy = (b.y + b.h / 2) - (top + bot) / 2;
          if (b.x < left || b.x + b.w > right) dx = (b.x + b.w / 2) - (left + right) / 2;
          if (dx || dy) focus = { x: mv.cam.x + dx / mv.cam.zoom, y: mv.cam.y + dy / mv.cam.zoom };
        }
      }
      if (focus) {
        mv.cam.x += (focus.x - mv.cam.x) * 0.28; mv.cam.y += (focus.y - mv.cam.y) * 0.28; mv.clampCam();
        if (Math.abs(focus.x - mv.cam.x) + Math.abs(focus.y - mv.cam.y) < 1.5) focus = null;
        ui.anim = true; ui.animInterval = 16;
      }
      mv.render(app.ui.time);
      ui.resetFont();
      const area = ui.area;

      // ---- 手势区：拖动平移、双指缩放、点按选择、长按看情报 ----
      ui.hot({ x: 0, y: 0, w: ui.W, h: ui.H },
        (x, y) => {
          const a = mv.armyAt(x, y);
          if (a >= 0) { mv.selectedArmy = a; mv.selectedCity = -1; app.sfx('click'); return; }
          const c = mv.cityAt(x, y);
          if (c >= 0) {
            const now = ui.time;
            if (c === lastTapCity && now - lastTapAt < 380 && s.cities[c]!.owner === s.player) { app.openCity(c); lastTapCity = -1; return; }
            lastTapCity = c; lastTapAt = now;
            mv.selectedCity = c; mv.selectedArmy = -1; app.sfx('click');
          } else { mv.selectedCity = -1; mv.selectedArmy = -1; }
        },
        {
          drag: (e) => { if (e.phase === 'start') focus = null; if (e.phase === 'move') { mv.cam.x -= e.dx / mv.cam.zoom; mv.cam.y -= e.dy / mv.cam.zoom; mv.clampCam(); } },
          pinch: (f, cx, cy, dx, dy) => { mv.zoomAt(cx, cy, f); mv.cam.x -= dx / mv.cam.zoom; mv.cam.y -= dy / mv.cam.zoom; mv.clampCam(); },
          long: (x, y) => {
            const a = mv.armyAt(x, y);
            if (a >= 0) {
              const ar = armyOf(s, a);
              if (ar) ui.popup = { x, y, title: `${FACTIONS[ar.faction]!.name}${ar.kind === 'transport' ? '运输队' : '军'}`, lines: ar.kind === 'transport' ? [`粮 ${ar.cargo.food} · 预备兵 ${ar.cargo.reserve}`, `目的地：${CITIES[ar.path[ar.path.length - 1]!]!.name}（不带武将，可被敌军截获）`] : [`${s.generals[ar.generals[0]!]!.name}等 ${ar.generals.length} 将 · ${Math.round(armyTroops(s, ar))} 兵`, `目的地：${CITIES[ar.path[ar.path.length - 1]!]!.name}`] };
              return;
            }
            const c = mv.cityAt(x, y);
            if (c >= 0) {
              const cs = s.cities[c]!; const def = CITIES[c]!; const gs = generalsInCity(s, c, cs.owner);
              ui.popup = { x, y, title: `${def.name}（${def.region}）`, lines: [`${FACTIONS[cs.owner]!.name}${cs.owner === s.player ? ' · 我方' : ''}`, `驻将 ${gs.length} · 兵 ${Math.round(gs.reduce((t, g) => t + g.troops, 0) + cs.reserve)}`, ...(cs.owner !== s.player ? [trendTip(s, cs)] : [])] };
            }
          },
        });

      for (const ct of CITIES) { const p = mv.toScreen(ct.x, ct.y); if (p.x > 0 && p.x < ui.W && p.y > 0 && p.y < ui.H) ui.mark('city-' + ct.id, { x: p.x - 8, y: p.y - 8, w: 16, h: 16 }); }

      // ---- 顶栏 ----
      const barH = 40;
      const g = ui.g;
      g.fillStyle = 'rgba(8,10,16,0.97)'; g.fillRect(0, 0, ui.W, area.y + barH);
      g.fillStyle = C.line; g.fillRect(0, area.y + barH, ui.W, 1);
      const my = ownerCities(s, s.player);
      const idle = idleGenerals(s).length;
      const food = my.reduce((a, c) => a + c.food, 0);
      const unitTroops = s.generals.filter((gg) => gg.status === 'active' && gg.faction === s.player).reduce((a, gg) => a + gg.troops, 0);
      const reserve = my.reduce((a, c) => a + c.reserve, 0);
      const f = FACTIONS[s.player]!;
      const sb = sandboxOf(s);
      const cy = area.y + barH / 2;
      const dateTxt = `${s.year}年${s.month}月${s.day}日`;
      const chips: Array<[string, string, string?]> = [['城', String(my.length)], ['国库', resTxt(s, s.player, s.factions[s.player]!.treasury), C.gold], ['粮', resTxt(s, s.player, food)], ['兵', troopTxt(s, s.player, unitTroops, reserve)]];
      const rightW = 64 + 6 + 78 + 8 + (sb ? 58 : 0);
      const availW = ui.topRight - rightW - 8 - area.x;
      const width = (sz: number, name: boolean) => (name ? 14 + ui.measure(f.name, sz - 1, true) + 12 : 0) + ui.measure(dateTxt, sz - 1, true) + 14 + chips.reduce((t, [k, v]) => t + ui.measure(k, sz - 3, false) + 4 + ui.measure(v, sz, true) + 14, 0);
      const opts: Array<[number, boolean]> = [[15, true], [14, true], [14, false], [13, false], [12, false]];
      const [sz, showName] = opts.find(([z, nm]) => width(z, nm) <= availW) ?? opts[opts.length - 1]!;
      let x = area.x + 2;
      if (showName) { g.fillStyle = f.color; g.beginPath(); g.arc(x + 5, cy, 5, 0, 7); g.fill(); x += 14; x += ui.text(f.name, x, cy, { size: sz - 1, bold: true }) + 12; }
      x += ui.text(dateTxt, x, cy, { size: sz - 1, color: C.gold, bold: true }) + 14;
      for (const [k, v, col] of chips) {
        const lw = ui.text(k, x, cy, { size: sz - 3, color: C.dim });
        const vw = ui.text(v, x + lw + 4, cy, { size: sz, bold: true, color: col ?? C.text });
        x += lw + vw + 18;
      }
      // 右侧：菜单、闲将
      let rx = ui.topRight;
      rx -= 64; ui.button({ x: rx, y: area.y + 3, w: 64, h: 34 }, '菜单', () => app.openMenu(), { size: 15, primary: true });
      rx -= 6;
      rx -= 78; ui.button({ x: rx, y: area.y + 3, w: 78, h: 34 }, `闲将 ${idle}`, () => app.jumpIdle(), { size: 14, active: idle > 0, sub: undefined });
      if (sb) { rx -= 52; ui.button({ x: rx - 4, y: area.y + 3, w: 52, h: 34 }, '体验', () => app.openSandbox(), { size: 13 }); rx -= 6; }

      // ---- 左下：速度 ----
      const by = ui.H - ui.safe.b - 48;
      const paused = app.speed === 0;
      ui.button({ x: area.x, y: by, w: 92, h: 44 }, paused ? '开始' : '暂停', () => app.setSpeed(paused ? app.settings.speed : 0), { primary: paused, size: 16 });
      const cur = SPEEDS.indexOf(app.speed);
      ui.button({ x: area.x + 98, y: by, w: 64, h: 44 }, `${app.speed || app.settings.speed}x`, () => { const nxt = SPEEDS[(Math.max(0, cur) + 1) % SPEEDS.length]!; app.settings.speed = nxt as 1 | 2 | 4 | 8; saveSettings(app.settings); app.setSpeed(nxt); }, { size: 17, sub: '速度' });

      // ---- 右侧：缩放与定位 ----
      const rx2 = ui.W - ui.safe.r - 48;
      let ry = area.y + barH + 10;
      const sq = (label: string, tap: () => void, sz = 18) => { ui.button({ x: rx2, y: ry, w: 48, h: 46 }, label, tap, { size: sz }); ry += 52; };
      sq('＋', () => mv.zoomAt(ui.W / 2, ui.H / 2, 1.3), 22);
      sq('－', () => mv.zoomAt(ui.W / 2, ui.H / 2, 1 / 1.3), 22);
      sq('全图', () => { mv.cam.zoom = 0.1; mv.clampCam(); }, 14);
      sq('首府', () => { const c = app.homeCity(); if (c >= 0) { mv.cam.zoom = Math.max(mv.cam.zoom, 0.7); mv.centerOn(c); } }, 14);

      // ---- 月末提醒 ----
      if (app.idleBanner && idle > 0) {
        const w = Math.min(520, area.w - 160); const bx = area.x + (area.w - w) / 2; const yy = area.y + barH + 6;
        ui.box({ x: bx, y: yy, w, h: 48 }, 'rgba(60,44,14,0.95)', C.goldDim, 10);
        ui.text(`月末将至：还有 ${idle} 名武将空闲`, bx + 10, yy + 24, { size: 14 });
        ui.button({ x: bx + w - 196, y: yy + 5, w: 70, h: 38 }, '去处理', () => { app.idleBanner = false; app.jumpIdle(); }, { primary: true, size: 14 });
        ui.button({ x: bx + w - 120, y: yy + 5, w: 74, h: 38 }, '不再提醒', () => { app.settings.idleRemind = false; saveSettings(app.settings); app.idleBanner = false; }, { size: 12 });
        ui.button({ x: bx + w - 42, y: yy + 5, w: 36, h: 38 }, '×', () => { app.idleBanner = false; }, { size: 18 });
      }

      // 旗帜飘动：暂停时降到约 8 帧，行进时 30 帧
      ui.anim = true; ui.animInterval = focus ? 16 : app.speed > 0 ? 33 : 120;

      // ---- 选中信息卡 ----
      infoCard(app, ui, ui.safe.l + 172);
    },
  };
}

function infoCard(app: MiniApp, ui: Ui, x0: number): void {
  const s = app.state; const mv = app.mapView!;
  const right = ui.W - ui.safe.r - 56;
  const w = Math.min(560, right - x0);
  if (w < 280) return;
  const h = 112;
  const r = { x: x0, y: ui.H - ui.safe.b - h - 4, w, h };
  ui.mark('infocard', r);
  if (mv.selectedArmy >= 0) {
    const a = armyOf(s, mv.selectedArmy);
    if (!a) return;
    const f = FACTIONS[a.faction]!;
    ui.box(r, 'rgba(16,20,30,0.93)', C.goldDim, 12);
    ui.g.fillStyle = f.color; ui.g.beginPath(); ui.g.arc(r.x + 16, r.y + 20, 6, 0, 7); ui.g.fill();
    ui.text(`${f.name}${a.kind === 'transport' ? '运输队' : '部队'}`, r.x + 28, r.y + 20, { size: 17, bold: true });
    ui.text(`${a.kind === 'attack' ? '出征' : a.kind === 'transport' ? '运输' : '调动'} → ${CITIES[a.path[a.path.length - 1]!]!.name}`, r.x + r.w - 10, r.y + 20, { size: 13, color: C.dim, align: 'right' });
    ui.text(a.kind === 'transport' ? `载粮 ${fmt(a.cargo.food)} · 预备兵 ${fmt(a.cargo.reserve)}（不带武将，可被截获）` : `兵力 ${fmt(armyTroops(s, a))} · ${a.generals.map((id) => s.generals[id]!.name).slice(0, 4).join('、')}${a.generals.length > 4 ? '…' : ''}`, r.x + 12, r.y + 48, { size: 14 });
    if (a.faction === s.player && !a.engaged && a.kind !== 'transport') ui.button({ x: r.x + r.w - 150, y: r.y + r.h - 50, w: 140, h: 42 }, '撤回最近城池', () => { retreatArmy(s, a); app.toast('部队正在撤回。'); }, { size: 14 });
    return;
  }
  const cid = mv.selectedCity;
  if (cid < 0) {
    ui.box({ ...r, h: 48, y: r.y + r.h - 48 }, 'rgba(16,20,30,0.8)', C.lineSoft, 12);
    ui.text('点按城池或部队查看　长按看情报　双指缩放', r.x + r.w / 2, r.y + r.h - 24, { size: 13, color: C.dim, align: 'center' });
    return;
  }
  const c = s.cities[cid]!; const def = CITIES[cid]!; const f = FACTIONS[c.owner]!; const own = c.owner === s.player;
  const gens = generalsInCity(s, cid, c.owner);
  const troops = gens.reduce((a, g) => a + g.troops, 0);
  ui.box(r, 'rgba(16,20,30,0.93)', own ? C.gold : C.goldDim, 12);
  ui.g.fillStyle = f.color; ui.g.beginPath(); ui.g.arc(r.x + 16, r.y + 20, 6, 0, 7); ui.g.fill();
  const nw = ui.text(def.name, r.x + 28, r.y + 20, { size: 19, bold: true, color: own ? C.gold : C.text });
  ui.text(`${f.name}${own ? '（我方）' : ''} · ${def.region} · ${def.size === 'L' ? '大城' : def.size === 'M' ? '中城' : '小城'}`, r.x + 28 + nw + 8, r.y + 20, { size: 12, color: C.dim });
  const bw = 118; const bh = 40;
  const cw = Math.max(64, Math.min(100, (r.w - bw - 30) / 4));
  const cell = (k: string, v: string, i: number, row: number) => { const cx = r.x + 12 + i * cw; ui.text(k, cx, r.y + 50 + row * 24, { size: 12, color: C.dim }); ui.text(v, cx + 22, r.y + 50 + row * 24, { size: 15, bold: true }); };
  cell('农', String(c.farm), 0, 0); cell('商', String(c.commerce), 1, 0); cell('防', String(c.wall), 2, 0); cell('忠', String(Math.round(c.loyalty)), 3, 0);
  if (own) cell('粮', resTxt(s, c.owner, c.food), 0, 1);
  ui.text(`驻军 ${gens.length}将 / ${own ? troopTxt(s, c.owner, troops, c.reserve) : fmt(troops + c.reserve)}兵`, r.x + 12 + (own ? 1.5 : 0) * cw, r.y + 50 + 24, { size: 14 });
  const bx = r.x + r.w - bw - 10;
  if (own) {
    ui.button({ x: bx, y: r.y + 30, w: bw, h: bh - 2 }, '进入内政', () => app.openCity(cid), { primary: true, size: 15 });
    ui.button({ x: bx, y: r.y + 30 + bh + 2, w: bw, h: bh - 6 }, '出征/调动', () => app.openExpedition(cid), { size: 14 });
  } else {
    ui.button({ x: bx, y: r.y + 30, w: bw, h: bh - 2 }, '出兵攻打', () => app.attackFlow(cid), { primary: true, size: 15 });
    ui.button({ x: bx, y: r.y + 30 + bh + 2, w: bw, h: bh - 6 }, '城池情报', () => app.openCityInfo(cid), { size: 14 });
  }
  void SCENARIOS; void DIFFICULTY_INFO; void UNITS; void isHostile; void dialogLayer;
}
