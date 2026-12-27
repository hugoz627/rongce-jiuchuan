import { trendTip } from './trend';
import { GameState } from '../core/types';
import { CITIES, ROADS, WORLD_H, WORLD_W } from '../data/map';
import { FACTIONS } from '../data/factions';
import { buildTerrain } from './terrain';
import { armyPos, armyTroops } from '../core/campaign';
import { generalsInCity } from '../core/world';
import { questTargets } from '../core/quests';
import { plat } from './platform';

export class MapView {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  terrain: HTMLCanvasElement | null = null;
  territory: HTMLCanvasElement | null = null;
  territoryKey = '';
  cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.6 };
  selectedCity = -1;
  selectedArmy = -1;
  hoverCity = -1;
  hoverArmy = -1;
  highlight: Set<number> = new Set();
  dpr = 1;
  w = 0;
  h = 0;
  onSelect: (kind: 'city' | 'army' | 'none', id: number) => void = () => {};
  onOpen: (cityId: number) => void = () => {};
  getState: () => GameState | null = () => null;
  quality: 'low' | 'medium' | 'high' = 'high';
  private drag: { sx: number; sy: number; cx: number; cy: number; moved: boolean } | null = null;
  tooltip: HTMLElement | null = null;
  frame = 0;
  /** 手指点选半径（屏幕像素）；网页版为 0，沿用原判定 */
  touchRadius = 0;
  /** 镜头可越过地图边缘的距离（世界单位）；手机版放大，好把边缘城池挪到信息卡上方 */
  edgePad = 100;
  /** 城名、兵力等文字的放大系数（手机上放大） */
  labelScale = 1;

  constructor(canvas: HTMLCanvasElement, input = true) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    if (!input) return;
    canvas.addEventListener('mousedown', (e) => this.down(e));
    window.addEventListener('mousemove', (e) => this.move(e));
    window.addEventListener('mouseup', (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    canvas.addEventListener('dblclick', (e) => {
      const c = this.cityAt(e.offsetX, e.offsetY);
      if (c >= 0) this.onOpen(c);
    });
  }

  ensureTerrain(): void {
    if (!this.terrain) this.terrain = buildTerrain(this.quality === 'low' ? 0.4 : 0.6);
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(100, r.width);
    this.h = Math.max(100, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.clampCam();
  }

  /** 小游戏版：由外部给定视口尺寸（逻辑像素）与像素比 */
  setViewport(w: number, h: number, dpr: number): void {
    this.w = Math.max(100, w); this.h = Math.max(100, h); this.dpr = dpr;
    this.clampCam();
  }

  clampCam(): void {
    const minZ = Math.max(this.w / (WORLD_W + 200), this.h / (WORLD_H + 200), 0.3);
    this.cam.zoom = Math.max(minZ, Math.min(2.4, this.cam.zoom));
    const vw = this.w / this.cam.zoom;
    const vh = this.h / this.cam.zoom;
    const pd = this.edgePad;
    this.cam.x = Math.max(vw / 2 - pd, Math.min(WORLD_W + pd - vw / 2, this.cam.x));
    this.cam.y = Math.max(vh / 2 - pd, Math.min(WORLD_H + pd - vh / 2, this.cam.y));
    if (vw > WORLD_W + 200) this.cam.x = WORLD_W / 2;
    if (vh > WORLD_H + 200) this.cam.y = WORLD_H / 2;
  }

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.h / 2) / this.cam.zoom + this.cam.y };
  }
  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.cam.x) * this.cam.zoom + this.w / 2, y: (y - this.cam.y) * this.cam.zoom + this.h / 2 };
  }
  zoomAt(sx: number, sy: number, f: number): void {
    const before = this.toWorld(sx, sy);
    this.cam.zoom *= f;
    this.clampCam();
    const after = this.toWorld(sx, sy);
    this.cam.x += before.x - after.x;
    this.cam.y += before.y - after.y;
    this.clampCam();
  }
  centerOn(cityId: number): void {
    const c = CITIES[cityId]!;
    this.cam.x = c.x; this.cam.y = c.y;
    this.clampCam();
  }
  pan(dx: number, dy: number): void {
    this.cam.x += dx / this.cam.zoom; this.cam.y += dy / this.cam.zoom;
    this.clampCam();
  }

  /** 城池图标 + 城名 + 势力名 在屏幕上占的矩形（用于避让界面与端到端检查） */
  labelRect(id: number): { x: number; y: number; w: number; h: number } {
    const ct = CITIES[id]!; const z = this.cam.zoom; const p = this.toScreen(ct.x, ct.y);
    const size = Math.round(Math.max(11, Math.min(15, 11 + z * 3)) * this.labelScale);
    const off = (ct.size === 'L' ? 30 : ct.size === 'M' ? 26 : 22) * z + 8;
    const r = (ct.size === 'L' ? 26 : ct.size === 'M' ? 21 : 16) * z;
    const w = Math.max(ct.name.length * size + 8, r * 2 + 24);
    const top = p.y - (r * 2 + 6);
    const bottom = p.y + off + (z > 0.8 ? 15 + size / 2 : size / 2) + 3;
    return { x: p.x - w / 2, y: top, w, h: bottom - top };
  }

  cityAt(sx: number, sy: number): number {
    const p = this.toWorld(sx, sy);
    let best = -1;
    const r = Math.max(30 / Math.min(1, this.cam.zoom + 0.3), this.touchRadius / this.cam.zoom);
    let bd = r ** 2;
    for (const c of CITIES) {
      const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
      if (d < bd) { bd = d; best = c.id; }
    }
    return best;
  }
  armyAt(sx: number, sy: number): number {
    const s = this.getState();
    if (!s) return -1;
    const p = this.toWorld(sx, sy);
    for (const a of s.armies) {
      const q = armyPos(a);
      const r = Math.max(18 / Math.min(1, this.cam.zoom + 0.4), (this.touchRadius * 0.8) / this.cam.zoom);
      if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < r ** 2) return a.id;
    }
    return -1;
  }

  private down(e: MouseEvent): void {
    if (e.button !== 0) return;
    this.drag = { sx: e.clientX, sy: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
  }
  private move(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    if (this.drag) {
      const dx = e.clientX - this.drag.sx;
      const dy = e.clientY - this.drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
      if (this.drag.moved) {
        this.cam.x = this.drag.cx - dx / this.cam.zoom;
        this.cam.y = this.drag.cy - dy / this.cam.zoom;
        this.clampCam();
        this.canvas.style.cursor = 'grabbing';
      }
      return;
    }
    if (ox < 0 || oy < 0 || ox > rect.width || oy > rect.height) { this.hoverCity = -1; this.hoverArmy = -1; return; }
    this.hoverArmy = this.armyAt(ox, oy);
    this.hoverCity = this.hoverArmy >= 0 ? -1 : this.cityAt(ox, oy);
    this.canvas.style.cursor = this.hoverCity >= 0 || this.hoverArmy >= 0 ? 'pointer' : 'grab';
    this.updateTip(ox, oy);
  }
  private up(e: MouseEvent): void {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.canvas.style.cursor = 'grab';
    if (d.moved) return;
    const rect = this.canvas.getBoundingClientRect();
    const ox = e.clientX - rect.left;
    const oy = e.clientY - rect.top;
    if (ox < 0 || oy < 0 || ox > rect.width || oy > rect.height) return;
    const a = this.armyAt(ox, oy);
    if (a >= 0) { this.selectedArmy = a; this.onSelect('army', a); return; }
    const c = this.cityAt(ox, oy);
    if (c >= 0) { this.selectedCity = c; this.selectedArmy = -1; this.onSelect('city', c); } else { this.onSelect('none', -1); }
  }

  private updateTip(ox: number, oy: number): void {
    const tip = this.tooltip;
    const s = this.getState();
    if (!tip || !s) return;
    let html = '';
    if (this.hoverArmy >= 0) {
      const a = s.armies.find((x) => x.id === this.hoverArmy);
      if (a && a.kind === 'transport') html = `<b>${FACTIONS[a.faction]!.name}运输队</b><br>粮 ${a.cargo.food} · 预备兵 ${a.cargo.reserve}<br>目的地：${CITIES[a.path[a.path.length - 1]!]!.name}（不带武将，可被敌军截获）`;
      else if (a) html = `<b>${FACTIONS[a.faction]!.name}军</b><br>${s.generals[a.generals[0]!]!.name}等 ${a.generals.length} 将 · ${Math.round(armyTroops(s, a))} 兵<br>目的地：${CITIES[a.path[a.path.length - 1]!]!.name}`;
    } else if (this.hoverCity >= 0) {
      const c = s.cities[this.hoverCity]!;
      const def = CITIES[c.id]!;
      html = `<b>${def.name}</b>（${def.region}）<br>${FACTIONS[c.owner]!.name}${c.owner === s.player ? ' · 我方' : ''}<br>驻将 ${generalsInCity(s, c.id, c.owner).length} · 兵 ${Math.round(generalsInCity(s, c.id, c.owner).reduce((t, g) => t + g.troops, 0) + c.reserve)}${c.owner !== s.player ? `<br>${trendTip(s, c)}` : ''}`;
    }
    if (!html) { tip.style.display = 'none'; return; }
    tip.innerHTML = html;
    tip.style.display = 'block';
    const x = Math.min(ox + 16, this.w - 230);
    tip.style.left = x + 'px';
    tip.style.top = Math.min(oy + 16, this.h - 90) + 'px';
  }

  private buildTerritory(s: GameState): void {
    const key = s.cities.map((c) => c.owner).join(',');
    if (key === this.territoryKey && this.territory) return;
    this.territoryKey = key;
    const sc = 0.08;
    const W = Math.round(WORLD_W * sc);
    const H = Math.round(WORLD_H * sc);
    const c = plat.createCanvas(W, H);
    const g = c.getContext('2d')!;
    const img = g.createImageData(W, H);
    const cols = FACTIONS.map((f) => { const n = parseInt(f.color.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const wx = x / sc; const wy = y / sc;
        let best = 0; let bd = Infinity; let second = Infinity;
        for (const ct of CITIES) {
          const d = (ct.x - wx) ** 2 + (ct.y - wy) ** 2;
          if (d < bd) { second = bd; bd = d; best = ct.id; } else if (d < second) second = d;
        }
        const edge = Math.min(wx, wy, WORLD_W - wx, WORLD_H - wy);
        const o = s.cities[best]!.owner;
        const i = (y * W + x) * 4;
        const col = cols[o]!;
        const near = Math.sqrt(bd);
        const alpha = edge < 90 || near > 330 ? 0 : 52;
        // 与邻地交界处更浓一些，形成边界线
        const border = Math.sqrt(second) - near < 14 ? 40 : 0;
        img.data[i] = col[0]!; img.data[i + 1] = col[1]!; img.data[i + 2] = col[2]!; img.data[i + 3] = alpha ? alpha + border : 0;
      }
    }
    g.putImageData(img, 0, 0);
    // 放大并模糊，得到柔和的势力范围边界
    const big = plat.createCanvas(Math.round(WORLD_W * 0.25), Math.round(WORLD_H * 0.25));
    const bg = big.getContext('2d')!;
    bg.imageSmoothingEnabled = true;
    if (plat.canFilter) { bg.filter = 'blur(5px)'; bg.drawImage(c, 0, 0, big.width, big.height); } else {
      // 没有 ctx.filter 的平台：逐级放大，双线性插值得到柔和边界
      let src: HTMLCanvasElement = c;
      for (const k of [0.13, 0.25]) {
        const dst = k === 0.25 ? big : plat.createCanvas(Math.round(WORLD_W * k), Math.round(WORLD_H * k));
        const dg = dst.getContext('2d')!; dg.imageSmoothingEnabled = true; dg.drawImage(src, 0, 0, dst.width, dst.height); src = dst;
      }
    }
    this.territory = big;
  }

  render(time: number): void {
    const s = this.getState();
    const g = this.ctx;
    this.frame++;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#0b0e14';
    g.fillRect(0, 0, this.w, this.h);
    if (!s) return;
    this.ensureTerrain();
    this.buildTerritory(s);
    const z = this.cam.zoom;
    g.save();
    g.translate(this.w / 2, this.h / 2);
    g.scale(z, z);
    g.translate(-this.cam.x, -this.cam.y);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.terrain!, 0, 0, WORLD_W, WORLD_H);
    g.globalAlpha = 1;
    g.drawImage(this.territory!, 0, 0, WORLD_W, WORLD_H);
    // 道路
    g.lineCap = 'round';
    for (const [a, b] of ROADS) {
      const ca = CITIES[a]!; const cb = CITIES[b]!;
      g.strokeStyle = 'rgba(30,22,12,0.75)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(ca.x, ca.y); g.lineTo(cb.x, cb.y); g.stroke();
      g.strokeStyle = '#c9a66b'; g.lineWidth = 3;
      g.setLineDash([10, 6]);
      g.beginPath(); g.moveTo(ca.x, ca.y); g.lineTo(cb.x, cb.y); g.stroke();
      g.setLineDash([]);
    }
    // 高亮目标
    for (const id of this.highlight) {
      const c = CITIES[id]!;
      g.strokeStyle = 'rgba(255,220,120,0.9)'; g.lineWidth = 4;
      g.beginPath(); g.arc(c.x, c.y, 36 + Math.sin(time / 200) * 3, 0, 7); g.stroke();
    }
    // 行军路线（本方）
    for (const a of s.armies) {
      if (a.faction !== s.player) continue;
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3; g.setLineDash([4, 6]);
      g.beginPath();
      const p = armyPos(a);
      g.moveTo(p.x, p.y);
      for (let i = a.seg + 1; i < a.path.length; i++) g.lineTo(CITIES[a.path[i]!]!.x, CITIES[a.path[i]!]!.y);
      g.stroke(); g.setLineDash([]);
    }
    // 城池
    for (const ct of CITIES) this.drawCity(g, s, ct.id, time);
    // 任务目标标记
    const qt = questTargets(s);
    for (const id of qt.cities) {
      const ct = CITIES[id]!;
      const bob = Math.sin(time / 260 + id) * 4;
      g.save(); g.translate(ct.x, ct.y - 58 + bob);
      g.fillStyle = '#f0c850'; g.strokeStyle = '#2a1a05'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, -17); g.lineTo(14, 0); g.lineTo(0, 17); g.lineTo(-14, 0); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#2a1a05'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 1);
      g.restore();
      g.strokeStyle = 'rgba(240,200,80,0.7)'; g.lineWidth = 3; g.setLineDash([6, 6]);
      g.beginPath(); g.arc(ct.x, ct.y - 2, 46 + Math.sin(time / 300) * 2, 0, 7); g.stroke(); g.setLineDash([]);
    }
    // 部队
    for (const a of s.armies) this.drawArmy(g, s, a.id, time);
    for (const id of qt.armies) {
      const a = s.armies.find((x) => x.id === id);
      if (!a) continue;
      const p = armyPos(a);
      g.strokeStyle = '#f0c850'; g.lineWidth = 3; g.setLineDash([5, 4]);
      g.beginPath(); g.arc(p.x, p.y, 30 + Math.sin(time / 200) * 3, 0, 7); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#f0c850'; g.beginPath(); g.moveTo(p.x, p.y - 44); g.lineTo(p.x + 8, p.y - 34); g.lineTo(p.x, p.y - 24); g.lineTo(p.x - 8, p.y - 34); g.closePath(); g.fill();
    }
    g.restore();
    // 标签（屏幕空间，保证清晰）
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const ct of CITIES) {
      const p = this.toScreen(ct.x, ct.y);
      if (p.x < -60 || p.y < -40 || p.x > this.w + 60 || p.y > this.h + 40) continue;
      const c = s.cities[ct.id]!;
      const size = Math.round(Math.max(11, Math.min(15, 11 + z * 3)) * this.labelScale);
      g.font = `bold ${size}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`;
      const off = (ct.size === 'L' ? 30 : ct.size === 'M' ? 26 : 22) * z + 8;
      g.lineWidth = 4; g.strokeStyle = 'rgba(10,12,18,0.9)'; g.strokeText(ct.name, p.x, p.y + off);
      g.fillStyle = c.owner === s.player ? '#ffe9a8' : '#f2efe6';
      g.fillText(ct.name, p.x, p.y + off);
      if (z > 0.8) {
        g.font = `${size - 2}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`;
        const info = `${FACTIONS[c.owner]!.name}`;
        g.lineWidth = 3; g.strokeText(info, p.x, p.y + off + 15); g.fillStyle = FACTIONS[c.owner]!.color; g.fillText(info, p.x, p.y + off + 15);
      }
    }
    for (const a of s.armies) {
      const q = armyPos(a);
      const p = this.toScreen(q.x, q.y);
      g.font = `bold ${Math.round(11 * this.labelScale)}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`;
      const t = a.kind === 'transport' ? `粮${Math.round(a.cargo.food)}` : String(Math.round(armyTroops(s, a)));
      g.lineWidth = 3; g.strokeStyle = 'rgba(8,10,14,0.95)'; g.strokeText(t, p.x, p.y - 20 * Math.min(1.2, z + 0.3));
      g.fillStyle = '#fff'; g.fillText(t, p.x, p.y - 20 * Math.min(1.2, z + 0.3));
    }
  }

  private drawCity(g: CanvasRenderingContext2D, s: GameState, id: number, time: number): void {
    const ct = CITIES[id]!;
    const c = s.cities[id]!;
    const f = FACTIONS[c.owner]!;
    const r = ct.size === 'L' ? 26 : ct.size === 'M' ? 21 : 16;
    g.save();
    g.translate(ct.x, ct.y);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(2, r * 0.7, r * 1.1, r * 0.45, 0, 0, 7); g.fill();
    // 城墙
    g.fillStyle = '#6a6458';
    g.strokeStyle = '#1b1710'; g.lineWidth = 2;
    const w = r * 1.5; const hh = r * 1.0;
    g.beginPath(); g.rect(-w / 2, -hh / 2 + 3, w, hh); g.fill(); g.stroke();
    // 垛口
    g.fillStyle = '#857d6c';
    for (let i = 0; i < 5; i++) g.fillRect(-w / 2 + i * (w / 4.4), -hh / 2 - 2, w / 8, 6);
    // 城楼
    g.fillStyle = shade(f.color, -40);
    g.beginPath(); g.moveTo(-w * 0.28, -hh / 2 - 4); g.lineTo(0, -hh / 2 - r * 0.8); g.lineTo(w * 0.28, -hh / 2 - 4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#2a2218'; g.fillRect(-w * 0.08, hh / 2 - r * 0.45 + 3, w * 0.16, r * 0.45);
    // 旗
    g.strokeStyle = '#2a2218'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(w / 2 - 2, -hh / 2); g.lineTo(w / 2 - 2, -hh / 2 - r * 1.1); g.stroke();
    g.fillStyle = f.color;
    const wave = Math.sin(time / 300 + id) * 2;
    g.beginPath(); g.moveTo(w / 2 - 2, -hh / 2 - r * 1.1); g.lineTo(w / 2 + r * 0.7, -hh / 2 - r * 0.9 + wave); g.lineTo(w / 2 - 2, -hh / 2 - r * 0.6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1; g.stroke();
    g.restore();
    if (id === this.selectedCity) {
      g.strokeStyle = '#ffe28a'; g.lineWidth = 3.5;
      g.beginPath(); g.arc(ct.x, ct.y - 2, r + 12 + Math.sin(time / 250) * 1.5, 0, 7); g.stroke();
    } else if (id === this.hoverCity) {
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(ct.x, ct.y - 2, r + 10, 0, 7); g.stroke();
    }
    if (c.lastAttackedDay > s.absDay - 10) {
      g.strokeStyle = 'rgba(255,60,40,0.8)'; g.lineWidth = 3;
      g.beginPath(); g.arc(ct.x, ct.y - 2, r + 18 + (time / 100) % 10, 0, 7); g.stroke();
    }
  }

  private drawArmy(g: CanvasRenderingContext2D, s: GameState, id: number, time: number): void {
    const a = s.armies.find((x) => x.id === id)!;
    const p = armyPos(a);
    const f = FACTIONS[a.faction]!;
    const next = a.path[Math.min(a.seg + 1, a.path.length - 1)]!;
    const ang = Math.atan2(CITIES[next]!.y - p.y, CITIES[next]!.x - p.x);
    g.save();
    g.translate(p.x, p.y);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(0, 9, 13, 5, 0, 0, 7); g.fill();
    g.rotate(ang);
    g.fillStyle = f.color; g.strokeStyle = '#0b0b0b'; g.lineWidth = 2;
    if (a.kind === 'transport') { g.fillRect(-9, -7, 18, 14); g.strokeRect(-9, -7, 18, 14); g.fillStyle = '#0b0b0b'; g.fillRect(-4, -2, 8, 4); } // 运输队：小车
    else { g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -11); g.lineTo(-4, 0); g.lineTo(-8, 11); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fill();
    if (a.id === this.selectedArmy || a.id === this.hoverArmy) {
      g.strokeStyle = '#ffe28a'; g.lineWidth = 3;
      g.beginPath(); g.arc(p.x, p.y, 20 + Math.sin(time / 200) * 2, 0, 7); g.stroke();
    }
    if (a.engaged) {
      g.strokeStyle = '#ff5040'; g.lineWidth = 3;
      g.beginPath(); g.arc(p.x, p.y, 24, 0, 7); g.stroke();
    }
  }
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, v));
  return `rgb(${cl((n >> 16) + amt)},${cl(((n >> 8) & 255) + amt)},${cl((n & 255) + amt)})`;
}
