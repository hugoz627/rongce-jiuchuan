import { describe, expect, it } from 'vitest';
import { Ui, Flow } from '../src/mini/ui';
import { Path2DShim, patchContext } from '../src/mini/polyfill';

/** 记录调用的假 2D 上下文：measureText 按“全角字宽 = 字号”估算 */
function fakeCtx(): CanvasRenderingContext2D & { calls: string[] } {
  const calls: string[] = [];
  const base: Record<string, unknown> = { font: '15px x', calls };
  const g = new Proxy(base, {
    get(t, k: string) {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: [...s].length * Number(/(\d+)px/.exec(String(t.font))?.[1] ?? 15) * (/^[\x20-\x7e]+$/.test(s) ? 0.55 : 1) });
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...a: unknown[]) => { calls.push(`${k}(${a.map((x) => (typeof x === 'number' ? Math.round(x) : '')).join(',')})`); };
    },
    set(t, k: string, v) { t[k] = v; return true; },
  });
  return g as unknown as CanvasRenderingContext2D & { calls: string[] };
}
const mk = () => { const ui = new Ui(fakeCtx(), { l: 10, t: 0, r: 10, b: 10 }, { x: 700, y: 6, w: 87, h: 32 }); ui.setSize(800, 390, 2, { l: 10, t: 0, r: 10, b: 10 }, { x: 700, y: 6, w: 87, h: 32 }); return ui; };
const pt = (id: number, x: number, y: number) => ({ id, x, y });

