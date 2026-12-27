/** 小游戏运行环境里可能缺的画布与语言特性的补丁。只在缺失时才安装。 */

type Op = [string, unknown[]];

/** 最小可用的 Path2D：记录路径指令，在 fill/stroke/clip 时回放到上下文 */
export class Path2DShim {
  ops: Op[] = [];
  moveTo(...a: unknown[]): void { this.ops.push(['moveTo', a]); }
  lineTo(...a: unknown[]): void { this.ops.push(['lineTo', a]); }
  quadraticCurveTo(...a: unknown[]): void { this.ops.push(['quadraticCurveTo', a]); }
  bezierCurveTo(...a: unknown[]): void { this.ops.push(['bezierCurveTo', a]); }
  arc(...a: unknown[]): void { this.ops.push(['arc', a]); }
  arcTo(...a: unknown[]): void { this.ops.push(['arcTo', a]); }
  ellipse(...a: unknown[]): void { this.ops.push(['ellipse', a]); }
  rect(...a: unknown[]): void { this.ops.push(['rect', a]); }
  closePath(): void { this.ops.push(['closePath', []]); }
  addPath(p: Path2DShim): void { this.ops.push(...p.ops); }
}

function replay(g: any, p: Path2DShim): void {
  g.beginPath();
  for (const [m, a] of p.ops) g[m](...a);
}

/** 让上下文补齐 ellipse / roundRect，并让 fill/stroke/clip 接受 Path2D（若平台没有原生 Path2D） */
export function patchContext(g: any): any {
  if (!g || g.__patched) return g;
  g.__patched = true;
  if (typeof g.ellipse !== 'function') {
    g.ellipse = function (x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw?: boolean) {
      this.save(); this.translate(x, y); this.rotate(rot); this.scale(rx, ry || 1e-6); this.arc(0, 0, 1, a0, a1, !!ccw); this.restore();
    };
  }
  if (typeof g.roundRect !== 'function') {
    g.roundRect = function (x: number, y: number, w: number, h: number, r: number) {
      const k = Math.max(0, Math.min(Array.isArray(r) ? r[0] : r, w / 2, h / 2));
      this.moveTo(x + k, y); this.arcTo(x + w, y, x + w, y + h, k); this.arcTo(x + w, y + h, x, y + h, k); this.arcTo(x, y + h, x, y, k); this.arcTo(x, y, x + w, y, k); this.closePath();
    };
  }
  if ((globalThis as any).Path2D === Path2DShim || typeof (globalThis as any).Path2D === 'undefined') {
    for (const name of ['fill', 'stroke', 'clip'] as const) {
      const orig = g[name].bind(g);
      g[name] = (...args: unknown[]) => {
        const p = args[0];
        if (p instanceof Path2DShim) { replay(g, p); orig(...args.slice(1)); } else orig(...args);
      };
    }
  }
  return g;
}

export function installGlobals(): void {
  const gt = globalThis as any;
  if (typeof gt.Path2D === 'undefined') gt.Path2D = Path2DShim;
  // 部分 JS 引擎的 toLocaleString 不带 zh-CN 千分位
  try {
    if ((1234567).toLocaleString('zh-CN') !== '1,234,567') {
      const orig = Number.prototype.toLocaleString;
      Number.prototype.toLocaleString = function (this: number, ...a: any[]) {
        if (a[0] === 'zh-CN' && (a[1] === undefined || Object.keys(a[1]).length === 0)) {
          const neg = this < 0; const s = String(Math.round(Math.abs(this)));
          return (neg ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        }
        return orig.apply(this, a as any);
      };
    }
  } catch { /* 忽略 */ }
  if (!gt.performance) gt.performance = { now: () => Date.now() };
  if (typeof (Array.prototype as any).at !== 'function') {
    Object.defineProperty(Array.prototype, 'at', { value: function (this: unknown[], i: number) { return this[i < 0 ? this.length + i : i]; }, writable: true, configurable: true });
  }
  if (typeof (String.prototype as any).replaceAll !== 'function') {
    Object.defineProperty(String.prototype, 'replaceAll', { value: function (this: string, a: any, b: any) { return typeof a === 'string' ? this.split(a).join(b) : this.replace(a, b); }, writable: true, configurable: true });
  }
  if (typeof (Object as any).hasOwn !== 'function') (Object as any).hasOwn = (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k);
  if (typeof gt.structuredClone !== 'function') gt.structuredClone = (o: unknown) => JSON.parse(JSON.stringify(o));
}
