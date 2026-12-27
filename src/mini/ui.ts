/** 小游戏界面工具包：Canvas 即时模式 + 触控手势。
 *  每帧由各层 draw() 重新绘制并登记可点击区域（Hit）；手势（点按/长按/拖动/滚动/双指缩放）在这里归一。 */
import { rrect } from '../ui/gfx';
import { C, FONT, SERIF, TOUCH } from './theme';
import type { Insets, Rect, TouchPoint } from './env';

export type { Rect } from './env';

export interface DragEv { phase: 'start' | 'move' | 'end'; x: number; y: number; dx: number; dy: number }
export interface ScrollState { y: number; vy: number; max: number; view: Rect; contentH: number; dragging: boolean }
export interface Hit {
  r: Rect; clip: Rect | null; key: string;
  tap?: (x: number, y: number) => void; long?: (x: number, y: number) => void; drag?: (e: DragEv) => void;
  pinch?: (factor: number, cx: number, cy: number, dx: number, dy: number) => void;
  scroll?: ScrollState; quiet?: boolean;
}
export interface Layer { id: string; modal: boolean; opaque?: boolean; draw(ui: Ui): void; back?(): boolean }

export interface TextOpts { size?: number; color?: string; bold?: boolean; align?: 'left' | 'center' | 'right'; serif?: boolean; lh?: number; shadow?: boolean; maxLines?: number }
export interface BtnOpts { primary?: boolean; danger?: boolean; disabled?: boolean; active?: boolean; size?: number; long?: () => void; sub?: string; badge?: string; quiet?: boolean; flat?: boolean }

const SLOP = 9;
const LONG_MS = 480;
const inRect = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const inter = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x); const y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
};

interface TouchState { id: number; x0: number; y0: number; x: number; y: number; t0: number; moved: boolean; hit: Hit | null; dragHit: Hit | null; long: boolean; lastT: number; vy: number }
interface PinchState { d: number; cx: number; cy: number }

export class Ui {
  g: CanvasRenderingContext2D;
  W = 0; H = 0; dpr = 1;
  safe: Insets;
  capsule: Rect | null;
  hits: Hit[] = [];
  /** 具名区域：端到端测试按名字点按（每帧重建） */
  marks = new Map<string, Rect>();
  mark(name: string, r: Rect): void { if (!this.dry) this.marks.set(name, r); }
  clips: Rect[] = [];
  dry = 0;
  dirty = true;
  anim = false;
  /** 仅由动画驱动（没有输入）时的最小重绘间隔（毫秒）；战斗设为 0 */
  animInterval = 33;
  private lastRender = 0;
  time = 0;
  layers: Layer[] = [];
  scrolls = new Map<string, ScrollState>();
  toasts: Array<{ text: string; err: boolean; t0: number }> = [];
  popup: { lines: string[]; x: number; y: number; title?: string } | null = null;
  pressKey: string | null = null;
  sound: (name: string) => void = () => {};
  haptic: () => void = () => {};
  private font = '';
  private t: TouchState | null = null;
  private pin: PinchState | null = null;
  private measureCache = new Map<string, number>();
  private wrapCache = new Map<string, string[]>();
  /** 手机上的整体放大：小屏更大的字 */
  fontScale = 1;

  constructor(ctx: CanvasRenderingContext2D, safe: Insets, capsule: Rect | null) {
    this.g = ctx; this.safe = safe; this.capsule = capsule;
  }

  setSize(W: number, H: number, dpr: number, safe: Insets, capsule: Rect | null): void {
    this.W = W; this.H = H; this.dpr = dpr; this.safe = safe; this.capsule = capsule; this.invalidate();
  }
  invalidate(): void { this.dirty = true; }
  /** 内容区（避开刘海、圆角与 Home 条） */
  get area(): Rect { return { x: this.safe.l, y: this.safe.t, w: this.W - this.safe.l - this.safe.r, h: this.H - this.safe.t - this.safe.b }; }
  /** 右上角胶囊按钮占用区域之左的 x 上限，顶栏控件不得越过 */
  get topRight(): number { return this.capsule ? Math.min(this.W - this.safe.r, this.capsule.x - 8) : this.W - this.safe.r; }

