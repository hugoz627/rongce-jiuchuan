/** 大地图地形：全部由代码生成（噪声 + 手绘河流）。 */
import { hash32, Rng } from '../core/rng';
import { CITIES, WORLD_H, WORLD_W } from '../data/map';

const LAT = 128;
const lattices = new Map<number, Float32Array>();
function lattice(seed: number): Float32Array {
  let l = lattices.get(seed);
  if (!l) {
    l = new Float32Array(LAT * LAT);
    const r = new Rng(seed * 7919 + 13);
    for (let i = 0; i < l.length; i++) l[i] = r.next();
    lattices.set(seed, l);
  }
  return l;
}
function vnoise(x: number, y: number, seed: number): number {
  const l = lattice(seed);
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const at = (a: number, b: number) => l[((b & (LAT - 1)) * LAT) + (a & (LAT - 1))]!;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const p = at(xi, yi) * (1 - u) + at(xi + 1, yi) * u;
  const q = at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u;
  return p * (1 - v) + q * v;
}
function fbm(x: number, y: number, seed: number): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i++) { s += vnoise(x * f, y * f, seed + i) * amp; amp *= 0.5; f *= 2; }
  return s;
}
function ihash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** 九条大河（装饰性），坐标为世界坐标 */
export const RIVERS: Array<Array<[number, number]>> = [
  [[430, 0], [470, 200], [380, 420], [450, 640], [380, 900], [440, 1200], [400, 1560]],
  [[900, 0], [840, 260], [930, 470], [860, 760], [930, 1000], [870, 1300], [900, 1560]],
  [[1320, 0], [1380, 240], [1300, 520], [1360, 800], [1290, 1080], [1350, 1560]],
  [[1760, 0], [1700, 300], [1790, 560], [1710, 880], [1800, 1180], [1750, 1560]],
  [[2160, 0], [2200, 280], [2120, 600], [2210, 900], [2150, 1560]],
  [[0, 330], [400, 280], [900, 380], [1400, 300], [1900, 380], [2500, 300]],
  [[0, 700], [500, 760], [1000, 690], [1500, 780], [2000, 700], [2500, 760]],
  [[0, 1040], [420, 1100], [980, 1020], [1480, 1110], [2000, 1030], [2500, 1090]],
  [[0, 1330], [500, 1290], [1100, 1350], [1700, 1290], [2500, 1350]],
];

export function buildTerrain(scale = 0.6): HTMLCanvasElement {
  const W = Math.round(WORLD_W * scale);
  const H = Math.round(WORLD_H * scale);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wx = x / scale;
      const wy = y / scale;
      const e = fbm(wx / 420, wy / 420, 11);
      const m = fbm(wx / 300 + 40, wy / 300 + 40, 29);
      // 海岸
      const edge = Math.min(wx, wy, WORLD_W - wx, WORLD_H - wy);
      const coast = 70 + (fbm(wx / 160, wy / 160, 77) - 0.4) * 160;
      let r: number; let gg: number; let b: number;
      if (edge < coast) {
        const depth = Math.max(0, Math.min(1, (coast - edge) / 120));
        r = 26 - depth * 12; gg = 62 - depth * 22; b = 92 - depth * 24;
        if (edge > coast - 10) { r = 120; gg = 130; b = 104; }
      } else {
        const hgt = e + (m - 0.5) * 0.2;
        if (hgt > 0.62) { const t = Math.min(1, (hgt - 0.62) * 4); r = 96 + t * 40; gg = 92 + t * 34; b = 80 + t * 36; }
        else if (hgt > 0.5) { const t = (hgt - 0.5) / 0.12; r = 88 + t * 8; gg = 108 - t * 16; b = 62 + t * 18; }
        else { const t = hgt / 0.5; r = 66 + t * 22; gg = 100 + t * 10; b = 62 - t * 0; }
        if (m > 0.58 && hgt < 0.58) { r -= 14; gg -= 6; b -= 10; } // 林地
      }
      const n = (ihash(x, y) & 15) - 8;
      const i = (y * W + x) * 4;
      d[i] = r + n; d[i + 1] = gg + n; d[i + 2] = b + n; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.scale(scale, scale);
  // 河流
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const pts of RIVERS) {
    for (const pass of [0, 1]) {
      g.beginPath();
      g.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i]![0] + pts[i + 1]![0]) / 2;
        const my = (pts[i]![1] + pts[i + 1]![1]) / 2;
        g.quadraticCurveTo(pts[i]![0], pts[i]![1], mx, my);
      }
      g.lineTo(pts[pts.length - 1]![0], pts[pts.length - 1]![1]);
      g.strokeStyle = pass === 0 ? 'rgba(20,50,80,0.9)' : 'rgba(80,140,190,0.95)';
      g.lineWidth = pass === 0 ? 17 : 11;
      g.stroke();
    }
  }
  // 山
  const cityNear = (x: number, y: number, r: number) => CITIES.some((ct) => Math.hypot(ct.x - x, ct.y - y) < r);
  let placed = 0;
  for (let i = 0; i < 4000 && placed < 190; i++) {
    const x = (hash32('mx' + i) % WORLD_W);
    const y = (hash32('my' + i) % WORLD_H);
    const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);
    if (edge < 120 || cityNear(x, y, 100)) continue;
    const e = fbm(x / 420, y / 420, 11) + (fbm(x / 300 + 40, y / 300 + 40, 29) - 0.5) * 0.2;
    if (e < 0.6) continue;
    const s = 16 + (hash32('ms' + i) % 18);
    g.fillStyle = '#5c5648';
    g.beginPath(); g.moveTo(x - s, y + s * 0.6); g.lineTo(x, y - s); g.lineTo(x + s, y + s * 0.6); g.closePath(); g.fill();
    g.fillStyle = '#8b8470';
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y + s * 0.6); g.lineTo(x + s * 0.1, y + s * 0.6); g.closePath(); g.fill();
    g.fillStyle = '#e8e8f0';
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.28, y - s * 0.45); g.lineTo(x - s * 0.28, y - s * 0.45); g.closePath(); g.fill();
    placed++;
  }
  // 树
  placed = 0;
  for (let i = 0; i < 6000 && placed < 420; i++) {
    const x = (hash32('tx' + i) % WORLD_W);
    const y = (hash32('ty' + i) % WORLD_H);
    const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);
    if (edge < 110 || cityNear(x, y, 70)) continue;
    const m = fbm(x / 300 + 40, y / 300 + 40, 29);
    if (m < 0.56) continue;
    g.fillStyle = '#2f5a35';
    g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    g.fillStyle = '#3d7243';
    g.beginPath(); g.arc(x - 2, y - 2, 4, 0, 7); g.fill();
    placed++;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
