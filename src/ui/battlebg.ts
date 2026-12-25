/** 战场景致：天空、远山、中景、地面与城池，全部程序绘制，进场时画一次并缓存。 */
import type { BattleLook } from '../core/battle';

type G = CanvasRenderingContext2D;
type P = [number, number];
export interface Ground { W: number; H: number; horizon: number; top: number; bottom: number; look: BattleLook; seed: number; sc: number }

const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] as const; };
export function mixc(a: string, b: string, k: number): string { const x = hex(a); const y = hex(b); return '#' + x.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (y[i]! - v) * k))).toString(16).padStart(2, '0')).join(''); }
export function lcg(seed: number): () => number { let s = (seed * 48271 + 11) % 2147483647; if (s <= 0) s += 2147483646; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function noise1(seed: number): (x: number) => number {
  const h = (i: number) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const n = (x: number) => { const i = Math.floor(x); const f = x - i; const u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; };
  return (x) => n(x) * 0.55 + n(x * 2.1 + 9) * 0.27 + n(x * 4.3 + 31) * 0.12 + n(x * 9.1 + 77) * 0.06;
}

const SKY = {
  dawn: { top: '#66788c', low: '#dcc3a4', sun: 'rgba(255,226,180,', tint: '#e8c9a0' },
  day: { top: '#6f8aa0', low: '#cdd6d4', sun: 'rgba(255,248,226,', tint: '#cfd8d6' },
  dusk: { top: '#454960', low: '#cf9a72', sun: 'rgba(255,196,130,', tint: '#c99a78' },
} as const;
const EARTH = {
  plain: { far: '#8f9470', mid: '#7d8058', near: '#615f40', tuft: ['#565c34', '#8c8a54', '#6e7040'], soil: '#7a6a4a' },
  hill: { far: '#8d8878', mid: '#7b7362', near: '#5d5445', tuft: ['#5c5a3e', '#7d7450', '#4e4b36'], soil: '#6c5f4c' },
  forest: { far: '#68775e', mid: '#5a6546', near: '#43492f', tuft: ['#3c4a2a', '#69743f', '#4d5a30'], soil: '#5a4e36' },
  river: { far: '#8b9a8c', mid: '#72795a', near: '#585a40', tuft: ['#4f5c36', '#808657', '#626c42'], soil: '#665c46' },
  snow: { far: '#d3dade', mid: '#c6ced3', near: '#a9b2ba', tuft: ['#8d8a78', '#b9c2c8', '#777462'], soil: '#98a1a8' },
} as const;

function ridge(g: G, W: number, base: number, amp: number, freq: number, seed: number, top: string, bottom: string, snow: number): void {
  const n = noise1(seed); const pts: P[] = [];
  for (let x = -10; x <= W + 10; x += 4) { const v = n(x * freq); pts.push([x, base - amp * Math.pow(v, 1.35)]); }
  g.beginPath(); g.moveTo(-10, base + 40); for (const p of pts) g.lineTo(...p); g.lineTo(W + 10, base + 40); g.closePath();
  const gr = g.createLinearGradient(0, base - amp, 0, base + 10); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fill();
  // 向光与背光的山脊褶皱
  g.save(); g.clip();
  for (let i = 3; i < pts.length - 6; i += 5) {
    const [x, y] = pts[i]!; const slope = pts[i + 2]![1] - pts[i - 2]![1]; const len = (base - y) * (0.35 + 0.4 * n(x * 0.7));
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (slope > 0 ? 10 : -10), y + len); g.lineTo(x + (slope > 0 ? 24 : -22), y + len * 0.9); g.closePath();
    g.fillStyle = slope > 0 ? 'rgba(16,20,30,0.10)' : 'rgba(255,250,235,0.07)'; g.fill();
    if (snow > 0 && y < base - amp * 0.42) { g.beginPath(); g.moveTo(x - 7, y + 3); g.lineTo(x, y - 1); g.lineTo(x + 8, y + 4); g.lineTo(x + 3, y + 8 + len * 0.22 * snow); g.lineTo(x - 2, y + 5); g.closePath(); g.fillStyle = `rgba(238,243,247,${0.55 * snow})`; g.fill(); }
  }
  g.restore();
}
function clouds(g: G, o: Ground, dense: number, col: string): void {
  const r = lcg(o.seed + 5);
  for (let i = 0; i < 9 + dense * 14; i++) {
    const cx = r() * o.W; const cy = o.horizon * (0.05 + r() * 0.6); const w = 90 + r() * 240; const h = 8 + r() * 18;
    for (let k = 0; k < 9; k++) { const x = cx + (r() - 0.5) * w; const y = cy + (r() - 0.5) * h; const rr = 16 + r() * 34; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, col + (0.10 + dense * 0.08) + ')'); gr.addColorStop(1, col + '0)'); g.fillStyle = gr; g.save(); g.translate(0, y * 0.45); g.scale(1, 0.55); g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.restore(); }
  }
}
export function pine(g: G, x: number, y: number, h: number, col: string, snow: number, r: () => number): void {
  g.strokeStyle = '#3a2e24'; g.lineWidth = Math.max(1, h * 0.045); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h * 0.9); g.stroke();
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers; const yy = y - h * (0.16 + t * 0.8); const w = h * 0.27 * (1 - t * 0.86) * (0.86 + r() * 0.28);
    g.beginPath(); g.moveTo(x, yy - h * 0.17); g.quadraticCurveTo(x + w * 0.4, yy - h * 0.03, x + w, yy + h * 0.035); g.quadraticCurveTo(x + w * 0.4, yy + h * 0.01, x, yy + h * 0.045); g.quadraticCurveTo(x - w * 0.5, yy + h * 0.012, x - w, yy + h * 0.04); g.quadraticCurveTo(x - w * 0.4, yy - h * 0.03, x, yy - h * 0.17); g.closePath();
    const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, mixc(col, '#0c100c', 0.45)); gr.addColorStop(1, mixc(col, '#d8d8b0', 0.1)); g.fillStyle = gr; g.fill();
    if (snow) { g.beginPath(); g.moveTo(x - w * 0.8, yy + h * 0.02); g.quadraticCurveTo(x - w * 0.2, yy - h * 0.06, x + w * 0.1, yy - h * 0.13); g.quadraticCurveTo(x + w * 0.4, yy - h * 0.02, x + w * 0.9, yy + h * 0.025); g.quadraticCurveTo(x, yy - h * 0.02, x - w * 0.8, yy + h * 0.02); g.fillStyle = `rgba(232,238,243,${0.8 * snow})`; g.fill(); }
  }
}
function broadleaf(g: G, x: number, y: number, h: number, col: string, r: () => number): void {
  g.strokeStyle = '#41342a'; g.lineCap = 'round'; g.lineWidth = h * 0.07; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * 0.03, y - h * 0.3, x - h * 0.02, y - h * 0.55); g.stroke(); g.lineWidth = h * 0.035; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y - h * 0.36); g.lineTo(x + s * h * 0.2, y - h * 0.6); g.stroke(); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.28; const d = Math.sqrt(r()); const px = x + Math.cos(a) * d * h * 0.36; const py = y - h * 0.68 + Math.sin(a) * d * h * 0.28; const rr = h * (0.07 + r() * 0.08); const k = (px - x) / (h * 0.36) * 0.5 - (py - (y - h * 0.68)) / (h * 0.28) * 0.6; g.fillStyle = k > 0 ? mixc(col, '#e2dfae', Math.min(0.3, k * 0.28)) : mixc(col, '#0b0f0a', Math.min(0.5, -k * 0.5)); g.beginPath(); g.ellipse(px, py, rr, rr * 0.72, r() * 3, 0, 7); g.fill(); }
}
function bare(g: G, x: number, y: number, len: number, a: number, w: number, r: () => number): void {
  if (len < 4) return; const nx = x + Math.cos(a) * len; const ny = y + Math.sin(a) * len;
  g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
  bare(g, nx, ny, len * (0.62 + r() * 0.16), a - 0.25 - r() * 0.4, w * 0.62, r); bare(g, nx, ny, len * (0.6 + r() * 0.16), a + 0.2 + r() * 0.45, w * 0.62, r);
}
function rock(g: G, x: number, y: number, s: number, col: string, snow: number, r: () => number): void {
  const p: P[] = []; for (let i = 0; i < 8; i++) { const a = Math.PI + (i / 7) * Math.PI; p.push([x + Math.cos(a) * s * (0.8 + r() * 0.35), y + Math.sin(a) * s * (0.5 + r() * 0.3)]); }
  g.fillStyle = 'rgba(12,12,10,0.25)'; g.beginPath(); g.ellipse(x, y + 1, s * 1.15, s * 0.2, 0, 0, 7); g.fill();
  g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); const gr = g.createLinearGradient(x - s, 0, x + s, 0); gr.addColorStop(0, mixc(col, '#14130f', 0.5)); gr.addColorStop(0.55, col); gr.addColorStop(1, mixc(col, '#f0e8d4', 0.22)); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(15,14,12,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(...p[3]!); g.lineTo(x + s * 0.08, y - s * 0.1); g.lineTo(x + s * 0.3, y); g.moveTo(...p[2]!); g.lineTo(x - s * 0.35, y - s * 0.05); g.stroke();
  if (snow) { g.beginPath(); g.moveTo(...p[1]!); for (let i = 2; i < 7; i++) g.lineTo(...p[i]!); g.quadraticCurveTo(x, y - s * 0.42, p[1]![0], p[1]![1]); g.fillStyle = `rgba(236,241,245,${snow})`; g.fill(); }
}
function tuft(g: G, x: number, y: number, s: number, col: string, r: () => number): void { g.strokeStyle = col; g.lineWidth = Math.max(0.6, s * 0.09); g.beginPath(); for (let i = 0; i < 5; i++) { const d = (i - 2) * s * 0.16; g.moveTo(x + d * 0.6, y); g.quadraticCurveTo(x + d, y - s * 0.5, x + d * 1.9 + (r() - 0.5) * s * 0.3, y - s * (0.7 + r() * 0.4)); } g.stroke(); }
function hut(g: G, x: number, y: number, s: number, haze: string): void { const wall = mixc('#8a7a62', haze, 0.4); const roof = mixc('#5a4c40', haze, 0.35); g.fillStyle = wall; g.fillRect(x - s * 0.5, y - s * 0.36, s, s * 0.36); g.beginPath(); g.moveTo(x - s * 0.68, y - s * 0.32); g.quadraticCurveTo(x - s * 0.3, y - s * 0.5, x - s * 0.24, y - s * 0.72); g.lineTo(x + s * 0.24, y - s * 0.72); g.quadraticCurveTo(x + s * 0.3, y - s * 0.5, x + s * 0.68, y - s * 0.32); g.closePath(); g.fillStyle = roof; g.fill(); }

