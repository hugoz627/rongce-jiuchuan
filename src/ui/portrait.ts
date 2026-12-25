/** 立绘缓存与取用。设计数据见 src/data/portraits.ts，绘制见 portrait-render.ts。 */
import { designOf } from '../data/portraits';
import { PH, PW, renderPortrait } from './portrait-render';

const masters = new Map<number, HTMLCanvasElement>();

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

/** size：方形头像边长；full 为 4:5 的全幅半身像（宽为 size）。factionColor 仅用于边框。 */
export function portrait(id: number, size = 64, factionColor?: string, full = false): HTMLCanvasElement {
  const m = portraitMaster(id);
  const c = document.createElement('canvas');
  c.className = 'portrait';
  const dpr = 1;
  if (full) {
    c.width = Math.round(size * dpr); c.height = Math.round(size * dpr * (PH / PW));
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(m, 0, 0, c.width, c.height);
  } else {
    c.width = size; c.height = size;
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(m, 14, 6, 292, 292, 0, 0, size, size);
  }
  if (factionColor) c.style.borderColor = factionColor;
  return c;
}