  // ---------- 图层 ----------
  push(l: Layer): void { this.layers.push(l); this.pressKey = null; this.t = null; this.invalidate(); }
  pop(id?: string): void {
    if (id) { const i = this.layers.findIndex((l) => l.id === id); if (i >= 0) this.layers.splice(i, 1); } else this.layers.pop();
    this.pressKey = null; this.t = null; this.invalidate();
  }
  has(id: string): boolean { return this.layers.some((l) => l.id === id); }
  top(): Layer | undefined { return this.layers[this.layers.length - 1]; }
  /** 返回键 / 手势：交给最上层处理，返回是否已处理 */
  back(): boolean { const l = this.top(); if (l?.back) return l.back(); return false; }
  /** 剧情对话期间先扣下提示，结束后再依次弹出 */
  hold = false;
  private held: Array<[string, boolean]> = [];
  releaseToasts(): void { this.hold = false; for (const [t, e] of this.held.splice(0).slice(-3)) this.toast(t, e); }
  toast(text: string, err = false): void {
    if (this.hold) { this.held.push([text, err]); return; }
    this.toasts.push({ text, err, t0: this.time });
    while (this.toasts.length > 3) this.toasts.shift();
    this.invalidate();
  }

  // ---------- 帧 ----------
  /** 每个动画帧调用：处理长按、惯性、提示寿命；需要重绘时返回 true 并完成绘制 */
  frame(now: number): boolean {
    this.time = now;
    this.updateGestures(now);
    this.toasts = this.toasts.filter((t) => now - t.t0 < (t.err ? 4200 : 2800));
    if (this.toasts.length) this.anim = true;
    if (!this.dirty && !this.anim) return false;
    if (!this.dirty && now - this.lastRender < this.animInterval) return false;
    this.dirty = false; this.anim = false; this.lastRender = now; this.animInterval = 33;
    this.render();
    return true;
  }

  render(): void {
    const g = this.g;
    this.hits = [];
    this.marks.clear();
    this.clips = [];
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    this.font = '';
    let start = 0;
    for (let i = this.layers.length - 1; i >= 0; i--) if (this.layers[i]!.opaque) { start = i; break; }
    for (let i = start; i < this.layers.length; i++) {
      const l = this.layers[i]!;
      if (l.modal) this.hits.length = 0; // 压在上面的页面挡住下层的点击
      l.draw(this);
    }
    this.drawToasts();
    this.drawPopup();
  }

  private drawToasts(): void {
    const g = this.g;
    let y = this.safe.t + 54;
    const cx = (this.W + this.safe.l - this.safe.r) / 2;
    for (const t of this.toasts) {
      const age = this.time - t.t0;
      const a = Math.min(1, age / 140, (t.err ? 4200 : 2800) - age > 300 ? 1 : ((t.err ? 4200 : 2800) - age) / 300);
      g.globalAlpha = Math.max(0, a);
      this.setFont(15, false);
      const w = Math.min(this.W - this.safe.l - this.safe.r - 40, this.measure(t.text, 15, false) + 36);
      const lines = this.wrap(t.text, w - 28, 15, false);
      const h = lines.length * 22 + 14;
      g.fillStyle = t.err ? 'rgba(96,28,24,0.96)' : 'rgba(20,24,36,0.96)'; rrect(g, cx - w / 2, y, w, h, 10); g.fill();
      g.strokeStyle = t.err ? C.bad : C.goldDim; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = C.text; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((ln, i) => g.fillText(ln, cx, y + 7 + 11 + i * 22));
      y += h + 6;
    }
    g.globalAlpha = 1;
  }

  private drawPopup(): void {
    const p = this.popup; if (!p) return;
    const g = this.g;
    const maxW = Math.min(330, this.W - this.safe.l - this.safe.r - 24);
    const lines: string[] = [];
    for (const l of p.lines) lines.push(...this.wrap(l, maxW - 24, 14, false));
    const h = lines.length * 21 + 20 + (p.title ? 26 : 0);
    let x = p.x + 14; let y = p.y - h - 10;
    if (x + maxW > this.W - this.safe.r - 6) x = p.x - maxW - 14;
    x = Math.max(this.safe.l + 6, Math.min(this.W - this.safe.r - maxW - 6, x));
    if (y < this.safe.t + 6) y = Math.min(this.H - this.safe.b - h - 6, p.y + 18);
    g.fillStyle = 'rgba(14,17,26,0.97)'; rrect(g, x, y, maxW, h, 10); g.fill();
    g.strokeStyle = C.goldDim; g.lineWidth = 1.2; g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'middle';
    let ty = y + 10;
    if (p.title) { this.setFont(15, true); g.fillStyle = C.gold; g.fillText(p.title, x + 12, ty + 11); ty += 26; }
    this.setFont(14, false); g.fillStyle = C.text;
    lines.forEach((ln, i) => g.fillText(ln, x + 12, ty + 10 + i * 21));
  }

