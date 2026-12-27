/** 小游戏版立绘取用：优先分包里的图片（异步加载、LRU 缓存），没有或失败就用代码画像。 */
import { portraitMaster } from '../ui/portrait';
import { PH, PW } from '../ui/portrait-render';
import { avatarRect, cropOf, portraitUrl } from '../ui/portrait-assets';
import { rrect } from '../ui/gfx';
import type { Env } from './env';

interface Entry { img: any; state: 'loading' | 'ok' | 'fail'; used: number }
const MAX_CACHED = 40;
const MAX_LOADING = 3;

export class PortraitStore {
  private cache = new Map<number, Entry>();
  packReady = false;
  packFailed = false;
  private packLoading = false;
  private loading = 0;
  private tick = 0;
  onChange: () => void = () => {};
  constructor(private env: Env) {}

  /** 进入游戏后再拉分包；失败则整局都用代码画像 */
  async loadPack(): Promise<void> {
    if (this.packReady || this.packLoading) return;
    this.packLoading = true;
    const ok = await this.env.loadSubpackage('portraits');
    this.packLoading = false;
    this.packReady = ok; this.packFailed = !ok;
    this.onChange();
  }

  private request(id: number): Entry | null {
    const url = portraitUrl(id);
    if (!url || !this.packReady) return null;
    let e = this.cache.get(id);
    if (e) { e.used = ++this.tick; return e; }
    if (this.loading >= MAX_LOADING) return null;
    const img = this.env.createImage();
    e = { img, state: 'loading', used: ++this.tick };
    this.cache.set(id, e);
    this.loading++;
    const entry = e;
    img.onload = () => { entry.state = 'ok'; this.loading--; this.onChange(); };
    img.onerror = () => { entry.state = 'fail'; this.loading--; this.onChange(); };
    img.src = url;
    this.evict();
    return e;
  }
  private evict(): void {
    if (this.cache.size <= MAX_CACHED) return;
    const arr = [...this.cache.entries()].filter(([, v]) => v.state !== 'loading').sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < arr.length && this.cache.size > MAX_CACHED; i++) this.cache.delete(arr[i]![0]);
  }

  /** 没有图片可用时才画代码画像：分包加载失败、该人物没有图、或这张图解码失败。分包还在加载时先画占位，加载完成后会重绘。 */
  private useCode(id: number, e: Entry | null): boolean {
    if (!portraitUrl(id) || this.packFailed) return true;
    return !!e && e.state === 'fail';
  }

  /** 画头像（方形）或全幅半身像（3:4）。返回是否用了图片 */
  draw(g: CanvasRenderingContext2D, id: number, x: number, y: number, size: number, o: { full?: boolean; color?: string; dim?: boolean; round?: number } = {}): boolean {
    const w = size; const h = o.full ? Math.round((size * 4) / 3) : size;
    g.save();
    rrect(g, x, y, w, h, o.round ?? (o.full ? 6 : 6)); g.clip();
    let usedImg = false;
    const e = this.request(id);
    if (e && e.state === 'ok') {
      const im = e.img;
      const iw = im.width || 480; const ih = im.height || 640;
      if (o.full) g.drawImage(im, 0, 0, iw, ih, x, y, w, h);
      else { const r = avatarRect(iw, ih, cropOf(id)); g.drawImage(im, r.x, r.y, r.s, r.s, x, y, w, h); }
      usedImg = true;
    } else if (this.useCode(id, e)) {
      const m = portraitMaster(id);
      if (o.full) g.drawImage(m, (PW - PH * 0.75) / 2, 0, PH * 0.75, PH, x, y, w, h);
      else g.drawImage(m, 14, 6, 292, 292, x, y, w, h);
    } else {
      const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#3a3a40'); gr.addColorStop(1, '#1d1e24');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
    if (o.dim) { g.fillStyle = 'rgba(8,10,16,0.55)'; g.fillRect(x, y, w, h); }
    g.restore();
    if (o.color) { rrect(g, x, y, w, h, o.round ?? 6); g.strokeStyle = o.color; g.lineWidth = 2; g.stroke(); }
    return usedImg;
  }
}