export function paintBackdrop(g: G, o: Ground, siege: { side: 1 | -1; x: (y: number) => number } | null): void {
  const { W, H, horizon, top, look } = o; const sky = SKY[look.light]; const gray = look.weather === 'clear' ? 0 : look.weather === 'wind' ? 0.2 : look.weather === 'cloudy' ? 0.45 : look.weather === 'fog' ? 0.6 : 0.65;
  const dim = look.weather === 'rain' ? 0.22 : 0; const skyTop = mixc(mixc(sky.top, '#8d949a', gray), '#1c2026', dim); const haze = mixc(mixc(sky.low, '#b9bdbd', gray), '#3a4046', dim * 1.3);
  const e = EARTH[look.scenery]; const isSnow = look.scenery === 'snow'; const sn = isSnow ? 1 : 0; const r = lcg(o.seed + 17);
  const gs = g.createLinearGradient(0, 0, 0, horizon); gs.addColorStop(0, skyTop); gs.addColorStop(1, haze); g.fillStyle = gs; g.fillRect(0, 0, W, horizon + 60);
  // 日与光晕
  const sx = W * (look.light === 'dawn' ? 0.2 : look.light === 'dusk' ? 0.8 : 0.66); const sy = horizon * (look.light === 'day' ? 0.2 : 0.62); const sa = 1 - gray;
  const gl = g.createRadialGradient(sx, sy, 0, sx, sy, W * 0.34); gl.addColorStop(0, sky.sun + 0.75 * sa + ')'); gl.addColorStop(0.08, sky.sun + 0.42 * sa + ')'); gl.addColorStop(1, sky.sun + '0)'); g.fillStyle = gl; g.fillRect(0, 0, W, horizon + 40);
  clouds(g, o, gray, look.weather === 'rain' ? 'rgba(86,92,100,' : look.light === 'dusk' ? 'rgba(232,186,158,' : 'rgba(244,246,246,');
  // 远山三重
  const m = look.scenery === 'hill' ? 1.55 : look.scenery === 'forest' ? 0.85 : look.scenery === 'snow' ? 1.3 : 0.9; const rockc = isSnow ? '#6d7a88' : look.scenery === 'hill' ? '#5f5a58' : '#56645f';
  ridge(g, W, horizon + 4, horizon * 0.62 * m, 0.0052, o.seed + 1, mixc(rockc, haze, 0.72), haze, Math.max(sn, 0.35));
  ridge(g, W, horizon + 8, horizon * 0.44 * m, 0.0085, o.seed + 2, mixc(rockc, haze, 0.48), mixc(haze, e.far, 0.4), sn);
  ridge(g, W, horizon + 12, horizon * 0.25 * m, 0.013, o.seed + 3, mixc(mixc(rockc, e.near, 0.35), haze, 0.24), mixc(haze, e.far, 0.7), sn * 0.9);
  // 地面
  const gg = g.createLinearGradient(0, horizon, 0, H); gg.addColorStop(0, mixc(e.far, haze, 0.42)); gg.addColorStop(0.16, e.far); gg.addColorStop(0.45, e.mid); gg.addColorStop(1, mixc(e.near, '#16140e', 0.12)); g.fillStyle = gg; g.fillRect(0, horizon + 6, W, H);
  const depth = (y: number) => Math.max(0.12, (y - horizon) / (H - horizon));
  for (let i = 0; i < 420; i++) { const y = horizon + 8 + Math.pow(r(), 0.75) * (H - horizon); const d = depth(y); const x = r() * W; const c = r() < 0.4 ? e.soil : r() < 0.6 ? mixc(e.mid, '#14140e', 0.25) : mixc(e.mid, '#efe6c6', 0.25); g.globalAlpha = 0.05 + r() * 0.1; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, (40 + r() * 150) * d, (4 + r() * 14) * d, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
  // 中景
  const treeLine = (n: number, y0: number, h: number, kind: 'pine' | 'leaf' | 'bare') => { const xs = Array.from({ length: n }, () => r() * (W + 60) - 30).sort((a, b) => a - b); for (const x of xs) { const y = y0 + r() * 7; const hh = h * (0.7 + r() * 0.6); const c = mixc(look.scenery === 'forest' ? '#3f5136' : isSnow ? '#3f4f4a' : '#4c5a3c', haze, h < 40 ? 0.42 : 0.16); if (kind === 'pine') pine(g, x, y, hh, c, isSnow ? 0.85 : 0, r); else if (kind === 'leaf') broadleaf(g, x, y, hh, c, r); else { g.strokeStyle = mixc('#4a4038', haze, 0.25); bare(g, x, y, hh * 0.32, -1.57 + (r() - 0.5) * 0.2, hh * 0.05, r); } } };
  if (look.scenery === 'plain') { treeLine(16, horizon + 12, 24, 'leaf'); for (let i = 0; i < 6; i++) hut(g, W * (0.12 + r() * 0.76), horizon + 17 + r() * 6, 20 + r() * 9, haze); g.strokeStyle = mixc('#a8935f', haze, 0.25); for (let i = 0; i < 9; i++) { const y = horizon + 16 + i * 2.8; g.globalAlpha = 0.28; g.lineWidth = 1.3; g.beginPath(); g.moveTo(W * 0.52, y); g.lineTo(W * (0.98 + i * 0.01), y + 1.4); g.stroke(); } g.globalAlpha = 1; treeLine(5, top - 6, 58, 'leaf'); }
  if (look.scenery === 'forest') { treeLine(64, horizon + 10, 46, 'pine'); treeLine(34, horizon + 22, 74, 'leaf'); treeLine(26, top - 4, 112, 'pine'); }
  if (look.scenery === 'hill') { for (let i = 0; i < 9; i++) { const x = r() * W; rock(g, x, horizon + 22 + r() * 14, 34 + r() * 60, mixc('#7a7164', haze, 0.3), 0, r); } treeLine(16, horizon + 20, 40, 'pine'); for (let i = 0; i < 12; i++) rock(g, r() * W, top - 8 + r() * 12, 10 + r() * 22, '#777063', 0, r); }
  if (look.scenery === 'snow') { treeLine(26, horizon + 14, 40, 'pine'); treeLine(9, horizon + 24, 74, 'bare'); treeLine(10, top - 6, 82, 'pine'); for (let i = 0; i < 6; i++) rock(g, r() * W, top - 4 + r() * 8, 8 + r() * 14, '#6f747a', 0.9, r); }
  if (look.scenery === 'river') {
    treeLine(22, horizon + 10, 26, 'leaf'); const y0 = horizon + 15; const y1 = top + 6; const n = noise1(o.seed + 8);
    g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= W; x += 16) g.lineTo(x, y0 + n(x * 0.01) * 4); for (let x = W; x >= 0; x -= 16) g.lineTo(x, y1 - 10 + n(x * 0.012 + 40) * 20); g.closePath(); const gw = g.createLinearGradient(0, y0, 0, y1); gw.addColorStop(0, mixc(haze, '#8da0a4', 0.35)); gw.addColorStop(1, mixc('#4e666c', haze, 0.22)); g.fillStyle = gw; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 150; i++) { const y = y0 + r() * (y1 - y0); const x = r() * W; const w = (20 + r() * 70) * (0.4 + (y - y0) / (y1 - y0)); g.strokeStyle = r() < 0.55 ? 'rgba(240,244,240,0.22)' : 'rgba(30,46,50,0.2)'; g.lineWidth = 0.8 + r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + 1.6, x + w, y); g.stroke(); } g.restore();
    for (let i = 0; i < 80; i++) { const x = r() * W; const y = y1 - 6 + n(x * 0.012 + 40) * 14 + r() * 6; g.strokeStyle = r() < 0.5 ? '#6d7345' : '#8c8455'; g.lineWidth = 1.1; g.beginPath(); for (let k = 0; k < 4; k++) { g.moveTo(x + k * 2, y); g.quadraticCurveTo(x + k * 2 + 2, y - 14, x + k * 3 + 3, y - 22 - r() * 9); } g.stroke(); }
  }
  // 战场地面：车辙、草丛、碎石、水洼
  g.save(); g.beginPath(); g.rect(0, top, W, H - top); g.clip();
  for (let i = 0; i < 7; i++) { const y = top + r() * (H - top); g.strokeStyle = mixc(e.soil, '#1b160e', isSnow ? 0.1 : 0.3); g.globalAlpha = 0.16; g.lineWidth = 2 + 3 * depth(y); g.beginPath(); g.moveTo(-20, y); g.bezierCurveTo(W * 0.3, y + 16 * (r() - 0.5), W * 0.6, y + 22 * (r() - 0.5), W + 20, y + 12 * (r() - 0.5)); g.stroke(); } g.globalAlpha = 1;
  if (look.weather === 'rain' || look.scenery === 'river') for (let i = 0; i < 16; i++) { const y = top + 10 + r() * (H - top); const d = depth(y); g.fillStyle = mixc('#5a6a6c', haze, 0.3); g.globalAlpha = 0.4; g.beginPath(); g.ellipse(r() * W, y, (18 + r() * 50) * d, (3 + r() * 6) * d, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
  const nT = look.scenery === 'hill' ? 260 : isSnow ? 120 : 620; for (let i = 0; i < nT; i++) { const y = top + r() * (H - top); const d = depth(y); tuft(g, r() * W, y, (6 + r() * 8) * (0.5 + d), e.tuft[Math.floor(r() * 3)]!, r); }
  const nR = look.scenery === 'hill' ? 90 : 22; for (let i = 0; i < nR; i++) { const y = top + r() * (H - top); rock(g, r() * W, y, (2 + r() * 6) * (0.5 + depth(y)), isSnow ? '#7a8086' : '#7c7466', isSnow ? 0.7 : 0, r); }
  if (look.scenery === 'forest') for (let i = 0; i < 46; i++) { const y = top + r() * (H - top); g.fillStyle = r() < 0.6 ? 'rgba(16,22,10,0.16)' : 'rgba(236,226,160,0.08)'; g.beginPath(); g.ellipse(r() * W, y, 40 + r() * 80, 7 + r() * 12, 0, 0, 7); g.fill(); }
  if (isSnow) for (let i = 0; i < 40; i++) { const y = top + r() * (H - top); const x = r() * W; const w = 60 + r() * 160; const gr = g.createLinearGradient(0, y - 5, 0, y + 6); gr.addColorStop(0, 'rgba(250,252,254,0.5)'); gr.addColorStop(1, 'rgba(120,138,156,0.16)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w, 5, 0, 0, 7); g.fill(); }
  g.restore();
  if (siege) paintCity(g, o, siege, haze, sn);
  // 地平线薄雾与整体光色
  const hz = g.createLinearGradient(0, horizon - 26, 0, horizon + 46); const hc = hex(haze); const fa = look.weather === 'fog' ? 0.7 : 0.34; hz.addColorStop(0, `rgba(${hc},0)`); hz.addColorStop(0.5, `rgba(${hc},${fa})`); hz.addColorStop(1, `rgba(${hc},0)`); g.fillStyle = hz; g.fillRect(0, horizon - 26, W, 72);
  const tone = look.light === 'dusk' ? 'rgba(150,72,30,0.13)' : look.light === 'dawn' ? 'rgba(220,160,90,0.09)' : look.weather === 'rain' ? 'rgba(24,34,46,0.2)' : 'rgba(0,0,0,0)'; g.fillStyle = tone; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H * 0.52, H * 0.5, W / 2, H * 0.52, W * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(8,8,12,0.4)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}

/** 城内：夯土街面与层叠屋顶 */
function paintCity(g: G, o: Ground, s: { side: 1 | -1; x: (y: number) => number }, haze: string, snow: number): void {
  const r = lcg(o.seed + 41); const { W, H, top } = o; const edge = s.side === 1 ? W : 0;
  g.save(); g.beginPath(); g.moveTo(s.x(top - 40), top - 40); g.lineTo(edge, top - 40); g.lineTo(edge, H); g.lineTo(s.x(H), H); g.closePath(); g.clip();
  g.fillStyle = snow ? 'rgba(150,154,156,0.75)' : 'rgba(118,106,86,0.78)'; g.fillRect(0, top - 6, W, H); g.strokeStyle = 'rgba(40,34,26,0.18)'; g.lineWidth = 1; for (let y = top; y < H; y += 11) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (y * 7) % 40; x < W; x += 40) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + 11); g.stroke(); } } g.restore();
  const house = (x: number, y: number, w: number, h: number, storeys: number, k: number) => {
    const wall = mixc('#7d6a55', haze, k); const roof = mixc('#474650', haze, k); const wood = mixc('#5a3a2a', haze, k);
    for (let i = 0; i < storeys; i++) {
      const ww = w * (1 - i * 0.2); const y0 = y - i * h * 0.98; g.fillStyle = wall; g.fillRect(x - ww / 2, y0 - h * 0.58, ww, h * 0.58); g.fillStyle = wood; for (let c = 0; c <= 4; c++) g.fillRect(x - ww / 2 + (ww * c) / 4 - 1, y0 - h * 0.58, 2, h * 0.58); g.fillStyle = 'rgba(20,14,10,0.45)'; for (let c = 0; c < 4; c++) g.fillRect(x - ww / 2 + (ww * (c + 0.25)) / 4, y0 - h * 0.44, ww / 8, h * 0.26);
      roofShape(g, x, y0 - h * 0.55, ww * 1.32, h * 0.46, roof, snow);
    }
  };
  const lo = s.side === 1 ? s.x(top) + 30 : -10; const hi = s.side === 1 ? W + 10 : s.x(top) - 30;
  for (let row = 0; row < 3; row++) for (let x = lo + r() * 30; x < hi; x += 46 + r() * 26) house(x, top - 26 + row * 11, 46 + r() * 22, 30 + row * 5, r() < 0.16 ? 2 : 1, 0.45 - row * 0.15);
  if (hi - lo > 160) house(lo + (hi - lo) * 0.62, top - 18, 92, 44, 3, 0.2);
}
/** 翘檐屋顶 */
export function roofShape(g: G, x: number, y: number, w: number, h: number, col: string, snow = 0): void {
  g.beginPath(); g.moveTo(x - w / 2, y - h * 0.08); g.quadraticCurveTo(x - w * 0.36, y + h * 0.02, x - w * 0.28, y - h * 0.36); g.quadraticCurveTo(x - w * 0.24, y - h * 0.8, x - w * 0.2, y - h); g.lineTo(x + w * 0.2, y - h); g.quadraticCurveTo(x + w * 0.24, y - h * 0.8, x + w * 0.28, y - h * 0.36); g.quadraticCurveTo(x + w * 0.36, y + h * 0.02, x + w / 2, y - h * 0.08); g.lineTo(x + w * 0.44, y + h * 0.1); g.lineTo(x - w * 0.44, y + h * 0.1); g.closePath();
  const gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, mixc(col, '#f0f0f0', 0.14)); gr.addColorStop(1, mixc(col, '#08080a', 0.4)); g.fillStyle = gr; g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(12,10,10,0.7)'; g.stroke();
  g.strokeStyle = 'rgba(8,8,10,0.35)'; g.lineWidth = 0.7; const n = Math.max(5, Math.round(w / 7)); for (let i = 1; i < n; i++) { const t = i / n - 0.5; g.beginPath(); g.moveTo(x + t * w * 0.4, y - h * 0.96); g.quadraticCurveTo(x + t * w * 0.52, y - h * 0.4, x + t * w * 0.9, y + h * 0.04); g.stroke(); }
  g.fillStyle = mixc(col, '#0a0a0c', 0.35); g.fillRect(x - w * 0.22, y - h * 1.07, w * 0.44, h * 0.12);
  if (snow) { g.fillStyle = 'rgba(236,241,245,0.8)'; g.beginPath(); g.moveTo(x - w * 0.21, y - h * 1.08); g.lineTo(x + w * 0.21, y - h * 1.08); g.quadraticCurveTo(x + w * 0.24, y - h * 0.6, x + w * 0.36, y - h * 0.2); g.quadraticCurveTo(x, y - h * 0.42, x - w * 0.36, y - h * 0.2); g.quadraticCurveTo(x - w * 0.24, y - h * 0.6, x - w * 0.21, y - h * 1.08); g.fill(); }
}