  // ---------- 字体与文字 ----------
  resetFont(): void { this.font = ''; }
  private setFont(size: number, bold: boolean, serif = false): void {
    const f = `${bold ? 'bold ' : ''}${size}px ${serif ? SERIF : FONT}`;
    if (f !== this.font) { this.font = f; this.g.font = f; }
  }
  measure(s: string, size: number, bold: boolean, serif = false): number {
    const k = `${size}|${bold ? 1 : 0}|${serif ? 1 : 0}|${s}`;
    let w = this.measureCache.get(k);
    if (w === undefined) {
      this.setFont(size, bold, serif);
      w = this.g.measureText(s).width;
      if (this.measureCache.size > 6000) this.measureCache.clear();
      this.measureCache.set(k, w);
    }
    return w;
  }
  /** 中文逐字断行；连续的英文数字与常见符号保持成词 */
  wrap(text: string, maxW: number, size: number, bold: boolean, serif = false): string[] {
    const key = `${size}|${bold ? 1 : 0}|${serif ? 1 : 0}|${Math.round(maxW)}|${text}`;
    const hit = this.wrapCache.get(key);
    if (hit) return hit;
    const out: string[] = [];
    for (const para of String(text).split('\n')) {
      const toks = para.match(/[A-Za-z0-9_.,%+\-/:~()（）]+|[\s\S]/g) ?? [''];
      let line = '';
      for (const tk of toks) {
        const w = this.measure(line + tk, size, bold, serif);
        if (w > maxW && line) { out.push(line); line = /^\s+$/.test(tk) ? '' : tk; } else line += tk;
      }
      out.push(line);
    }
    if (this.wrapCache.size > 3000) this.wrapCache.clear();
    this.wrapCache.set(key, out);
    return out;
  }
  /** 绘制单行文字；返回宽度 */
  text(s: string, x: number, y: number, o: TextOpts = {}): number {
    const size = Math.round((o.size ?? 15) * this.fontScale);
    if (this.dry) return this.measure(s, size, !!o.bold, !!o.serif);
    const g = this.g;
    this.setFont(size, !!o.bold, !!o.serif);
    g.textAlign = o.align ?? 'left'; g.textBaseline = 'middle';
    if (o.shadow) { g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillText(s, x + 1, y + 1.5); }
    g.fillStyle = o.color ?? C.text;
    g.fillText(s, x, y);
    return this.measure(s, size, !!o.bold, !!o.serif);
  }
  /** 把文字缩到能放进 maxW（最小 minSize），返回实际字号 */
  fit(s: string, maxW: number, size: number, bold = false, minSize = 12): number {
    let z = size;
    while (z > minSize && this.measure(s, z, bold) > maxW) z--;
    return z;
  }
  ellipsize(s: string, maxW: number, size: number, bold = false): string {
    if (this.measure(s, size, bold) <= maxW) return s;
    let t = s;
    while (t.length > 1 && this.measure(t + '…', size, bold) > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  // ---------- 图形 ----------
  fillRect(r: Rect, color: string): void { if (this.dry) return; this.g.fillStyle = color; this.g.fillRect(r.x, r.y, r.w, r.h); }
  box(r: Rect, fill: string | null, line: string | null = null, rad = 8, lw = 1.2): void {
    if (this.dry) return;
    const g = this.g;
    rrect(g, r.x, r.y, r.w, r.h, rad);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); }
  }
  bar(r: Rect, frac: number, color: string, back = 'rgba(0,0,0,0.55)'): void {
    if (this.dry) return;
    const g = this.g;
    g.fillStyle = back; rrect(g, r.x, r.y, r.w, r.h, r.h / 2); g.fill();
    const w = Math.max(0, Math.min(1, frac)) * (r.w - 2);
    if (w > 1) { g.fillStyle = color; rrect(g, r.x + 1, r.y + 1, Math.max(r.h - 2, w), r.h - 2, (r.h - 2) / 2); g.fill(); }
  }

  // ---------- 命中区域 ----------
  addHit(h: Omit<Hit, 'clip'>): Hit | null {
    if (this.dry) return null;
    const clip = this.clips.length ? this.clips[this.clips.length - 1]! : null;
    const r = clip ? inter(h.r, clip) : h.r;
    if (r.w <= 0 || r.h <= 0) return null;
    const hit: Hit = { ...h, clip: clip ? r : null };
    this.hits.push(hit);
    return hit;
  }
  pushClip(r: Rect): void {
    if (this.dry) { this.clips.push(r); return; }
    const g = this.g;
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
    const cur = this.clips.length ? this.clips[this.clips.length - 1]! : null;
    this.clips.push(cur ? inter(cur, r) : r);
  }
  popClip(): void { if (!this.dry) this.g.restore(); this.clips.pop(); }
  get clipRect(): Rect | null { return this.clips.length ? this.clips[this.clips.length - 1]! : null; }
  keyOf(r: Rect, extra = ''): string { return `${Math.round(r.x)}|${Math.round(r.y)}|${Math.round(r.w)}|${Math.round(r.h)}|${extra}`; }
  isPressed(key: string): boolean { return this.pressKey === key; }