describe('小游戏界面工具包', () => {
  it('中文逐字断行，英文数字成词不被拆开', () => {
    const ui = mk();
    const lines = ui.wrap('开发农业提升收获，花费 1200 金', 15 * 8, 15, false);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.length > 0)).toBe(true);
    expect(lines.join('')).toContain('1200');
    expect(lines.some((l) => /12$/.test(l) && !/1200/.test(l))).toBe(false);
  });

  it('Flow：卡片先量后画，高度随内容增长；试算（dry）不登记点击区域', () => {
    const ui = mk();
    ui.hits = [];
    const f = new Flow(ui, 0, 0, 300);
    f.card((c) => { c.text('甲'); c.btn('按钮', () => {}); });
    const h1 = f.y;
    const f2 = new Flow(ui, 0, 0, 300);
    f2.card((c) => { c.text('甲'); c.text('乙'.repeat(60)); c.btn('按钮', () => {}); });
    expect(f2.y).toBeGreaterThan(h1 + 20);
    ui.hits = [];
    ui.dry++; const f3 = new Flow(ui, 0, 0, 300); f3.btn('x', () => {}); ui.dry--;
    expect(ui.hits.length).toBe(0);
  });

  it('点按：命中按钮触发 tap；按下后移出则不触发；按钮最小高度 44', () => {
    const ui = mk(); let n = 0;
    ui.frame(16);
    ui.hits = [];
    const f = new Flow(ui, 20, 20, 200); f.btn('开始', () => n++);
    ui.touchStart([pt(1, 60, 40)], [pt(1, 60, 40)]);
    ui.touchEnd([pt(1, 60, 40)], []);
    expect(n).toBe(1);
    ui.touchStart([pt(1, 60, 40)], [pt(1, 60, 40)]);
    ui.touchEnd([pt(1, 400, 300)], []);
    expect(n).toBe(1);
    const h = ui.hits[0]!;
    expect(h.r.h).toBeGreaterThanOrEqual(44);
  });

  it('滚动区：拖动改变滚动位置并限幅；内容里的按钮在拖动时不会被误触', () => {
    const ui = mk(); let taps = 0;
    ui.frame(16);
    const draw = () => { ui.hits = []; ui.scroll('s', { x: 0, y: 0, w: 300, h: 200 }, (f) => { for (let i = 0; i < 20; i++) f.btn('项' + i, () => taps++); }); };
    draw(); draw();
    const st = ui.scrollState('s');
    expect(st.max).toBeGreaterThan(500);
    ui.touchStart([pt(1, 50, 100)], [pt(1, 50, 100)]);
    ui.touchMove([pt(1, 50, 60)], [pt(1, 50, 60)]);
    ui.touchMove([pt(1, 50, 20)], [pt(1, 50, 20)]);
    ui.touchEnd([pt(1, 50, 20)], []);
    expect(st.y).toBeGreaterThan(70);
    expect(taps).toBe(0);
    st.y = 99999; draw();
    expect(st.y).toBeLessThanOrEqual(st.max);
  });

  it('滚动区里被可视区下缘截断一半的行与按钮仍会绘制并响应（回归：曾因“先占位再判屏外”被整行跳过）', () => {
    const ui = mk(); const drawn: number[] = [];
    ui.frame(16); ui.hits = [];
    ui.scroll('s2', { x: 0, y: 0, w: 300, h: 200 }, (f) => {
      for (let i = 0; i < 6; i++) f.row(60, (r) => { drawn.push(Math.round(r.y)); }, () => {});
      f.btn('底部按钮', () => {});
    });
    expect(drawn.length).toBeGreaterThanOrEqual(4); // 行 0..3：第 4 行（y=198）刚好露出一条边，也要画
    expect(ui.hits.some((h) => h.key.endsWith('|row') && h.r.y > 150)).toBe(true);
    const tall: number[] = [];
    ui.hits = [];
    ui.scroll('s3', { x: 0, y: 0, w: 300, h: 200 }, (f) => { f.row(400, (r) => { tall.push(r.h); }, undefined, { fill: null }); });
    expect(tall).toEqual([400]); // 比可视区还高的一整块，从顶部开始可见，必须绘制
  });

  it('长按触发 long 而不触发 tap；双指张合调用 pinch', () => {
    const ui = mk(); const log: string[] = [];
    ui.frame(0);
    ui.hits = [];
    ui.hot({ x: 0, y: 0, w: 400, h: 300 }, () => log.push('tap'), { long: () => log.push('long'), pinch: (f) => log.push('pinch' + (f > 1 ? '+' : '-')) });
    ui.touchStart([pt(1, 100, 100)], [pt(1, 100, 100)]);
    ui.frame(700);
    ui.touchEnd([pt(1, 100, 100)], []);
    expect(log).toEqual(['long']);
    ui.hits = [];
    ui.hot({ x: 0, y: 0, w: 400, h: 300 }, () => log.push('tap'), { long: () => log.push('long'), pinch: (f) => log.push('pinch' + (f > 1 ? '+' : '-')) });
    ui.touchStart([pt(1, 100, 100)], [pt(1, 100, 100)]);
    ui.touchStart([pt(2, 160, 100)], [pt(1, 100, 100), pt(2, 160, 100)]);
    ui.touchMove([pt(2, 220, 100)], [pt(1, 100, 100), pt(2, 220, 100)]);
    expect(log).toEqual(['long', 'pinch+']);
    ui.touchEnd([pt(2, 220, 100)], [pt(1, 100, 100)]);
    ui.touchEnd([pt(1, 100, 100)], []);
  });

  it('说明气泡打开时，下一次点按只用来收起它', () => {
    const ui = mk(); let n = 0;
    ui.frame(0); ui.hits = [];
    ui.hot({ x: 0, y: 0, w: 400, h: 300 }, () => n++);
    ui.popup = { lines: ['x'], x: 10, y: 10 };
    ui.touchStart([pt(1, 100, 100)], [pt(1, 100, 100)]);
    ui.touchEnd([pt(1, 100, 100)], []);
    expect(ui.popup).toBeNull();
    expect(n).toBe(0);
  });

  it('胶囊按钮占用区：topRight 在胶囊左侧', () => {
    const ui = mk();
    expect(ui.topRight).toBeLessThanOrEqual(700 - 8);
  });
});

describe('画布补丁', () => {
  it('Path2D 垫片：记录路径并在 fill 时回放', () => {
    const calls: string[] = [];
    const g: Record<string, unknown> = {
      beginPath: () => calls.push('begin'), moveTo: () => calls.push('move'), lineTo: () => calls.push('line'), closePath: () => calls.push('close'),
      fill: (...a: unknown[]) => calls.push('fill:' + a.length), stroke: () => {}, clip: () => {},
    };
    (globalThis as { Path2D?: unknown }).Path2D = Path2DShim;
    patchContext(g);
    const p = new Path2DShim(); p.moveTo(0, 0); p.lineTo(5, 5); p.closePath();
    (g.fill as (p: unknown, r?: string) => void)(p, 'evenodd');
    expect(calls).toEqual(['begin', 'move', 'line', 'close', 'fill:1']);
    delete (globalThis as { Path2D?: unknown }).Path2D;
  });
  it('缺 ellipse / roundRect 时补齐', () => {
    const g: Record<string, unknown> = { save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, arc() {}, moveTo() {}, arcTo() {}, closePath() {}, fill() {}, stroke() {}, clip() {} };
    patchContext(g);
    expect(typeof g.ellipse).toBe('function');
    expect(typeof g.roundRect).toBe('function');
    (g.ellipse as (...a: number[]) => void)(1, 1, 2, 3, 0, 0, 6);
  });
});
