/** 立绘取用：优先图片（assets/portraits/<id>.webp），缺图或加载失败则回退到代码画像。
 *  全幅统一 3:4 竖版，头像从同一张图的上部裁切。 */
import { designOf } from '../data/portraits';
import { PH, PW, renderPortrait } from './portrait-render';
import { avatarRect, cropOf, portraitUrl } from './portrait-assets';

const masters = new Map<number, HTMLCanvasElement>();
const images = new Map<number, HTMLImageElement>();
const failed = new Set<number>();

export function portraitMaster(id: number): HTMLCanvasElement {
  let m = masters.get(id);
  if (!m) {
    m = document.createElement('canvas');
    m.width = PW; m.height = PH;
    renderPortrait(m.getContext('2d')!, designOf(id));
    masters.set(id, m);
  }
  return m;
}

/** size：方形头像边长；full 为 3:4 的全幅半身像（宽为 size）。factionColor 仅用于边框。 */
export function portrait(id: number, size = 64, factionColor?: string, full = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.className = 'portrait';
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const h = full ? Math.round((size * 4) / 3) : size;
  c.width = Math.round(size * dpr); c.height = Math.round(h * dpr);
  c.style.width = size + 'px'; c.style.height = h + 'px';
  if (factionColor) c.style.borderColor = factionColor;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const drawCode = () => {
    const m = portraitMaster(id);
    if (full) g.drawImage(m, (PW - PH * 0.75) / 2, 0, PH * 0.75, PH, 0, 0, c.width, c.height);
    else g.drawImage(m, 14, 6, 292, 292, 0, 0, c.width, c.height);
    c.dataset.src = 'code';
  };
  const url = failed.has(id) ? undefined : portraitUrl(id);
  if (!url) { drawCode(); return c; }
  let im = images.get(id);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = url; images.set(id, im); }
  const img = im;
  const drawImg = () => {
    if (full) g.drawImage(img, 0, 0, c.width, c.height);
    else { const r = avatarRect(img.naturalWidth, img.naturalHeight, cropOf(id)); g.drawImage(img, r.x, r.y, r.s, r.s, 0, 0, c.width, c.height); }
    c.dataset.src = 'image';
  };
  if (img.complete && img.naturalWidth > 0) drawImg();
  else {
    const bg = g.createLinearGradient(0, 0, 0, c.height); bg.addColorStop(0, '#3a3a40'); bg.addColorStop(1, '#1d1e24');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    img.addEventListener('load', drawImg, { once: true });
    img.addEventListener('error', () => { failed.add(id); drawCode(); }, { once: true });
  }
  return c;
}