  /** 画一个对勾（不依赖字体里有没有 ✔ 字形） */
  check(cx: number, cy: number, s: number, color: string): void {
    if (this.dry) return;
    const g = this.g;
    g.strokeStyle = color; g.lineWidth = Math.max(2, s * 0.22); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - s * 0.55, cy + s * 0.02); g.lineTo(cx - s * 0.12, cy + s * 0.45); g.lineTo(cx + s * 0.6, cy - s * 0.42); g.stroke();
  }

  /** 通用按钮：返回其命中区域 */
  button(r: Rect, label: string, tap: ((x: number, y: number) => void) | null, o: BtnOpts = {}): void {
    if (this.dry) return;
    const g = this.g;
    const key = this.keyOf(r, label);
    const dis = !!o.disabled;
    const down = !dis && this.isPressed(key);
    let fill: string; let line: string;
    if (dis) { fill = '#1b2030'; line = '#2e3547'; }
    else if (o.primary) { fill = down ? C.primaryHi : C.primary; line = C.primaryLine; }
    else if (o.danger) { fill = down ? C.dangerHi : C.danger; line = '#c76a62'; }
    else if (o.active) { fill = down ? C.primaryHi : '#5a4616'; line = C.gold; }
    else { fill = down ? C.btnHi : C.btn; line = C.btnLine; }
    if (o.flat && !down && !o.active && !o.primary && !o.danger) { fill = 'rgba(30,36,52,0.0)'; line = 'rgba(0,0,0,0)'; }
    const rad = Math.min(10, r.h / 2.4);
    rrect(g, r.x, down ? r.y + 1 : r.y, r.w, r.h, rad); g.fillStyle = fill; g.fill();
    g.strokeStyle = line; g.lineWidth = 1.3; g.stroke();
    const size0 = o.size ?? 16;
    const tw = r.w - 14;
    const size = this.fit(label, tw, size0, true, 12);
    this.setFont(size, true);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = dis ? '#6b7283' : o.active ? C.gold : C.text;
    const cy = r.y + r.h / 2 + (down ? 1 : 0) + (o.sub ? -7 : 0);
    g.fillText(label, r.x + r.w / 2, cy);
    if (o.sub) { this.setFont(11, false); g.fillStyle = dis ? '#596073' : C.dim; g.fillText(o.sub, r.x + r.w / 2, cy + 15); }
    if (o.badge) {
      const bw = Math.max(18, this.measure(o.badge, 11, true) + 10);
      g.fillStyle = C.bad; rrect(g, r.x + r.w - bw + 4, r.y - 5, bw, 17, 8.5); g.fill();
      this.setFont(11, true); g.fillStyle = '#fff'; g.fillText(o.badge, r.x + r.w - bw / 2 + 4, r.y + 3.5);
    }
    if (!dis && (tap || o.long)) this.addHit({ r, key, tap: tap ? () => { this.sound('click'); tap(0, 0); } : undefined, long: o.long, quiet: o.quiet });
    else if (dis) this.addHit({ r, key, tap: () => this.sound('err') });
  }

  /** 自定义可点区域（不画外观） */
  hot(r: Rect, tap?: (x: number, y: number) => void, o: { long?: (x: number, y: number) => void; drag?: (e: DragEv) => void; pinch?: Hit['pinch']; quiet?: boolean } = {}): void {
    this.addHit({ r, key: this.keyOf(r, 'hot'), tap, long: o.long, drag: o.drag, pinch: o.pinch, quiet: o.quiet });
  }

  // ---------- 滚动 ----------
  scrollState(id: string): ScrollState {
    let s = this.scrolls.get(id);
    if (!s) { s = { y: 0, vy: 0, max: 0, view: { x: 0, y: 0, w: 0, h: 0 }, contentH: 0, dragging: false }; this.scrolls.set(id, s); }
    return s;
  }
  /** 在 view 区域里放一个可滚动的内容流 */
  scroll(id: string, view: Rect, content: (f: Flow) => void, o: { pad?: number; gap?: number; bar?: boolean } = {}): void {
    const st = this.scrollState(id);
    if (this.dry) { const f = new Flow(this, view.x, view.y, view.w); content(f); return; }
    const pad = o.pad ?? 0;
    st.view = view;
    st.y = Math.max(0, Math.min(st.max, st.y));
    this.pushClip(view);
    this.addHit({ r: view, key: 'scroll:' + id, scroll: st, quiet: true });
    const f = new Flow(this, view.x + pad, view.y + pad - st.y, view.w - pad * 2 - 6);
    if (o.gap !== undefined) f.gap = o.gap;
    content(f);
    st.contentH = f.y - (view.y - st.y) + pad;
    st.max = Math.max(0, st.contentH - view.h);
    this.popClip();
    if (st.y > st.max) st.y = st.max;
    if (st.max > 0 && o.bar !== false) {
      const g = this.g;
      const th = Math.max(28, (view.h / st.contentH) * view.h);
      const ty = view.y + (st.y / st.max) * (view.h - th);
      g.fillStyle = 'rgba(240,214,138,0.38)'; rrect(g, view.x + view.w - 5, ty, 3.5, th, 2); g.fill();
    }
  }
  scrollTo(id: string, y: number): void { const s = this.scrollState(id); s.y = Math.max(0, y); s.vy = 0; this.invalidate(); }

  // ---------- 手势 ----------
  private hitAt(x: number, y: number, pred?: (h: Hit) => boolean): Hit | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i]!;
      if (!inRect(h.clip ?? h.r, x, y) || !inRect(h.r, x, y)) continue;
      if (!pred || pred(h)) return h;
    }
    return null;
  }
  /** 外部（测试/键盘模拟）可直接问某点命中什么 */
  probe(x: number, y: number): Hit | null { return this.hitAt(x, y); }

  touchStart(ts: TouchPoint[], all: TouchPoint[]): void {
    this.invalidate();
    if (all.length >= 2) {
      const a = all[0]!; const b = all[1]!;
      this.pin = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      this.t = null; this.pressKey = null;
      return;
    }
    const p = ts[0]; if (!p) return;
    if (this.popup) { this.popup = null; this.t = null; return; }
    const hit = this.hitAt(p.x, p.y, (h) => !!(h.tap || h.long || h.drag || h.scroll || h.pinch));
    this.t = { id: p.id, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: this.time || 0, moved: false, hit, dragHit: null, long: false, lastT: this.time, vy: 0 };
    this.pressKey = hit && (hit.tap || hit.long) && !hit.quiet ? hit.key : null;
    if (hit?.scroll) { hit.scroll.vy = 0; }
  }

  touchMove(ts: TouchPoint[], all: TouchPoint[]): void {
    this.invalidate();
    if (this.pin && all.length >= 2) {
      const a = all[0]!; const b = all[1]!;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1; const cx = (a.x + b.x) / 2; const cy = (a.y + b.y) / 2;
      const h = this.hitAt(cx, cy, (x) => !!x.pinch);
      if (h?.pinch) h.pinch(d / this.pin.d, cx, cy, cx - this.pin.cx, cy - this.pin.cy);
      this.pin = { d, cx, cy };
      return;
    }
    const t = this.t; if (!t) return;
    const p = ts.find((q) => q.id === t.id) ?? ts[0]; if (!p) return;
    const dxT = p.x - t.x0; const dyT = p.y - t.y0;
    if (!t.moved && Math.hypot(dxT, dyT) > SLOP) {
      t.moved = true; this.pressKey = null;
      t.dragHit = this.hitAt(t.x0, t.y0, (h) => !!(h.scroll || h.drag));
      if (t.dragHit?.drag) t.dragHit.drag({ phase: 'start', x: t.x0, y: t.y0, dx: 0, dy: 0 });
      if (t.dragHit?.scroll) t.dragHit.scroll.dragging = true;
      t.x = t.x0; t.y = t.y0; t.lastT = this.time;
    }
    if (t.moved && t.dragHit) {
      const dx = p.x - t.x; const dy = p.y - t.y;
      if (t.dragHit.scroll) {
        const s = t.dragHit.scroll;
        s.y = Math.max(0, Math.min(s.max, s.y - dy));
        const dt = Math.max(1, this.time - t.lastT);
        t.vy = t.vy * 0.6 + (-dy / dt) * 0.4;
      } else t.dragHit.drag?.({ phase: 'move', x: p.x, y: p.y, dx, dy });
    }
    t.x = p.x; t.y = p.y; t.lastT = this.time;
  }

  touchEnd(ts: TouchPoint[], all: TouchPoint[]): void {
    this.invalidate();
    if (this.pin) { if (all.length < 2) this.pin = null; this.t = null; this.pressKey = null; return; }
    const t = this.t; if (!t) return;
    const p = ts.find((q) => q.id === t.id) ?? ts[0] ?? { x: t.x, y: t.y };
    this.t = null; this.pressKey = null;
    if (t.moved) {
      if (t.dragHit?.scroll) { t.dragHit.scroll.dragging = false; t.dragHit.scroll.vy = Math.abs(t.vy) > 0.05 ? Math.max(-3, Math.min(3, t.vy)) : 0; if (t.dragHit.scroll.vy) this.anim = true; }
      else t.dragHit?.drag?.({ phase: 'end', x: p.x, y: p.y, dx: 0, dy: 0 });
      return;
    }
    if (t.long) return;
    const h = t.hit;
    if (h?.tap && inRect(h.clip ?? h.r, p.x, p.y) && inRect(h.r, p.x, p.y)) h.tap(p.x, p.y);
    else if (h?.drag) { /* 无位移的点按落在拖动区：当作点击落点 */ h.drag({ phase: 'start', x: p.x, y: p.y, dx: 0, dy: 0 }); h.drag({ phase: 'end', x: p.x, y: p.y, dx: 0, dy: 0 }); }
  }

  /** 桌面滚轮（浏览器里调试用）：缩放地图/滚动列表 */
  wheel(x: number, y: number, dy: number): void {
    this.invalidate();
    const h = this.hitAt(x, y, (q) => !!(q.scroll || q.pinch));
    if (h?.scroll) { h.scroll.y = Math.max(0, Math.min(h.scroll.max, h.scroll.y + dy)); } else if (h?.pinch) h.pinch(dy < 0 ? 1.12 : 1 / 1.12, x, y, 0, 0);
  }

  private updateGestures(now: number): void {
    const t = this.t;
    if (t && !t.moved && !t.long && t.hit?.long && now - t.t0 > LONG_MS) {
      t.long = true; this.pressKey = null; this.haptic(); t.hit.long(t.x, t.y); this.invalidate();
    }
    for (const s of this.scrolls.values()) {
      if (!s.dragging && Math.abs(s.vy) > 0.02) {
        s.y = Math.max(0, Math.min(s.max, s.y + s.vy * 16));
        s.vy *= 0.94;
        if (s.y <= 0 || s.y >= s.max) s.vy = 0;
        this.anim = true;
      }
    }
  }
}

