/** 小游戏版立绘登记：图片放在分包 subpackages/portraits/，由构建注入可用编号。
 *  与 src/ui/portrait-assets.ts 同名同形，构建小游戏时由 vite 别名替换。 */
import crops from '../assets/portraits/crops.json';

export type Crop = [number, number, number];
export const DEFAULT_CROP: Crop = [0.5, 0.27, 0.62];
export const IMG_W = 480;
export const IMG_H = 640;

declare const __PORTRAIT_IDS__: number[];
const ids = new Set<number>(typeof __PORTRAIT_IDS__ !== 'undefined' ? __PORTRAIT_IDS__ : []);

export function indexPortraits(f: Record<string, string>): Map<number, string> {
  const m = new Map<number, string>();
  for (const [k, url] of Object.entries(f)) { const id = /(\d+)\.webp$/.exec(k); if (id) m.set(Number(id[1]), url); }
  return m;
}
export const portraitUrl = (id: number): string | undefined => (ids.has(id) ? `subpackages/portraits/${id}.webp` : undefined);
export const portraitCount = (): number => ids.size;

export function avatarRect(w: number, h: number, crop: Crop = DEFAULT_CROP): { x: number; y: number; s: number } {
  const s = Math.min(w, h, Math.max(0.2, crop[2]) * w);
  return { x: Math.max(0, Math.min(w - s, crop[0] * w - s / 2)), y: Math.max(0, Math.min(h - s, crop[1] * h - s / 2)), s };
}
export const cropOf = (id: number): Crop => ((crops as unknown as Record<string, Crop>)[String(id)] ?? DEFAULT_CROP);
