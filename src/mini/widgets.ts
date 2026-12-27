/** 整屏页（带返回键与竖排标签）、对话框、选择列表。 */
import { C } from './theme';
import { Flow, Layer, Rect, Ui, BtnOpts } from './ui';

export interface SheetOpts {
  title: string;
  onClose: () => void;
  /** 标题栏右侧的自定义控件区域（已避开胶囊按钮） */
  right?: (ui: Ui, r: Rect) => void;
  tabs?: { labels: string[]; cur: number; set: (i: number) => void; badges?: Array<string | undefined> };
  /** 内容：在可滚动区域里排版 */
  body?: (f: Flow, area: Rect) => void;
  /** 完全自绘内容（不滚动） */
  raw?: (ui: Ui, area: Rect) => void;
  scrollId: string;
  /** 底部固定条（如“确定”按钮），高度 footerH */
  footer?: (ui: Ui, r: Rect) => void;
  footerH?: number;
  pad?: number;
}

export const HEADER_H = 48;

export function sheetArea(ui: Ui): Rect {
  const a = ui.area;
  return { x: a.x, y: a.y + HEADER_H + 4, w: a.w, h: a.h - HEADER_H - 4 };
}

export function drawSheet(ui: Ui, o: SheetOpts): void {
  const g = ui.g;
  const gr = g.createLinearGradient(0, 0, 0, ui.H);
  gr.addColorStop(0, '#171d2b'); gr.addColorStop(1, '#0d111a');
  g.fillStyle = gr; g.fillRect(0, 0, ui.W, ui.H);
  const a = ui.area;
  // 标题栏
  ui.fillRect({ x: 0, y: 0, w: ui.W, h: a.y + HEADER_H }, 'rgba(8,10,16,0.55)');
  ui.fillRect({ x: 0, y: a.y + HEADER_H, w: ui.W, h: 1 }, C.line);
  ui.button({ x: a.x, y: a.y + 4, w: 72, h: 40 }, '‹ 返回', () => o.onClose(), { size: 16 });
  const rightEdge = ui.topRight;
  if (o.right) o.right(ui, { x: a.x + 84, y: a.y + 4, w: rightEdge - (a.x + 84), h: 40 });
  const tw = ui.text(o.title, a.x + 88, a.y + 24, { size: 20, bold: true, color: C.gold });
  void tw;
  let area = sheetArea(ui);
  if (o.footer) {
    const fh = o.footerH ?? 56;
    const fr = { x: area.x, y: area.y + area.h - fh, w: area.w, h: fh };
    ui.fillRect({ x: 0, y: fr.y - 4, w: ui.W, h: fh + 4 + ui.safe.b }, 'rgba(8,10,16,0.7)');
    o.footer(ui, fr);
    area = { ...area, h: area.h - fh - 8 };
  }
  if (o.tabs) {
    const rw = 112;
    const rail = { x: area.x, y: area.y, w: rw, h: area.h };
    const n = o.tabs.labels.length;
    const bh = Math.max(34, Math.min(48, (rail.h - (n - 1) * 3) / n));
    const sid = o.scrollId + ':rail';
    if (n * (bh + 3) - 3 > rail.h + 0.5) {
      ui.scroll(sid, rail, (f) => { f.gap = 3; o.tabs!.labels.forEach((l, i) => f.btn(l, () => o.tabs!.set(i), { active: i === o.tabs!.cur, h: bh, badge: o.tabs!.badges?.[i], size: 15 })); });
    } else {
      o.tabs.labels.forEach((l, i) => ui.button({ x: rail.x, y: rail.y + i * (bh + 3), w: rw, h: bh }, l, () => o.tabs!.set(i), { active: i === o.tabs!.cur, badge: o.tabs!.badges?.[i], size: 15 }));
    }
    area = { x: area.x + rw + 10, y: area.y, w: area.w - rw - 10, h: area.h };
  }
  if (o.raw) { o.raw(ui, area); return; }
  if (o.body) ui.scroll(o.scrollId, area, (f) => o.body!(f, area), { pad: o.pad ?? 2 });
}

export function sheetLayer(id: string, build: (ui: Ui) => SheetOpts): Layer {
  return { id, modal: true, opaque: true, draw: (ui) => drawSheet(ui, build(ui)), back: () => { /* 由 onClose 处理 */ return false; } };
}