// ======================================================================
// Flow：自上而下的排版流。dry 模式只量高度不绘制（用于卡片/分栏先量后画）。
// ======================================================================
export class Flow {
  y: number;
  gap = 8;
  constructor(public ui: Ui, public x: number, y0: number, public w: number) { this.y = y0; }

  /** 当前剪裁区外的内容跳过绘制，只累加高度 */
  /** 已分配的矩形是否完全在剪裁区外 */
  private offr(r: Rect): boolean {
    const c = this.ui.clipRect;
    return !!c && (r.y + r.h < c.y - 4 || r.y > c.y + c.h + 4);
  }
  private offscreen(h: number): boolean {
    const c = this.ui.clipRect;
    return !!c && (this.y + h < c.y - 4 || this.y > c.y + c.h + 4);
  }
  space(n?: number): void { this.y += n ?? this.gap; }
  /** 取一块高度 h 的矩形并下移 */
  alloc(h: number, gap = this.gap): Rect { const r = { x: this.x, y: this.y, w: this.w, h }; this.y += h + gap; return r; }

  text(s: string, o: TextOpts & { gapAfter?: number } = {}): void {
    const ui = this.ui;
    const size = Math.round((o.size ?? 15) * ui.fontScale);
    const lh = o.lh ?? Math.round(size * 1.5);
    const lines = ui.wrap(s, this.w, size, !!o.bold, !!o.serif);
    const shown = o.maxLines ? lines.slice(0, o.maxLines) : lines;
    const h = shown.length * lh;
    if (!ui.dry && !this.offscreen(h)) {
      const ax = o.align === 'center' ? this.x + this.w / 2 : o.align === 'right' ? this.x + this.w : this.x;
      shown.forEach((ln, i) => ui.text(ln, ax, this.y + lh / 2 + i * lh, { ...o, size: o.size }));
    }
    this.y += h + (o.gapAfter ?? 4);
  }
  title(s: string): void { this.text(s, { size: 19, bold: true, color: C.gold, gapAfter: 6 }); }
  section(s: string): void {
    const ui = this.ui;
    if (!ui.dry && !this.offscreen(26)) {
      ui.text(s, this.x, this.y + 13, { size: 16, bold: true, color: C.gold });
      const w = ui.measure(s, 16, true);
      ui.fillRect({ x: this.x + w + 8, y: this.y + 13, w: Math.max(0, this.w - w - 8), h: 1 }, C.line);
    }
    this.y += 30;
  }
  dim(s: string, size = 13): void { this.text(s, { size, color: C.dim, gapAfter: 6 }); }