export interface WallGeo { P: (y: number, dx?: number, up?: number) => P; h: number; walk: number; side: 1 | -1; y0: number; y1: number; gateY: number; k: number; color: string; snow: number }
/** 城墙背层：马道与内侧女墙（守军立于其上） */
export function paintWallBack(g: G, w: WallGeo): void {
  const { P, h, walk, side, y0, y1 } = w; const a = P(y0, 0, h); const b = P(y1, 0, h); const c = P(y1, side * walk, h); const d = P(y0, side * walk, h);
  const c2 = P(y1, side * walk); const d2 = P(y0, side * walk); g.beginPath(); g.moveTo(...d); g.lineTo(...c); g.lineTo(...c2); g.lineTo(...d2); g.closePath(); g.fillStyle = '#4b463d'; g.fill();
  g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath(); g.fillStyle = w.snow ? '#b4babd' : '#8b8371'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#2a261f'; g.stroke();
  g.strokeStyle = 'rgba(40,34,26,0.3)'; g.lineWidth = 0.8; for (let y = y0; y < y1; y += 13) { g.beginPath(); g.moveTo(...P(y, 0, h)); g.lineTo(...P(y, side * walk, h)); g.stroke(); }
}
/** 城墙正面：砖面、垛口、马面、城楼 */
export function paintWallFront(g: G, w: WallGeo): void {
  const { P, h, y0, y1, k } = w; const quad = (ya: number, yb: number, u0: number, u1: number, dx = 0) => { g.beginPath(); g.moveTo(...P(ya, dx, u0)); g.lineTo(...P(yb, dx, u0)); g.lineTo(...P(yb, dx, u1)); g.lineTo(...P(ya, dx, u1)); g.closePath(); };
  const face = (ya: number, yb: number, dx: number, H: number, seed: number) => {
    quad(ya, yb, 0, H, dx); const t = P(ya, dx, H); const bt = P(yb, dx, 0); const gr = g.createLinearGradient(t[0], t[1], bt[0], bt[1]); gr.addColorStop(0, '#827a69'); gr.addColorStop(0.55, '#726a5a'); gr.addColorStop(1, '#4d463b'); g.fillStyle = gr; g.fill(); g.save(); g.clip(); const r = lcg(seed);
    const rows = 11; for (let i = 0; i < rows; i++) { const u = (H * i) / rows; const uh = H / rows; g.strokeStyle = 'rgba(28,24,18,0.42)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(...P(ya, dx, u)); g.lineTo(...P(yb, dx, u)); g.stroke(); for (let y = ya + (i % 2 ? 5 : 0); y < yb; y += 10) { g.beginPath(); g.moveTo(...P(y, dx, u)); g.lineTo(...P(y, dx, u + uh)); g.stroke(); if (r() < 0.3) { quad(y, Math.min(yb, y + 10), u, u + uh, dx); g.fillStyle = r() < 0.5 ? 'rgba(20,18,14,0.16)' : 'rgba(255,246,220,0.09)'; g.fill(); } } }
    for (let i = 0; i < (yb - ya) / 14; i++) { const y = ya + r() * (yb - ya); const p = P(y, dx, H); g.fillStyle = 'rgba(24,26,18,0.16)'; g.fillRect(p[0], p[1], 3 + r() * 5, H * (0.3 + r() * 0.6) * k); } g.restore(); quad(ya, yb, 0, H, dx); g.strokeStyle = '#211d17'; g.lineWidth = 1.2; g.stroke();
  };
  const merlons = (ya: number, yb: number, dx: number, H: number) => { quad(ya, yb, H, H + 4, dx); g.fillStyle = '#7d7564'; g.fill(); for (let y = ya; y < yb - 4; y += 12) { quad(y, y + 7.5, H, H + 13, dx); g.fillStyle = '#8b8370'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = '#241f18'; g.stroke(); if (w.snow) { quad(y, y + 7.5, H + 11, H + 14, dx); g.fillStyle = '#e8edf0'; g.fill(); } } };
  const out = -w.side; face(y0, y1, 0, h, 3); merlons(y0, y1, 0, h);
  // 马面（突出的墩台）与角楼
  const bastion = (y: number, half: number, H: number) => { const dx = out * 10; g.beginPath(); g.moveTo(...P(y - half, 0, 0)); g.lineTo(...P(y - half, dx, 0)); g.lineTo(...P(y - half, dx, H)); g.lineTo(...P(y - half, 0, H)); g.closePath(); g.fillStyle = '#8a8270'; g.fill(); face(y - half, y + half, dx, H, y + 9); g.beginPath(); g.moveTo(...P(y - half, 0, H)); g.lineTo(...P(y + half, 0, H)); g.lineTo(...P(y + half, dx, H)); g.lineTo(...P(y - half, dx, H)); g.closePath(); g.fillStyle = '#8f8775'; g.fill(); merlons(y - half, y + half, dx, H); };
  bastion(y0 + 26, 17, h + 4); bastion(w.gateY - 92, 15, h + 3); bastion(w.gateY + 92, 15, h + 3); bastion(y1 - 22, 17, h + 4);
  const turret = (y: number, s: number, st: number) => { const c = P(y, w.side * w.walk * 0.45, h + 2); for (let i = 0; i < st; i++) { const ww = s * (1 - i * 0.2); const yy = c[1] - i * s * 0.44; g.fillStyle = '#6a3b2c'; g.fillRect(c[0] - ww / 2, yy - s * 0.3, ww, s * 0.3); g.fillStyle = '#4a2820'; for (let q = 0; q <= 5; q++) g.fillRect(c[0] - ww / 2 + (ww * q) / 5 - 1.4, yy - s * 0.3, 2.8, s * 0.3); g.fillStyle = 'rgba(248,204,120,0.3)'; for (let q = 0; q < 5; q++) g.fillRect(c[0] - ww / 2 + (ww * (q + 0.28)) / 5, yy - s * 0.24, ww * 0.09, s * 0.16); roofShape(g, c[0], yy - s * 0.28, ww * 1.42, s * 0.24, '#454853', w.snow); } g.fillStyle = w.color; const top = c[1] - st * s * 0.44 - s * 0.12; g.fillStyle = '#5a4632'; g.fillRect(c[0] - 1, top - 30 * k, 2, 34 * k); g.fillStyle = mixc(w.color, '#4a4038', 0.25); g.beginPath(); g.moveTo(c[0] + 1, top - 30 * k); g.quadraticCurveTo(c[0] + 14 * k, top - 34 * k, c[0] + 28 * k, top - 26 * k); g.lineTo(c[0] + 26 * k, top - 14 * k); g.quadraticCurveTo(c[0] + 12 * k, top - 20 * k, c[0] + 1, top - 15 * k); g.closePath(); g.fill(); };
  turret(y0 + 26, 54 * k, 1); turret(w.gateY, 128 * k, 2); turret(y1 - 22, 60 * k, 1);
}
/** 城门（逐帧绘制：完好、受创、洞开） */
export function paintGate(g: G, w: WallGeo, frac: number, broken: boolean, flash: number): void {
  const { P, gateY } = w; const out = -w.side * 3; const half = 32; const H = w.h * 0.72; const arch = (hf: number, H2: number) => { g.beginPath(); g.moveTo(...P(gateY - hf, out, 0)); g.lineTo(...P(gateY - hf, out, H2 * 0.62)); const a = P(gateY - hf * 0.6, out, H2 * 1.04); const b = P(gateY + hf * 0.6, out, H2 * 1.04); const c = P(gateY + hf, out, H2 * 0.62); g.bezierCurveTo(...a, ...b, ...c); g.lineTo(...P(gateY + hf, out, 0)); g.closePath(); };
  arch(half + 7, H + 7); g.fillStyle = '#968d79'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#221d16'; g.stroke();
  arch(half, H); if (broken) { const c = P(gateY, out, H * 0.4); const gr = g.createRadialGradient(c[0], c[1], 4, c[0], c[1], 70 * w.k); gr.addColorStop(0, '#6a5a44'); gr.addColorStop(1, '#17120d'); g.fillStyle = gr; g.fill(); }
  else { g.fillStyle = flash > 0 ? '#a87c4e' : '#583822'; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(20,12,6,0.6)'; g.lineWidth = 1; for (let y = gateY - half; y <= gateY + half; y += 8) { g.beginPath(); g.moveTo(...P(y, out, 0)); g.lineTo(...P(y, out, H * 1.1)); g.stroke(); } g.lineWidth = 3.4 * w.k; g.strokeStyle = '#4d4f54'; for (const u of [0.16, 0.42, 0.68]) { g.beginPath(); g.moveTo(...P(gateY - half, out, H * u)); g.lineTo(...P(gateY + half, out, H * u)); g.stroke(); } g.fillStyle = '#8d8a80'; for (const u of [0.16, 0.42, 0.68]) for (let y = gateY - half + 5; y < gateY + half; y += 9) { const p = P(y, out, H * u); g.beginPath(); g.arc(p[0], p[1], 1.5 * w.k, 0, 7); g.fill(); } g.strokeStyle = '#0d0906'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(...P(gateY, out, 0)); g.lineTo(...P(gateY, out, H * 1.1)); g.stroke();
    const r = lcg(7); const n = Math.floor((1 - frac) * 14); g.strokeStyle = 'rgba(8,5,3,0.9)'; for (let i = 0; i < n; i++) { const y = gateY + (r() - 0.5) * half * 1.8; const u = r() * H * 0.8; g.lineWidth = 1 + r() * 1.8; g.beginPath(); g.moveTo(...P(y, out, u)); g.lineTo(...P(y + (r() - 0.5) * 12, out, u + 9)); g.lineTo(...P(y + (r() - 0.5) * 16, out, u + 19)); g.stroke(); } g.restore(); }
  arch(half, H); g.lineWidth = 1.4; g.strokeStyle = '#15100b'; g.stroke();
  if (broken) { const r = lcg(19); for (let i = 0; i < 12; i++) { const p = P(gateY + (r() - 0.5) * half * 2.3, out * (1 + r() * 7), 0); g.save(); g.translate(...p); g.rotate((r() - 0.5) * 2.4); g.fillStyle = r() < 0.6 ? '#4c3220' : '#6f6858'; g.fillRect(-9 * w.k, -2.4, 18 * w.k * (0.5 + r()), 4); g.restore(); } }
}
/** 云梯：倚在城墙外侧 */
export function paintLadder(g: G, w: WallGeo, y: number): void {
  const out = -w.side; const a = w.P(y, out * 30, 0); const b = w.P(y + 1, out * 1, w.h + 9); const dx = 4.4 * w.k; g.lineCap = 'round';
  for (const s of [-dx, dx]) { g.strokeStyle = '#1c150d'; g.lineWidth = 3.4 * w.k; g.beginPath(); g.moveTo(a[0] + s, a[1]); g.lineTo(b[0] + s * 0.8, b[1]); g.stroke(); g.strokeStyle = '#7d6242'; g.lineWidth = 2 * w.k; g.stroke(); }
  g.strokeStyle = '#8d7250'; g.lineWidth = 1.5 * w.k; for (let i = 1; i < 14; i++) { const t = i / 14; const x = a[0] + (b[0] - a[0]) * t; const yy = a[1] + (b[1] - a[1]) * t; g.beginPath(); g.moveTo(x - dx, yy); g.lineTo(x + dx, yy); g.stroke(); }
}

/** 天气：逐帧叠加 */
export function paintWeather(g: G, W: number, H: number, look: BattleLook, t: number, dense: number): void {
  const n = Math.round((look.weather === 'rain' ? 170 : look.weather === 'snow' ? 150 : 40) * dense); const f = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  if (look.weather === 'rain') { g.strokeStyle = 'rgba(206,218,226,0.26)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < n; i++) { const sp = 620 + f(i, 3) * 300; const y = (f(i, 1) * H + t * sp) % (H + 40) - 20; const x = (f(i, 2) * (W + 200) - y * 0.22 + W + 200) % (W + 200) - 60; g.moveTo(x, y); g.lineTo(x - 3.6, y + 15); } g.stroke(); }
  else if (look.weather === 'snow') { g.fillStyle = 'rgba(246,249,252,0.78)'; g.beginPath(); for (let i = 0; i < n; i++) { const s = 0.8 + f(i, 5) * 1.8; const y = (f(i, 1) * H + t * (26 + s * 22)) % (H + 10) - 5; const x = (f(i, 2) * W + Math.sin(t * 0.8 + i) * 16 - t * 18 * s + W * 50) % W; g.moveTo(x + s, y); g.arc(x, y, s, 0, 7); } g.fill(); }
  else if (look.weather === 'fog') { for (let i = 0; i < 7; i++) { const x = ((f(i, 1) * W * 1.6 + t * (7 + i * 2)) % (W * 1.6)) - W * 0.3; const y = H * (0.24 + f(i, 2) * 0.5); const rr = W * 0.24; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(206,212,212,0.2)'); gr.addColorStop(1, 'rgba(206,212,212,0)'); g.fillStyle = gr; g.save(); g.translate(0, y * 0.72); g.scale(1, 0.28); g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.restore(); } }
  else if (look.weather === 'wind') { g.fillStyle = look.scenery === 'snow' ? 'rgba(240,245,250,0.5)' : 'rgba(190,164,110,0.55)'; for (let i = 0; i < n; i++) { const x = (f(i, 1) * W + t * (150 + f(i, 3) * 120)) % (W + 20) - 10; const y = f(i, 2) * H + Math.sin(t * 2 + i) * 12; g.save(); g.translate(x, y); g.rotate(t * 3 + i); g.fillRect(-2, -0.8, 4, 1.6); g.restore(); } }
}
export const SCENERY_NAME = { plain: '平原', hill: '山地', forest: '林地', river: '水边', snow: '雪原' } as const;
export const WEATHER_NAME = { clear: '晴', cloudy: '阴', rain: '雨', fog: '雾', snow: '雪', wind: '风' } as const;
export const LIGHT_NAME = { dawn: '清晨', day: '白昼', dusk: '黄昏' } as const;
