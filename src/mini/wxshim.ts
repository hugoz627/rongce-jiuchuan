/** 浏览器里的 `wx` 模拟层：只用于端到端测试、截图与桌面调试，不进入微信包。
 *  形状尽量贴近真机：第一块 createCanvas 是屏幕画布，之后是离屏画布；存储有 1MB/10MB 上限；
 *  缺失的画布特性（roundRect、getTransform、Path2D、filter）默认删掉（strict），逼着适配代码走兜底。
 *  查询参数：?inset=l,t,r,b  ?capsule=1  ?overlay=1  ?strict=0  ?dpr=3  ?nosub=1（分包加载失败）  ?nowebp=1（图片解码失败）。 */

type Json = Record<string, unknown>;

export interface WxLog {
  subpackages: string[]; vibrate: number; clipboard: string | null; shared: Array<{ name: string; size: number }>;
  files: Record<string, string>; chosen: string[]; calls: Record<string, number>;
}

export function installWxShim(): WxLog {
  const q = new URLSearchParams(location.search);
  const strict = q.get('strict') !== '0';
  const log: WxLog = { subpackages: [], vibrate: 0, clipboard: null, shared: [], files: {}, chosen: [], calls: {} };
  const count = (n: string) => { log.calls[n] = (log.calls[n] ?? 0) + 1; };
  (window as any).__wxlog = log;

  if (strict) {
    const P = CanvasRenderingContext2D.prototype as any;
    delete P.roundRect; delete P.getTransform; delete (window as any).Path2D;
    Object.defineProperty(P, 'filter', { configurable: true, get: () => 'none', set: () => { /* 小游戏画布没有 filter */ } });
  }

  const main = document.getElementById('wx-main') as HTMLCanvasElement;
  let canvasCount = 0;
  const [il, it, ir, ib] = (q.get('inset') ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number];
  const store = {
    get(k: string): string | null { return localStorage.getItem('wx:' + k); },
    set(k: string, v: string): void {
      if (v.length > 1024 * 1024) throw new Error('setStorageSync:fail the data is too large (>1MB)');
      let total = v.length;
      for (let i = 0; i < localStorage.length; i++) { const kk = localStorage.key(i)!; if (kk.startsWith('wx:') && kk !== 'wx:' + k) total += localStorage.getItem(kk)!.length; }
      if (total > 10 * 1024 * 1024) throw new Error('setStorageSync:fail exceed storage limit (10MB)');
      localStorage.setItem('wx:' + k, v);
    },
  };

  const touchHandlers: Record<string, Array<(e: any) => void>> = { start: [], move: [], end: [], cancel: [] };
  const conv = (list: TouchList) => Array.from(list).map((t) => ({ identifier: t.identifier, clientX: t.clientX, clientY: t.clientY, pageX: t.pageX, pageY: t.pageY }));
  const fire = (kind: string, e: TouchEvent) => { e.preventDefault(); const ev = { touches: conv(e.touches), changedTouches: conv(e.changedTouches) }; for (const h of touchHandlers[kind]!) h(ev); };
  main.addEventListener('touchstart', (e) => fire('start', e), { passive: false });
  main.addEventListener('touchmove', (e) => fire('move', e), { passive: false });
  main.addEventListener('touchend', (e) => fire('end', e), { passive: false });
  main.addEventListener('touchcancel', (e) => fire('cancel', e), { passive: false });
  // 桌面鼠标 → 单点触摸（便于人工调试）
  let mdown = false;
  const mk = (e: MouseEvent, type: string) => ({ touches: type === 'end' ? [] : [{ identifier: 99, clientX: e.clientX, clientY: e.clientY, pageX: e.pageX, pageY: e.pageY }], changedTouches: [{ identifier: 99, clientX: e.clientX, clientY: e.clientY, pageX: e.pageX, pageY: e.pageY }] });
  main.addEventListener('mousedown', (e) => { mdown = true; for (const h of touchHandlers.start!) h(mk(e, 'start')); });
  window.addEventListener('mousemove', (e) => { if (mdown) for (const h of touchHandlers.move!) h(mk(e, 'move')); });
  window.addEventListener('mouseup', (e) => { if (mdown) { mdown = false; for (const h of touchHandlers.end!) h(mk(e, 'end')); } });
  main.addEventListener('wheel', (e) => { e.preventDefault(); (window as any).__mini?.ui?.wheel(e.clientX, e.clientY, e.deltaY); }, { passive: false });

  const showHide: { show: Array<() => void>; hide: Array<() => void>; resize: Array<() => void> } = { show: [], hide: [], resize: [] };
  document.addEventListener('visibilitychange', () => { for (const h of document.hidden ? showHide.hide : showHide.show) h(); });
  window.addEventListener('resize', () => { for (const h of showHide.resize) h(); });

  const win = () => ({ w: window.innerWidth, h: window.innerHeight });
  const wx = {
    createCanvas(): HTMLCanvasElement {
      count('createCanvas');
      if (canvasCount++ === 0) return main;
      return document.createElement('canvas');
    },
    getSystemInfoSync(): Json {
      const { w, h } = win();
      return {
        windowWidth: w, windowHeight: h, screenWidth: w, screenHeight: h, pixelRatio: Number(q.get('dpr') ?? window.devicePixelRatio ?? 1),
        safeArea: { left: il, top: it, right: w - ir, bottom: h - ib, width: w - il - ir, height: h - it - ib },
        platform: 'devtools-shim', model: q.get('model') ?? 'Chromium(shim)', system: 'shim', SDKVersion: '3.0.0', benchmarkLevel: -1,
      };
    },
    getMenuButtonBoundingClientRect(): Json {
      if (q.get('capsule') === '0') return { width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0 };
      const { w } = win();
      const width = 87; const height = 32; const right = w - ir - 8; const top = Math.max(it, 6);
      return { width, height, top, right, bottom: top + height, left: right - width };
    },
    onTouchStart: (cb: (e: any) => void) => touchHandlers.start!.push(cb),
    onTouchMove: (cb: (e: any) => void) => touchHandlers.move!.push(cb),
    onTouchEnd: (cb: (e: any) => void) => touchHandlers.end!.push(cb),
    onTouchCancel: (cb: (e: any) => void) => touchHandlers.cancel!.push(cb),
    onShow: (cb: () => void) => showHide.show.push(cb),
    onHide: (cb: () => void) => showHide.hide.push(cb),
    onWindowResize: (cb: () => void) => showHide.resize.push(cb),
    getStorageSync(k: string): string { count('getStorageSync'); return store.get(k) ?? ''; },
    setStorageSync(k: string, v: string): void { count('setStorageSync'); store.set(k, String(v)); },
    removeStorageSync(k: string): void { localStorage.removeItem('wx:' + k); },
    getStorageInfoSync() { let size = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('wx:')) size += localStorage.getItem(k)!.length; } return { keys: [], currentSize: Math.round(size / 1024), limitSize: 10240 }; },
    createWebAudioContext(): AudioContext { count('createWebAudioContext'); return new AudioContext(); },
    createImage(): HTMLImageElement {
      const im = new Image();
      if (q.get('nowebp') === '1') { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!; Object.defineProperty(im, 'src', { set() { setTimeout(() => (im as any).onerror?.(), 5); }, get: () => d.get!.call(im) }); }
      return im;
    },
    loadSubpackage(o: { name: string; success?: () => void; fail?: () => void }): void {
      log.subpackages.push(o.name);
      setTimeout(() => (q.get('nosub') === '1' ? o.fail?.() : o.success?.()), 40);
    },
    setClipboardData(o: { data: string; success?: () => void }): void { log.clipboard = o.data; setTimeout(() => o.success?.(), 0); },
    getClipboardData(o: { success?: (r: { data: string }) => void; fail?: () => void }): void { setTimeout(() => (log.clipboard !== null ? o.success?.({ data: log.clipboard }) : o.fail?.()), 0); },
    chooseMessageFile(o: { success?: (r: any) => void; fail?: () => void }): void {
      const f = log.chosen.shift();
      setTimeout(() => (f !== undefined ? o.success?.({ tempFiles: [{ path: 'wxfile://chosen', name: 'save.json', size: f.length }] }) : o.fail?.()), 0);
      if (f !== undefined) log.files['wxfile://chosen'] = f;
    },
    getFileSystemManager() {
      return {
        writeFileSync: (p: string, d: string) => { log.files[p] = d; },
        readFileSync: (p: string) => { if (!(p in log.files)) throw new Error('no such file'); return log.files[p]; },
      };
    },
    shareFileMessage(o: { filePath: string; fileName: string; success?: () => void }): void { log.shared.push({ name: o.fileName, size: (log.files[o.filePath] ?? '').length }); setTimeout(() => o.success?.(), 0); },
    env: { USER_DATA_PATH: 'wxfile://usr' },
    vibrateShort: () => { log.vibrate++; },
    setKeepScreenOn: () => {},
  };
  if (q.get('nofile') === '1') { delete (wx as any).shareFileMessage; delete (wx as any).chooseMessageFile; }
  (window as any).wx = wx;

  // 画布铺满窗口；可选：叠加刘海、安全区与胶囊按钮的示意框（仅截图用）
  main.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;touch-action:none;background:#000';
  if (q.get('overlay') === '1') {
    const { w, h } = win();
    const cap = wx.getMenuButtonBoundingClientRect() as { left: number; top: number; width: number; height: number };
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;font:10px sans-serif;color:#ff0';
    ov.innerHTML = `<div style="position:absolute;left:${il}px;top:${it}px;right:${ir}px;bottom:${ib}px;border:1px dashed rgba(255,255,0,.45)"></div>`
      + (cap.width ? `<div style="position:absolute;left:${cap.left}px;top:${cap.top}px;width:${cap.width}px;height:${cap.height}px;border:1.5px solid rgba(255,255,255,.8);border-radius:16px;background:rgba(0,0,0,.35);text-align:center;line-height:${cap.height}px;color:#fff">··· | ◎ 胶囊（模拟）</div>` : '')
      + (il > 20 ? `<div style="position:absolute;left:0;top:${h * 0.3}px;width:${Math.min(il, 34)}px;height:${h * 0.4}px;background:#000;border-radius:0 18px 18px 0"></div>` : '');
    void w;
    document.body.appendChild(ov);
  }
  return log;
}