  kv(rows: Array<[string, string, string?]>, cols = 1): void {
    const ui = this.ui;
    const cw = this.w / cols;
    const rh = 26;
    const n = Math.ceil(rows.length / cols);
    if (!ui.dry && !this.offscreen(n * rh)) {
      rows.forEach(([k, v, color], i) => {
        const cx = this.x + (i % cols) * cw; const cy = this.y + Math.floor(i / cols) * rh + rh / 2;
        ui.text(k, cx, cy, { size: 14, color: C.dim });
        const vsz = ui.fit(v, cw - ui.measure(k, 14, false) - 18, 15, false, 11);
        ui.text(v, cx + cw - 8, cy, { size: vsz, color: color ?? C.text, align: 'right' });
      });
    }
    this.y += n * rh + 4;
  }
  bar(frac: number, color = C.good, h = 8): void {
    const r = this.alloc(h, 6);
    if (!this.ui.dry && !this.offr(r)) this.ui.bar(r, frac, color);
  }
  /** 带标签与数值的属性条 */
  stat(label: string, v: number, max: number, color = C.good): void {
    const ui = this.ui;
    if (!ui.dry && !this.offscreen(22)) {
      ui.text(label, this.x, this.y + 11, { size: 14, color: C.dim });
      ui.bar({ x: this.x + 44, y: this.y + 6, w: this.w - 44 - 44, h: 10 }, v / max, color);
      ui.text(String(Math.round(v)), this.x + this.w, this.y + 11, { size: 14, align: 'right' });
    }
    this.y += 24;
  }

