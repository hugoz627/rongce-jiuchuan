/** 程序化头像：由武将 id 稳定生成，五官部件组合保证互相区分。 */
import { hash32 } from '../core/rng';
import { GENERALS } from '../data/generals';

export interface PortraitSpec {
  skin: number; face: number; hair: number; hairCol: number; eyes: number; brow: number; mouth: number; beard: number; head: number;
  acc: number; robe: number; bg: number; nose: number; female: boolean;
}
export const SKINS = ['#f1d3b3', '#e7bd94', '#d9a373', '#c28a5c', '#a56e45', '#8a5535', '#f5dcc8'];
export const HAIRS = ['#1a1612', '#2c2018', '#4a3020', '#6b4a28', '#8a8a92', '#c8c8d0', '#5a2a22', '#243048'];
const COUNTS = { skin: 7, face: 5, hair: 9, hairCol: 8, eyes: 6, brow: 5, mouth: 5, beard: 7, head: 7, acc: 6, robe: 8, bg: 8, nose: 4 };
const ROBES = ['#3a5a8a', '#8a3a3a', '#3a7a52', '#6a4a8a', '#8a6a2a', '#2a6a72', '#7a3a62', '#55555f'];
const BGS = ['#2a3550', '#4a2a2a', '#25422f', '#3a2a50', '#4a3d1f', '#1f4048', '#4a2a42', '#33343c'];

const specCache = new Map<number, PortraitSpec>();
const used = new Set<string>();

export function portraitSpec(id: number): PortraitSpec {
  const hit = specCache.get(id);
  if (hit) return hit;
  const female = GENERALS[id]?.female ?? false;
  for (let salt = 0; salt < 200; salt++) {
    const r = (k: string, n: number) => hash32(`p${id}:${k}:${salt}`) % n;
    const spec: PortraitSpec = {
      skin: r('skin', COUNTS.skin), face: r('face', COUNTS.face), hair: r('hair', COUNTS.hair), hairCol: r('hc', COUNTS.hairCol), eyes: r('eyes', COUNTS.eyes),
      brow: r('brow', COUNTS.brow), mouth: r('mouth', COUNTS.mouth), beard: female ? 0 : r('beard', COUNTS.beard), head: r('head', COUNTS.head), acc: r('acc', COUNTS.acc),
      robe: r('robe', COUNTS.robe), bg: r('bg', COUNTS.bg), nose: r('nose', COUNTS.nose), female,
    };
    const sig = signature(spec);
    if (!used.has(sig)) { used.add(sig); specCache.set(id, spec); return spec; }
  }
  const spec = portraitSpec(0);
  return spec;
}
export function signature(s: PortraitSpec): string {
  return [s.skin, s.face, s.hair, s.hairCol, s.eyes, s.brow, s.mouth, s.beard, s.head, s.acc, s.robe, s.bg, s.nose].join('-');
}

const cache = new Map<string, HTMLCanvasElement>();
export function portrait(id: number, size = 64, factionColor?: string): HTMLCanvasElement {
  const key = `${id}:${size}:${factionColor ?? ''}`;
  const hit = cache.get(key);
  if (hit) { const c = hit.cloneNode() as HTMLCanvasElement; c.getContext('2d')!.drawImage(hit, 0, 0); return c; }
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  c.className = 'portrait';
  drawPortrait(c.getContext('2d')!, portraitSpec(id), size, factionColor);
  cache.set(key, c);
  const out = c.cloneNode() as HTMLCanvasElement;
  out.getContext('2d')!.drawImage(c, 0, 0);
  return out;
}