// ---------------- 对话框 ----------------
export interface DialogBtn { label: string; tap: () => void; o?: BtnOpts }
export interface DialogOpts { title: string; body: (f: Flow) => void; buttons: DialogBtn[]; width?: number; closable?: boolean; onClose?: () => void; maxH?: number }

export function drawDialog(ui: Ui, o: DialogOpts, id: string): void {
  const g = ui.g;
  g.fillStyle = C.scrim; g.fillRect(0, 0, ui.W, ui.H);
  const a = ui.area;
  const w = Math.min(o.width ?? 520, a.w - 24);
  const pad = 16;
  // 量内容高
  ui.dry++;
  const m = new Flow(ui, 0, 0, w - pad * 2); o.body(m);
  ui.dry--;
  const btnH = 46;
  const maxH = Math.min(a.h - 16, o.maxH ?? 9999);
  const headH = 46;
  const footH = o.buttons.length ? btnH + 14 : 0;
  const bodyH = Math.min(m.y + 4, maxH - headH - footH - 14);
  const h = headH + bodyH + footH + 14;
  const r = { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h };
  ui.box(r, '#171d2c', C.goldDim, 14, 1.6);
  ui.text(o.title, r.x + pad, r.y + 24, { size: 19, bold: true, color: C.gold });
  ui.fillRect({ x: r.x + pad, y: r.y + headH - 4, w: r.w - pad * 2, h: 1 }, C.line);
  if (o.closable) ui.button({ x: r.x + r.w - 52, y: r.y + 5, w: 44, h: 36 }, '×', () => { ui.pop(id); o.onClose?.(); }, { size: 22, flat: true });
  const view = { x: r.x + pad, y: r.y + headH, w: r.w - pad * 2, h: bodyH };
  ui.scroll(id + ':body', view, (f) => o.body(f), { pad: 0 });
  if (o.buttons.length) {
    const n = o.buttons.length; const bw = (r.w - pad * 2 - (n - 1) * 8) / n;
    o.buttons.forEach((b, i) => ui.button({ x: r.x + pad + i * (bw + 8), y: r.y + r.h - footH + 2, w: bw, h: btnH }, b.label, b.tap, b.o));
  }
}

export function dialogLayer(id: string, opts: DialogOpts | (() => DialogOpts)): Layer {
  return {
    id, modal: true,
    draw: (ui) => drawDialog(ui, typeof opts === 'function' ? opts() : opts, id),
    back: () => false,
  };
}

// ---------------- 选择列表（代替下拉框） ----------------
export interface PickItem<T> { label: string; sub?: string; value: T; disabled?: boolean; color?: string }
export function pickLayer<T>(id: string, title: string, items: PickItem<T>[], cur: T | undefined, pick: (v: T) => void, close: () => void): Layer {
  return {
    id, modal: true, opaque: false,
    draw: (ui) => {
      ui.g.fillStyle = C.scrim; ui.g.fillRect(0, 0, ui.W, ui.H);
      const a = ui.area;
      const w = Math.min(460, a.w - 24); const h = Math.min(a.h - 16, 56 + items.length * 56 + 70);
      const r = { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h };
      ui.box(r, '#171d2c', C.goldDim, 14, 1.6);
      ui.text(title, r.x + 16, r.y + 26, { size: 19, bold: true, color: C.gold });
      ui.button({ x: r.x + r.w - 56, y: r.y + 6, w: 44, h: 38 }, '×', close, { size: 22, flat: true });
      ui.scroll(id + ':list', { x: r.x + 12, y: r.y + 52, w: r.w - 24, h: r.h - 62 }, (f) => {
        f.gap = 6;
        for (const it of items) {
          f.row(50, (rr) => {
            ui.text(ui.ellipsize(it.label, rr.w - 60, 16), rr.x + 12, rr.y + (it.sub ? 17 : 25), { size: 16, bold: true, color: it.disabled ? '#6b7283' : it.color ?? C.text });
            if (it.sub) ui.text(ui.ellipsize(it.sub, rr.w - 60, 12), rr.x + 12, rr.y + 36, { size: 12, color: C.dim });
            if (it.value === cur) ui.text('✔', rr.x + rr.w - 20, rr.y + 25, { size: 18, color: C.gold, align: 'center' });
          }, it.disabled ? undefined : () => { pick(it.value); }, { sel: it.value === cur });
        }
      });
    },
    back: () => { close(); return true; },
  };
}
