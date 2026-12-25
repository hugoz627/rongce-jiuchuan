/** 图片立绘的登记与裁切。有 <id>.webp 就用图片，没有就由 portrait.ts 回退到代码画像。 */
import crops from '../assets/portraits/crops.json';

/** 头像裁切：中心横、纵坐标（占宽、高比例），边长（占宽比例） */
export type Crop = [number, number, number];
export const DEFAULT_CROP: Crop = [0.5, 0.27, 0.62];
export const IMG_W = 480;
export const IMG_H = 640;

let files: Record<string, string> = {};
// 由 Vite 在构建时展开：多文件版输出独立图片，单文件版内嵌；其他打包环境（战斗截图脚本）没有此能力，取脚本预先注入的图，没有就按无图处理
try { files = import.meta.glob('../assets/portraits/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>; } catch { files = (globalThis as { __portraitFiles?: Record<string, string> }).__portraitFiles ?? {}; }

export function indexPortraits(f: Record<string, string>): Map<number, string> {
  const m = new Map<number, string>();
  for (const [k, url] of Object.entries(f)) { const id = /(\d+)\.webp$/.exec(k); if (id) m.set(Number(id[1]), url); }
  return m;
}
const urls = indexPortraits(files);
export const portraitUrl = (id: number): string | undefined => urls.get(id);
export const portraitCount = (): number => urls.size;

/** 头像在原图中的方形取景框（像素），越界时贴边而不变形 */
export function avatarRect(w: number, h: number, crop: Crop = DEFAULT_CROP): { x: number; y: number; s: number } {
  const s = Math.min(w, h, Math.max(0.2, crop[2]) * w);
  return { x: Math.max(0, Math.min(w - s, crop[0] * w - s / 2)), y: Math.max(0, Math.min(h - s, crop[1] * h - s / 2)), s };
}
export const cropOf = (id: number): Crop => ((crops as unknown as Record<string, Crop>)[String(id)] ?? DEFAULT_CROP);