export function drawPortrait(g: CanvasRenderingContext2D, s: PortraitSpec, size: number, factionColor?: string): void {
  g.save();
  g.scale(size / 100, size / 100);
  // 背景
  const bgc = BGS[s.bg]!;
  const grad = g.createLinearGradient(0, 0, 0, 100);
  grad.addColorStop(0, bgc);
  grad.addColorStop(1, '#0c0f14');
  g.fillStyle = grad;
  g.fillRect(0, 0, 100, 100);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.beginPath(); g.arc(50, 40, 38, 0, 7); g.fill();
  const skin = SKINS[s.skin]!;
  const hairC = HAIRS[s.hairCol]!;
  const robe = factionColor ?? ROBES[s.robe]!;
  // 肩与衣
  g.fillStyle = robe;
  g.beginPath(); g.moveTo(6, 100); g.quadraticCurveTo(10, 72, 50, 70); g.quadraticCurveTo(90, 72, 94, 100); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.moveTo(50, 70); g.lineTo(34, 100); g.lineTo(66, 100); g.closePath(); g.fill();
  g.strokeStyle = '#d9b45b'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(40, 71); g.lineTo(50, 86); g.lineTo(60, 71); g.stroke();
  if (s.acc === 4) { g.fillStyle = '#d9b45b'; g.fillRect(14, 84, 14, 5); g.fillRect(72, 84, 14, 5); }
  // 颈
  g.fillStyle = shade(skin, -18);
  g.fillRect(42, 58, 16, 16);
  // 后发
  g.fillStyle = hairC;
  if (s.hair === 3 || s.hair === 6 || s.female) { g.beginPath(); g.ellipse(50, 52, 31, 38, 0, 0, 7); g.fill(); }
  if (s.hair === 8) { g.beginPath(); g.ellipse(50, 24, 12, 10, 0, 0, 7); g.fill(); } // 发髻
  // 耳
  g.fillStyle = skin;
  g.beginPath(); g.ellipse(27, 46, 4, 6, 0, 0, 7); g.ellipse(73, 46, 4, 6, 0, 0, 7); g.fill();
  if (s.acc === 2) { g.fillStyle = '#e8d070'; g.beginPath(); g.arc(26, 53, 2.2, 0, 7); g.fill(); }
  // 脸
  g.fillStyle = skin;
  g.beginPath();
  const fw = [22, 24, 20, 25, 23][s.face]!;
  const jaw = [60, 66, 62, 56, 64][s.face]!;
  g.moveTo(50 - fw, 36);
  g.bezierCurveTo(50 - fw - 2, 52, 50 - fw + 5, jaw - 2, 50, jaw + 4);
  g.bezierCurveTo(50 + fw - 5, jaw - 2, 50 + fw + 2, 52, 50 + fw, 36);
  g.bezierCurveTo(50 + fw, 18, 50 - fw, 18, 50 - fw, 36);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.07)';
  g.beginPath(); g.ellipse(50, 56, fw - 6, 8, 0, 0, 7); g.fill();
  // 前发
  g.fillStyle = hairC;
  switch (s.hair) {
    case 0: g.beginPath(); g.moveTo(26, 38); g.bezierCurveTo(24, 10, 76, 10, 74, 38); g.lineTo(68, 30); g.quadraticCurveTo(50, 22, 32, 30); g.closePath(); g.fill(); break;
    case 1: g.beginPath(); g.moveTo(26, 40); g.bezierCurveTo(22, 6, 78, 6, 74, 40); g.lineTo(62, 26); g.lineTo(50, 32); g.lineTo(38, 24); g.closePath(); g.fill(); break;
    case 2: g.beginPath(); g.moveTo(25, 42); g.bezierCurveTo(20, 4, 80, 4, 75, 42); g.lineTo(70, 26); g.quadraticCurveTo(50, 12, 30, 26); g.closePath(); g.fill(); break;
    case 3: g.beginPath(); g.moveTo(24, 46); g.bezierCurveTo(20, 4, 80, 4, 76, 46); g.lineTo(66, 24); g.quadraticCurveTo(50, 28, 34, 24); g.closePath(); g.fill(); break;
    case 4: g.beginPath(); g.moveTo(28, 34); g.bezierCurveTo(30, 14, 70, 14, 72, 34); g.quadraticCurveTo(50, 22, 28, 34); g.fill(); break;
    case 5: g.beginPath(); g.moveTo(26, 36); g.bezierCurveTo(22, 12, 78, 12, 74, 36); g.lineTo(58, 24); g.lineTo(46, 30); g.lineTo(38, 22); g.closePath(); g.fill(); break;
    case 6: g.beginPath(); g.moveTo(25, 50); g.bezierCurveTo(20, 6, 80, 6, 75, 50); g.lineTo(70, 30); g.quadraticCurveTo(50, 20, 30, 30); g.closePath(); g.fill(); break;
    case 7: g.beginPath(); g.moveTo(28, 32); g.quadraticCurveTo(50, 8, 72, 32); g.quadraticCurveTo(50, 24, 28, 32); g.fill(); break; // 近光头
    default: g.beginPath(); g.moveTo(27, 34); g.bezierCurveTo(28, 16, 72, 16, 73, 34); g.lineTo(66, 28); g.quadraticCurveTo(50, 20, 34, 28); g.closePath(); g.fill();
  }
  // 眉
  g.strokeStyle = shade(hairC, 0); g.lineWidth = 2.4; g.lineCap = 'round';
  const by = 38;
  const bt = s.brow;
  g.beginPath();
  g.moveTo(34, by + (bt === 1 ? 2 : 0)); g.lineTo(44, by + (bt === 0 ? -2 : bt === 1 ? -2 : bt === 3 ? 1 : 0));
  g.moveTo(66, by + (bt === 1 ? 2 : 0)); g.lineTo(56, by + (bt === 0 ? -2 : bt === 1 ? -2 : bt === 3 ? 1 : 0));
  if (bt === 4) { g.moveTo(34, by - 1); g.lineTo(44, by - 1); g.moveTo(66, by - 1); g.lineTo(56, by - 1); }
  g.stroke();
  // 眼
  const ey = 44;
  g.fillStyle = '#f4efe6';
  const eh = [3.2, 2.2, 3.8, 2.8, 2.0, 3.4][s.eyes]!;
  for (const ex of [39, 61]) { g.beginPath(); g.ellipse(ex, ey, 5.2, eh, 0, 0, 7); g.fill(); }
  g.fillStyle = ['#2a1a10', '#1a2a3a', '#3a2a10', '#20301a', '#2a1020', '#101010'][s.eyes]!;
  for (const ex of [39.4, 60.6]) { g.beginPath(); g.arc(ex, ey, Math.min(eh, 2.4), 0, 7); g.fill(); }
  if (s.female) { g.strokeStyle = '#1a1010'; g.lineWidth = 1; for (const ex of [39, 61]) { g.beginPath(); g.ellipse(ex, ey, 5.4, eh + 0.3, 0, Math.PI, 0); g.stroke(); } }
  // 鼻
  g.strokeStyle = shade(skin, -45); g.lineWidth = 1.4;
  g.beginPath();
  if (s.nose === 0) { g.moveTo(50, 44); g.lineTo(48.5, 53); g.lineTo(51.5, 53); }
  else if (s.nose === 1) { g.moveTo(50, 46); g.lineTo(50, 54); g.moveTo(47, 54); g.lineTo(53, 54); }
  else if (s.nose === 2) { g.moveTo(50, 45); g.quadraticCurveTo(46, 53, 50, 55); }
  else { g.moveTo(50, 46); g.lineTo(52, 54); g.lineTo(48, 54); }
  g.stroke();
  // 嘴
  g.strokeStyle = s.female ? '#b03a4a' : shade(skin, -60); g.lineWidth = s.female ? 2.2 : 1.8;
  g.beginPath();
  const my = 62;
  if (s.mouth === 0) { g.moveTo(44, my); g.lineTo(56, my); }
  else if (s.mouth === 1) { g.moveTo(44, my); g.quadraticCurveTo(50, my + 4, 56, my); }
  else if (s.mouth === 2) { g.moveTo(44, my + 2); g.quadraticCurveTo(50, my - 2, 56, my + 2); }
  else if (s.mouth === 3) { g.moveTo(45, my); g.lineTo(55, my); g.moveTo(47, my + 3); g.lineTo(53, my + 3); }
  else { g.moveTo(44, my + 1); g.quadraticCurveTo(50, my + 2, 56, my - 1); }
  g.stroke();
  // 胡须
  g.fillStyle = hairC;
  switch (s.beard) {
    case 1: g.beginPath(); g.moveTo(40, 58); g.quadraticCurveTo(50, 54, 60, 58); g.quadraticCurveTo(50, 61, 40, 58); g.fill(); break; // 八字须
    case 2: g.beginPath(); g.moveTo(40, 62); g.quadraticCurveTo(50, 90, 60, 62); g.quadraticCurveTo(50, 66, 40, 62); g.fill(); break; // 长须
    case 3: g.beginPath(); g.moveTo(30, 52); g.quadraticCurveTo(50, 84, 70, 52); g.lineTo(66, 62); g.quadraticCurveTo(50, 70, 34, 62); g.closePath(); g.fill(); break; // 络腮
    case 4: g.beginPath(); g.ellipse(50, 70, 5, 6, 0, 0, 7); g.fill(); break; // 山羊须
    case 5: g.beginPath(); g.moveTo(40, 58); g.quadraticCurveTo(50, 52, 60, 58); g.quadraticCurveTo(50, 59, 40, 58); g.fill(); g.beginPath(); g.ellipse(50, 68, 6, 4, 0, 0, 7); g.fill(); break;
    case 6: g.globalAlpha = 0.5; g.beginPath(); g.ellipse(50, 62, 15, 9, 0, 0, Math.PI); g.fill(); g.globalAlpha = 1; break; // 胡茬
    default: break;
  }
  // 头饰
  switch (s.head) {
    case 1: g.fillStyle = '#7a7f8a'; g.beginPath(); g.moveTo(24, 36); g.bezierCurveTo(22, 4, 78, 4, 76, 36); g.lineTo(70, 30); g.lineTo(30, 30); g.closePath(); g.fill(); g.fillStyle = '#d9b45b'; g.fillRect(48, 6, 4, 14); break; // 铁盔
    case 2: g.fillStyle = robe; g.fillRect(25, 28, 50, 6); g.fillStyle = '#d9b45b'; g.fillRect(47, 26, 6, 10); break; // 头带
    case 3: g.fillStyle = '#d9b45b'; g.beginPath(); g.moveTo(32, 26); g.lineTo(36, 12); g.lineTo(43, 22); g.lineTo(50, 8); g.lineTo(57, 22); g.lineTo(64, 12); g.lineTo(68, 26); g.closePath(); g.fill(); break; // 冠
    case 4: g.fillStyle = shade(robe, -20); g.beginPath(); g.moveTo(22, 52); g.bezierCurveTo(14, 4, 86, 4, 78, 52); g.lineTo(70, 34); g.quadraticCurveTo(50, 20, 30, 34); g.closePath(); g.fill(); break; // 风帽
    case 5: g.fillStyle = '#7a7f8a'; g.beginPath(); g.moveTo(24, 36); g.bezierCurveTo(22, 6, 78, 6, 76, 36); g.lineTo(30, 30); g.closePath(); g.fill(); g.strokeStyle = '#c0392b'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 8); g.quadraticCurveTo(62, -2, 68, 10); g.stroke(); break; // 红缨盔
    case 6: g.fillStyle = '#6a4a28'; g.beginPath(); g.ellipse(50, 24, 34, 6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(50, 20, 18, 12, 0, Math.PI, 0); g.fill(); break; // 斗笠
    default: break;
  }
  // 面饰
  if (s.acc === 1) { g.strokeStyle = '#b03a3a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(58, 40); g.lineTo(66, 54); g.stroke(); } // 疤
  if (s.acc === 3) { g.fillStyle = 'rgba(180,40,40,0.8)'; g.fillRect(36, 49, 8, 2); g.fillRect(56, 49, 8, 2); } // 面纹
  if (s.acc === 5) { g.fillStyle = '#d9b45b'; g.beginPath(); g.arc(50, 32, 2, 0, 7); g.fill(); } // 额饰
  g.restore();
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${gg},${b})`;
}
