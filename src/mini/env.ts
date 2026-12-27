/** 微信小游戏运行环境的适配层：把 wx.* 收拢成一个 Env，其余界面代码只依赖它。
 *  测试时由 wxshim.ts 在浏览器里提供同样形状的 `wx` 全局对象，所以这里的代码在浏览器里也会真跑一遍。 */
import type { KV } from '../core/save';
import { patchContext } from './polyfill';

declare const wx: any;

export interface Rect { x: number; y: number; w: number; h: number }
export interface Insets { l: number; t: number; r: number; b: number }
export interface TouchPoint { id: number; x: number; y: number }
export interface TouchHandlers { start(ts: TouchPoint[], all: TouchPoint[]): void; move(ts: TouchPoint[], all: TouchPoint[]): void; end(ts: TouchPoint[], all: TouchPoint[]): void }

export interface Env {
  /** 窗口逻辑尺寸、最大像素比 */
  W: number; H: number; pixelRatio: number;
  safe: Insets;
  capsule: Rect | null;
  canvas: HTMLCanvasElement;
  kv: KV;
  createCanvas(w: number, h: number): HTMLCanvasElement;
  createImage(): any;
  loadSubpackage(name: string): Promise<boolean>;
  audioFactory(): AudioContext;
  setClipboard(text: string): Promise<boolean>;
  getClipboard(): Promise<string | null>;
  chooseTextFile(): Promise<string | null>;
  shareTextFile(name: string, text: string): Promise<boolean>;
  vibrate(): void;
  onShow(cb: () => void): void;
  onHide(cb: () => void): void;
  onResize(cb: () => void): void;
  refresh(): void;
  setKeepScreenOn(): void;
  info: { platform: string; model: string; system: string; sdk: string; benchmark: number };
}

const MIN_MARGIN = 6;

export function makeEnv(touch: TouchHandlers): Env {
  const first = wx.createCanvas();
  const canvasObj = first;
  const decorate = (c: any) => {
    const orig = c.getContext.bind(c);
    let ctx: any = null;
    c.getContext = (t: string, o?: unknown) => (ctx ??= patchContext(orig(t, o)));
    return c;
  };
  decorate(canvasObj);
  const env: Env = {
    W: 0, H: 0, pixelRatio: 1, safe: { l: 0, t: 0, r: 0, b: 0 }, capsule: null,
    canvas: canvasObj,
    kv: {
      getItem: (k) => { try { const v = wx.getStorageSync(k); return v === '' || v === undefined || v === null ? null : String(v); } catch { return null; } },
      setItem: (k, v) => { wx.setStorageSync(k, v); },
      removeItem: (k) => { try { wx.removeStorageSync(k); } catch { /* 忽略 */ } },
    },
    createCanvas(w, h) { const c = decorate(wx.createCanvas()); c.width = w; c.height = h; return c; },
    createImage: () => wx.createImage(),
    loadSubpackage: (name) => new Promise((resolve) => {
      if (typeof wx.loadSubpackage !== 'function') { resolve(true); return; }
      try { wx.loadSubpackage({ name, success: () => resolve(true), fail: () => resolve(false) }); } catch { resolve(false); }
    }),
    audioFactory: () => (typeof wx.createWebAudioContext === 'function' ? wx.createWebAudioContext() : new (globalThis as any).AudioContext()),
    setClipboard: (text) => new Promise((resolve) => { try { wx.setClipboardData({ data: text, success: () => resolve(true), fail: () => resolve(false) }); } catch { resolve(false); } }),
    getClipboard: () => new Promise((resolve) => { try { wx.getClipboardData({ success: (r: any) => resolve(typeof r?.data === 'string' ? r.data : null), fail: () => resolve(null) }); } catch { resolve(null); } }),
    chooseTextFile: () => new Promise((resolve) => {
      if (typeof wx.chooseMessageFile !== 'function') { resolve(null); return; }
      try {
        wx.chooseMessageFile({
          count: 1, type: 'file', extension: ['json', 'txt'],
          success: (r: any) => {
            const f = r?.tempFiles?.[0];
            if (!f) { resolve(null); return; }
            try { resolve(String(wx.getFileSystemManager().readFileSync(f.path, 'utf8'))); } catch { resolve(null); }
          },
          fail: () => resolve(null),
        });
      } catch { resolve(null); }
    }),
    shareTextFile: (name, text) => new Promise((resolve) => {
      try {
        if (typeof wx.shareFileMessage !== 'function') { resolve(false); return; }
        const path = `${wx.env.USER_DATA_PATH}/${name}`;
        wx.getFileSystemManager().writeFileSync(path, text, 'utf8');
        wx.shareFileMessage({ filePath: path, fileName: name, success: () => resolve(true), fail: () => resolve(false) });
      } catch { resolve(false); }
    }),
    vibrate: () => { try { wx.vibrateShort?.({ type: 'light' }); } catch { /* 忽略 */ } },
    onShow: (cb) => wx.onShow?.(cb),
    onHide: (cb) => wx.onHide?.(cb),
    onResize: (cb) => wx.onWindowResize?.(cb),
    refresh() { measure(env); },
    setKeepScreenOn: () => { try { wx.setKeepScreenOn?.({ keepScreenOn: true }); } catch { /* 忽略 */ } },
    info: { platform: '', model: '', system: '', sdk: '', benchmark: 0 },
  };
  measure(env);
  const toPts = (list: any[]): TouchPoint[] => Array.from(list ?? []).map((t: any) => ({ id: t.identifier ?? 0, x: t.clientX ?? t.pageX ?? 0, y: t.clientY ?? t.pageY ?? 0 }));
  wx.onTouchStart((e: any) => touch.start(toPts(e.changedTouches), toPts(e.touches)));
  wx.onTouchMove((e: any) => touch.move(toPts(e.changedTouches), toPts(e.touches)));
  wx.onTouchEnd((e: any) => touch.end(toPts(e.changedTouches), toPts(e.touches)));
  wx.onTouchCancel((e: any) => touch.end(toPts(e.changedTouches), toPts(e.touches)));
  return env;
}

function measure(env: Env): void {
  const si = wx.getSystemInfoSync();
  let W = si.windowWidth; let H = si.windowHeight;
  // 横屏游戏：保证宽 > 高（个别机型在旋转瞬间会报反）
  if (H > W) { const t = W; W = H; H = t; }
  env.W = W; env.H = H; env.pixelRatio = si.pixelRatio || 1;
  const sa = si.safeArea;
  const ins: Insets = { l: 0, t: 0, r: 0, b: 0 };
  if (sa && sa.width > 0) {
    ins.l = Math.max(0, sa.left); ins.t = Math.max(0, sa.top); ins.r = Math.max(0, W - sa.right); ins.b = Math.max(0, H - sa.bottom);
  }
  env.safe = { l: Math.max(MIN_MARGIN, ins.l), t: Math.max(MIN_MARGIN, ins.t), r: Math.max(MIN_MARGIN, ins.r), b: Math.max(MIN_MARGIN, ins.b) };
  try {
    const m = wx.getMenuButtonBoundingClientRect?.();
    env.capsule = m && m.width > 0 ? { x: m.left, y: m.top, w: m.width, h: m.height } : null;
  } catch { env.capsule = null; }
  env.info = { platform: si.platform ?? '', model: si.model ?? '', system: si.system ?? '', sdk: si.SDKVersion ?? '', benchmark: si.benchmarkLevel ?? 0 };
}