  btn(label: string, tap: (() => void) | null, o: BtnOpts & { h?: number } = {}): void {
    const r = this.alloc(o.h ?? TOUCH);
    if (!this.ui.dry && !this.offr(r)) this.ui.button(r, label, tap, o);
  }
  /** 一排等宽按钮；放不下时折行（每个至少 minW 宽） */
  btns(items: Array<{ label: string; tap: (() => void) | null; o?: BtnOpts }>, o: { h?: number; minW?: number; maxW?: number } = {}): void {
    const h = o.h ?? TOUCH; const minW = o.minW ?? 92;
    const per = Math.max(1, Math.min(items.length, Math.floor((this.w + 8) / (minW + 8))));
    const bw = Math.min(o.maxW ?? 9999, (this.w - (per - 1) * 8) / per);
    const rows = Math.ceil(items.length / per);
    for (let r = 0; r < rows; r++) {
      const y = this.y;
      if (!this.ui.dry && !this.offscreen(h)) {
        for (let i = 0; i < per; i++) {
          const it = items[r * per + i]; if (!it) break;
          this.ui.button({ x: this.x + i * (bw + 8), y, w: bw, h }, it.label, it.tap, it.o);
        }
      }
      this.y += h + 8;
    }
  }

  /** 分栏：weights 为各栏宽度比例；各栏先量后画，行高取最高者 */
  cols(weights: number[], cells: Array<(f: Flow) => void>, gap = 10): void {
    const total = weights.reduce((a, b) => a + b, 0);
    const avail = this.w - gap * (weights.length - 1);
    const ws = weights.map((x) => (x / total) * avail);
    let hmax = 0;
    this.ui.dry++;
    let x = this.x;
    cells.forEach((fn, i) => { const f = new Flow(this.ui, x, this.y, ws[i]!); f.gap = this.gap; fn(f); hmax = Math.max(hmax, f.y - this.y); x += ws[i]! + gap; });
    this.ui.dry--;
    if (!this.ui.dry && !this.offscreen(hmax)) {
      x = this.x;
      cells.forEach((fn, i) => { const f = new Flow(this.ui, x, this.y, ws[i]!); f.gap = this.gap; fn(f); x += ws[i]! + gap; });
    }
    this.y += hmax;
  }

  /** 卡片：带底色边框，内部再开一个 Flow */
  card(inner: (f: Flow) => void, o: { pad?: number; fill?: string; line?: string; tap?: () => void; long?: () => void; sel?: boolean } = {}): void {
    const pad = o.pad ?? 10;
    const ui = this.ui;
    ui.dry++;
    const m = new Flow(ui, this.x + pad, this.y + pad, this.w - pad * 2); m.gap = this.gap - 2; inner(m);
    ui.dry--;
    const h = Math.max(28, m.y - this.y + pad - 4);
    const r = { x: this.x, y: this.y, w: this.w, h };
    if (!ui.dry && !this.offscreen(h)) {
      const key = ui.keyOf(r, 'card');
      const down = (o.tap || o.long) && ui.isPressed(key);
      ui.box(r, down ? C.cardHi : o.fill ?? C.card, o.sel ? C.gold : o.line ?? C.lineSoft, 10, o.sel ? 2 : 1.2);
      if (o.tap || o.long) ui.addHit({ r, key, tap: o.tap ? () => { ui.sound('click'); o.tap!(); } : undefined, long: o.long });
      const f = new Flow(ui, this.x + pad, this.y + pad, this.w - pad * 2); f.gap = this.gap - 2; inner(f);
    }
    this.y += h + this.gap;
  }

  /** 固定高度的自定义行：draw 在其矩形内绘制，可附点按/长按 */
  row(h: number, draw: (r: Rect, down: boolean) => void, tap?: () => void, o: { long?: () => void; fill?: string | null; sel?: boolean } = {}): void {
    const r = this.alloc(h, 6);
    if (this.ui.dry || this.offr(r)) return;
    const key = this.ui.keyOf(r, 'row');
    const down = !!(tap || o.long) && this.ui.isPressed(key);
    if (o.fill !== null) this.ui.box(r, down ? C.cardHi : o.fill ?? C.card, o.sel ? C.gold : C.lineSoft, 10, o.sel ? 2 : 1.2);
    // 先登记整行的点击，再绘制内容：行内的按钮登记在后，优先响应
    if (tap || o.long) this.ui.addHit({ r, key, tap: tap ? () => { this.ui.sound('click'); tap(); } : undefined, long: o.long });
    draw(r, down);
  }

  /** 数值滑块：拖动条 + 左右微调按钮 + 快捷比例 */
  stepper(label: string, value: number, min: number, max: number, step: number, set: (v: number) => void, o: { quick?: boolean; fmt?: (v: number) => string; hint?: string } = {}): void {
    const ui = this.ui;
    const fmtv = o.fmt ?? ((v: number) => String(Math.round(v)));
    const h = o.quick === false ? 76 : 120;
    const r = this.alloc(h, 8);
    if (ui.dry || this.offr(r)) return;
    ui.text(label, r.x, r.y + 12, { size: 15, color: C.dim });
    ui.text(fmtv(value), r.x + r.w, r.y + 12, { size: 18, bold: true, color: C.gold, align: 'right' });
    if (o.hint) ui.text(o.hint, r.x + r.w / 2, r.y + 12, { size: 12, color: C.dim, align: 'center' });
    const by = r.y + 26;
    const bw = 44;
    const clampv = (v: number) => Math.max(min, Math.min(max, Math.round(v / step) * step));
    ui.button({ x: r.x, y: by, w: bw, h: 40 }, '−', () => set(clampv(value - step)), { size: 22 });
    ui.button({ x: r.x + r.w - bw, y: by, w: bw, h: 40 }, '＋', () => set(clampv(value + step)), { size: 22 });
    const tr = { x: r.x + bw + 14, y: by + 14, w: r.w - (bw + 14) * 2, h: 12 };
    const frac = max > min ? (value - min) / (max - min) : 0;
    ui.bar(tr, frac, C.goldDim);
    const tx = tr.x + frac * tr.w;
    const g = ui.g; g.fillStyle = C.gold; g.beginPath(); g.arc(tx, tr.y + 6, 12, 0, 7); g.fill(); g.strokeStyle = '#2a1a05'; g.lineWidth = 2; g.stroke();
    const hit = (e: DragEv) => set(clampv(min + Math.max(0, Math.min(1, (e.x - tr.x) / tr.w)) * (max - min)));
    ui.hot({ x: tr.x - 14, y: by, w: tr.w + 28, h: 40 }, undefined, { drag: hit, quiet: true });
    if (o.quick !== false) {
      const qs: Array<[string, number]> = [['0', 0], ['¼', 0.25], ['½', 0.5], ['¾', 0.75], ['全部', 1]];
      const qw = (r.w - 4 * 6) / 5;
      qs.forEach(([l, k], i) => ui.button({ x: r.x + i * (qw + 6), y: by + 48, w: qw, h: 38 }, l, () => set(clampv(min + (max - min) * k)), { size: 14 }));
    }
  }

  /** 开关行 */
  toggle(label: string, on: boolean, set: (v: boolean) => void, hint?: string): void {
    const ui = this.ui;
    const h = hint ? 56 : 46;
    this.row(h, (r) => {
      ui.text(label, r.x + 12, r.y + (hint ? 18 : h / 2), { size: 16 });
      if (hint) ui.text(ui.ellipsize(hint, r.w - 90, 12), r.x + 12, r.y + 38, { size: 12, color: C.dim });
      const sw = { x: r.x + r.w - 62, y: r.y + h / 2 - 15, w: 50, h: 30 };
      ui.box(sw, on ? '#3d7a50' : '#3a3f4d', on ? C.good : C.btnLine, 15);
      const g = ui.g; g.fillStyle = '#f4efe0'; g.beginPath(); g.arc(sw.x + (on ? 35 : 15), sw.y + 15, 11, 0, 7); g.fill();
    }, () => set(!on));
  }
  /** 分段选择：每项等宽 */
  segment(label: string | null, items: string[], cur: number, set: (i: number) => void): void {
    if (label) this.text(label, { size: 14, color: C.dim, gapAfter: 4 });
    this.btns(items.map((t, i) => ({ label: t, tap: () => set(i), o: { active: i === cur } })), { minW: 70, h: 42 });
  }
}
