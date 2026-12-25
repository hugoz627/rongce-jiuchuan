/**
 * 立绘渲染器：写实比例的古代战争风格半身像（全部由 Canvas 代码绘制）。
 * 母版尺寸 320×400；光源在左上，面部有明暗分面，布料与甲胄有质感，整体低饱和。
 */
import { Rng } from '../core/rng';
import type { PortraitDesign, HairColor } from '../data/portraits';

export const PW = 320;
export const PH = 400;

const SKINS = ['#e6cdb6', '#d6b08c', '#bf9270', '#a47855', '#85593f', '#684536'];
const HAIRS: Record<HairColor, string> = { black: '#1b1714', brown: '#3a2a1e', salt: '#5a5754', grey: '#8d8d90', white: '#cfd0d2' };

type RGB = [number, number, number];
const toRGB = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const css = (c: RGB, a = 1) => `rgba(${cl(c[0])},${cl(c[1])},${cl(c[2])},${a})`;
const mix = (a: string, b: string, t: number): string => { const x = toRGB(a); const y = toRGB(b); const o = [0, 1, 2].map((i) => cl(x[i]! + (y[i]! - x[i]!) * t)); return '#' + o.map((v) => v.toString(16).padStart(2, '0')).join(''); };
const dark = (c: string, t: number) => mix(c, '#0a0a0c', t);
const light = (c: string, t: number) => mix(c, '#ffffff', t);
const rgba = (c: string, a: number) => css(toRGB(c), a);

export function renderPortrait(g: CanvasRenderingContext2D, d: PortraitDesign): void {
  const rng = new Rng(d.seed * 7919 + 3);
  const skin = SKINS[Math.min(5, d.skin)]!;
  const skinLo = dark(skin, 0.32);
  const hairC = HAIRS[d.hairColor];
  const yaw = d.yaw;
  const ay = Math.abs(yaw);
  const bodyCx = 160 + yaw * 14;
  const cx = 160 + yaw * 12;
  const W0 = 60 * d.faceW;
  const wl = W0 * (1 - 0.26 * Math.max(0, -yaw) + 0.05 * Math.max(0, yaw));
  const wr = W0 * (1 - 0.26 * Math.max(0, yaw) + 0.05 * Math.max(0, -yaw));
  const top = 74 - (d.faceLen - 1) * 40;
  const eyeY = 142 + (d.faceLen - 1) * 24;
  const noseY = eyeY + 38 * d.noseLen;
  const mouthY = noseY + 20;
  const chinY = 226 + (d.faceLen - 1) * 70;
  const jawW = { narrow: 0.6, oval: 0.72, square: 0.9, strong: 0.95, round: 0.82 }[d.jaw];
  const chinW = { narrow: 12, oval: 17, square: 25, strong: 29, round: 24 }[d.jaw] * (d.female ? 0.85 : 1);
  const age = d.age;

  // ---------------- 背景 ----------------
  drawBackground(g, d, rng);

  // ---------------- 后层：披风、长发 ----------------
  if (d.acc.includes('cape')) {
    g.fillStyle = dark(d.main, 0.25);
    g.beginPath(); g.moveTo(bodyCx - 70, 250); g.quadraticCurveTo(bodyCx - 150, 300, bodyCx - 150, 400); g.lineTo(bodyCx + 150, 400); g.quadraticCurveTo(bodyCx + 150, 300, bodyCx + 70, 250); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 330, 320, 70);
  }
  const longHair = d.hair === 'long' || (d.female && (d.hair === 'bun' || d.hair === 'ponytail') && false);
  if (longHair) {
    const hg = g.createLinearGradient(0, 80, 0, 360);
    hg.addColorStop(0, light(hairC, 0.04)); hg.addColorStop(1, dark(hairC, 0.3));
    g.fillStyle = hg;
    g.beginPath(); g.moveTo(cx - wl * 1.05, 120); g.bezierCurveTo(cx - wl * 1.6, 200, cx - wl * 1.5, 320, cx - wl * 1.3, 380);
    g.lineTo(cx + wr * 1.3, 380); g.bezierCurveTo(cx + wr * 1.5, 320, cx + wr * 1.6, 200, cx + wr * 1.05, 120); g.closePath(); g.fill();
  }
  if (d.hair === 'ponytail') {
    const hg = g.createLinearGradient(0, 80, 0, 330);
    hg.addColorStop(0, hairC); hg.addColorStop(1, dark(hairC, 0.3));
    g.fillStyle = hg;
    const sx = yaw >= 0 ? -1 : 1;
    g.beginPath(); g.moveTo(cx + sx * 30, 92); g.bezierCurveTo(cx + sx * 120, 80, cx + sx * 130, 220, cx + sx * 96, 330);
    g.bezierCurveTo(cx + sx * 80, 250, cx + sx * 60, 160, cx + sx * 20, 120); g.closePath(); g.fill();
    strands(g, rng, cx + sx * 30, 100, cx + sx * 98, 320, 26, hairC, 14);
  }
  if (d.attire === 'fur' || d.acc.includes('cape')) { /* 披风在躯干层处理 */ }

  // ---------------- 躯干与服饰 ----------------
  g.save(); g.translate(0, -20);
  drawBody(g, d, rng, bodyCx, skin);
  g.restore();

  // ---------------- 颈 ----------------
  const neckW = (d.female ? 21 : 28) * (0.92 + d.cheek * 0.2);
  const neckGrad = g.createLinearGradient(bodyCx - neckW, 0, bodyCx + neckW, 0);
  neckGrad.addColorStop(0, skin); neckGrad.addColorStop(1, skinLo);
  g.fillStyle = neckGrad;
  g.beginPath(); g.moveTo(cx - neckW, chinY - 30); g.lineTo(bodyCx - neckW * 1.25, 270); g.lineTo(bodyCx + neckW * 1.25, 270); g.lineTo(cx + neckW, chinY - 30); g.closePath(); g.fill();
  // 颈下阴影与胸锁乳突肌
  const ns = g.createLinearGradient(0, chinY - 10, 0, chinY + 44);
  ns.addColorStop(0, 'rgba(20,10,5,0.55)'); ns.addColorStop(1, 'rgba(20,10,5,0)');
  g.fillStyle = ns; g.fillRect(cx - neckW - 2, chinY - 12, neckW * 2 + 4, 56);
  if (!d.female && age > 30) {
    g.strokeStyle = 'rgba(40,20,10,0.22)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - neckW * 0.6, chinY + 10); g.lineTo(bodyCx - 8, 262); g.moveTo(cx + neckW * 0.6, chinY + 10); g.lineTo(bodyCx + 8, 262); g.stroke();
  }
  g.save(); g.translate(0, -20); drawCollar(g, d, bodyCx, neckW); g.restore();

  // ---------------- 耳 ----------------
  for (const s of [-1, 1]) {
    const far = s * yaw > 0.5;
    if (far) continue;
    const ex = cx + s * (s < 0 ? wl : wr) * 1.0;
    g.fillStyle = s * yaw > 0 ? skinLo : skin;
    g.beginPath(); g.ellipse(ex + s * 3, eyeY + 14, 9, 17, s * 0.1, 0, 7); g.fill();
    g.strokeStyle = 'rgba(60,30,15,0.35)'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(ex + s * 4, eyeY + 14, 4.5, 10, s * 0.1, 0.4, 5.4); g.stroke();
    if (d.acc.includes('earring')) { g.fillStyle = '#d4b064'; g.beginPath(); g.arc(ex + s * 3, eyeY + 34, 3.4, 0, 7); g.fill(); }
  }

  // ---------------- 脸 ----------------
  const facePath = new Path2D();
  const fy = (v: number) => v;
  facePath.moveTo(cx, top);
  facePath.bezierCurveTo(cx - wl * 0.55, top, cx - wl * 0.94, fy(top + 20), cx - wl * 0.92, fy(eyeY - 22));
  facePath.bezierCurveTo(cx - wl * 1.02, eyeY - 4, cx - wl * 1.0, eyeY + 28, cx - wl * jawW, eyeY + 52 + (d.faceLen - 1) * 30);
  facePath.bezierCurveTo(cx - wl * jawW * 0.9, chinY - 18, cx - chinW * 1.5, chinY - 6, cx - chinW, chinY);
  facePath.quadraticCurveTo(cx, chinY + (d.jaw === 'strong' || d.jaw === 'square' ? 4 : 10), cx + chinW, chinY);
  facePath.bezierCurveTo(cx + chinW * 1.5, chinY - 6, cx + wr * jawW * 0.9, chinY - 18, cx + wr * jawW, eyeY + 52 + (d.faceLen - 1) * 30);
  facePath.bezierCurveTo(cx + wr * 1.0, eyeY + 28, cx + wr * 1.02, eyeY - 4, cx + wr * 0.92, eyeY - 22);
  facePath.bezierCurveTo(cx + wr * 0.94, top + 20, cx + wr * 0.55, top, cx, top);
  facePath.closePath();
  g.save();
  g.fillStyle = skin; g.fill(facePath);
  shadeFace(g, d, facePath, { cx, top, chinY, eyeY, noseY, mouthY, W0, wl, wr }, skin);
  g.clip(facePath);
  // 远侧脸颊阴影（随转向加深）
  const farSide = yaw >= 0 ? 1 : -1;
  const shadowStrength = 0.06 + ay * 0.12;
  const sg = g.createLinearGradient(cx + farSide * W0 * 0.1, 0, cx + farSide * W0 * 1.05, 0);
  sg.addColorStop(0, 'rgba(40,20,10,0)'); sg.addColorStop(1, `rgba(40,20,10,${shadowStrength})`);
  g.fillStyle = sg; g.fillRect(cx - 130, top - 10, 260, 260);
  // 颧骨高光与颧下凹陷
  const gaunt = 1 - d.cheek;
  for (const s of [-1, 1]) {
    const far = s * yaw > 0;
    const sc = far ? 1 - 0.22 * ay : 1 + 0.05 * ay;
    const px = cx + s * W0 * 0.62 * sc + yaw * 4;
    radial(g, px, eyeY + 18, 24, 'rgba(255,240,220,0.08)', 'rgba(255,240,220,0)');
    radial(g, px - s * 2, eyeY + 44, 26 + gaunt * 6, `rgba(70,35,20,${0.03 + gaunt * 0.1})`, 'rgba(70,35,20,0)');
  }
  // 眼窝、额骨、下颌线
  
  const jl = g.createLinearGradient(0, chinY - 40, 0, chinY + 6);
  jl.addColorStop(0, 'rgba(60,30,15,0)'); jl.addColorStop(1, 'rgba(60,30,15,0.18)');
  g.fillStyle = jl; g.fillRect(cx - 130, chinY - 40, 260, 50);
  // 笔触质感
  for (let i = 0; i < 420; i++) {
    const x = cx + (rng.next() - 0.5) * W0 * 2.2; const y = top + rng.next() * (chinY - top);
    g.fillStyle = rng.next() < 0.5 ? 'rgba(255,232,210,0.035)' : 'rgba(50,25,15,0.035)';
    g.beginPath(); g.ellipse(x, y, 2.5 + rng.next() * 3.5, 2 + rng.next() * 3, rng.next() * 3, 0, 7); g.fill();
  }
  // 皮肤纹理
  for (let i = 0; i < 260; i++) {
    const x = cx + (rng.next() - 0.5) * W0 * 2.1; const y = top + rng.next() * (chinY - top);
    g.fillStyle = rng.next() < 0.5 ? 'rgba(60,30,15,0.05)' : 'rgba(255,235,210,0.05)';
    g.fillRect(x, y, 1.6, 1.6);
  }
  // 皱纹
  const wr_ = Math.max(0, Math.min(1, (age - 28) / 40));
  g.strokeStyle = `rgba(60,30,15,${0.06 + wr_ * 0.15})`; g.lineWidth = 1.1;
  if (wr_ > 0.15) for (let i = 0; i < 2 + Math.floor(wr_ * 3); i++) { const y = top + 26 + i * 8; g.beginPath(); g.moveTo(cx - W0 * 0.5, y + (i % 2)); g.quadraticCurveTo(cx, y - 3, cx + W0 * 0.5, y + (i % 2)); g.stroke(); }
  if (wr_ > 0.25) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * W0 * 0.28 + yaw * 6, noseY - 4); g.quadraticCurveTo(cx + s * W0 * 0.5 + yaw * 6, mouthY - 4, cx + s * W0 * 0.42 + yaw * 6, mouthY + 14); g.stroke(); }
  if (wr_ > 0.4) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(cx + s * W0 * 0.9, eyeY + i * 5 - 2); g.lineTo(cx + s * W0 * 0.72, eyeY + i * 4 + 3); g.stroke(); }
  g.restore();
  // 脸部轮廓线（极细，增强分面）
  g.strokeStyle = 'rgba(40,20,10,0.35)'; g.lineWidth = 1.4; g.stroke(facePath);

  // ---------------- 五官 ----------------
  const featShift = yaw * W0 * 0.18;
  drawEyesBrows(g, d, rng, cx, eyeY, W0, featShift, hairC, skin);
  drawNose(g, d, cx, eyeY, noseY, W0, skin);
  drawMouth(g, d, cx, mouthY, W0, skin);
  if (d.acc.includes('facepaint')) {
    g.save(); g.clip(facePath);
    g.strokeStyle = 'rgba(176,40,24,0.78)'; g.lineWidth = 5; g.lineCap = 'round';
    for (const s of [-1, 1]) { if (s * yaw > 0.7) continue; g.beginPath(); g.moveTo(cx + s * W0 * 0.7, eyeY + 6); g.lineTo(cx + s * W0 * 0.5, eyeY + 40); g.moveTo(cx + s * W0 * 0.84, eyeY + 8); g.lineTo(cx + s * W0 * 0.64, eyeY + 46); g.stroke(); }
    g.beginPath(); g.moveTo(cx, top + 26); g.lineTo(cx, eyeY - 12); g.stroke();
    g.restore();
  }
  if (d.acc.includes('scar')) {
    g.save(); g.clip(facePath);
    const s = yaw > 0.2 ? -1 : 1; g.strokeStyle = 'rgba(120,50,46,0.7)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + s * W0 * 0.52, eyeY - 26); g.lineTo(cx + s * W0 * 0.34, eyeY + 34); g.stroke();
    g.strokeStyle = 'rgba(230,200,180,0.45)'; g.lineWidth = 1; g.stroke();
    g.restore();
  }
  if (d.acc.includes('tattoo')) {
    g.save(); g.clip(facePath); g.strokeStyle = 'rgba(40,60,80,0.55)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx - W0 * 0.5, top + 34); g.lineTo(cx - W0 * 0.2, top + 46); g.moveTo(cx + W0 * 0.2, top + 46); g.lineTo(cx + W0 * 0.5, top + 34); g.stroke(); g.restore();
  }

  // ---------------- 胡须 ----------------
  drawBeard(g, d, rng, cx, W0, wl, wr, eyeY, noseY, mouthY, chinY, chinW, hairC, facePath);

  // ---------------- 头发与头饰 ----------------
  drawHair(g, d, rng, cx, top, W0, wl, wr, eyeY, hairC);
  drawHead(g, d, rng, cx, top, W0, wl, wr, eyeY, hairC);

  // ---------------- 后期：暗角、颗粒、调色 ----------------
  const vg = g.createRadialGradient(160, 170, 90, 160, 200, 290);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = vg; g.fillRect(0, 0, PW, PH);
  const bt = g.createLinearGradient(0, 300, 0, 400);
  bt.addColorStop(0, 'rgba(0,0,0,0)'); bt.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = bt; g.fillRect(0, 300, PW, 100);
  for (let i = 0; i < 1800; i++) { g.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)'; g.fillRect(rng.next() * PW, rng.next() * PH, 1.4, 1.4); }
  g.fillStyle = 'rgba(120,110,100,0.07)'; g.fillRect(0, 0, PW, PH); // 轻度去饱和的暖灰
}

function fold(g: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, a: number, col = '0,0,0'): void {
  for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(${col},${a * 0.28})`; g.lineWidth = w * (1 - k * 0.22); g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); }
}

function radial(g: CanvasRenderingContext2D, x: number, y: number, r: number, c0: string, c1: string): void {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

function strands(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, x1: number, y1: number, n: number, color: string, spread: number): void {
  for (let i = 0; i < n; i++) {
    const t = i / n; const off = (t - 0.5) * spread * 2;
    g.strokeStyle = rng.next() < 0.5 ? rgba(light(color, 0.18), 0.5) : rgba(dark(color, 0.4), 0.5);
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(x0 + off * 0.5, y0); g.quadraticCurveTo((x0 + x1) / 2 + off + (rng.next() - 0.5) * 8, (y0 + y1) / 2, x1 + off * 0.8, y1); g.stroke();
  }
}

// ======================= 背景 =======================
function drawBackground(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng): void {
  const h = d.bgHue;
  const gr = g.createLinearGradient(0, 0, 0, PH);
  gr.addColorStop(0, light(h, 0.28)); gr.addColorStop(0.55, h); gr.addColorStop(1, dark(h, 0.65));
  g.fillStyle = gr; g.fillRect(0, 0, PW, PH);
  const poly = (pts: Array<[number, number]>, fill: string) => { g.fillStyle = fill; g.beginPath(); g.moveTo(pts[0]![0], pts[0]![1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); };
  switch (d.bg) {
    case 'snow':
      poly([[0, 250], [60, 150], [110, 210], [170, 110], [240, 230], [290, 160], [320, 220], [320, 400], [0, 400]], light(h, 0.55));
      poly([[0, 300], [90, 220], [160, 280], [240, 210], [320, 290], [320, 400], [0, 400]], light(h, 0.25));
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rng.next() * 0.5})`; g.beginPath(); g.arc(rng.next() * PW, rng.next() * 330, 0.8 + rng.next() * 1.8, 0, 7); g.fill(); }
      break;
    case 'volcano': {
      poly([[0, 400], [0, 260], [80, 220], [130, 150], [170, 110], [210, 150], [260, 220], [320, 250], [320, 400]], dark(h, 0.75));
      radial(g, 170, 112, 130, 'rgba(255,150,60,0.75)', 'rgba(255,80,20,0)');
      poly([[150, 118], [170, 100], [190, 118], [180, 132], [160, 132]], '#ffb050');
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${120 + rng.next() * 100},60,${0.4 + rng.next() * 0.5})`; g.fillRect(100 + rng.next() * 140, 30 + rng.next() * 160, 2, 2); }
      break;
    }
    case 'valley':
      for (let l = 0; l < 4; l++) { g.fillStyle = mix(h, '#12201a', 0.2 + l * 0.18); g.beginPath(); g.moveTo(0, 400); for (let x = 0; x <= 320; x += 16) g.lineTo(x, 190 + l * 36 + Math.sin(x * 0.03 + l * 2) * 26); g.lineTo(320, 400); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); for (let x = 0; x <= 320; x += 16) g.lineTo(x, 200 + l * 36 + k * 7 + Math.sin(x * 0.03 + l * 2) * 26); g.stroke(); } }
      radial(g, 80, 160, 140, 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0)');
      break;
    case 'moon':
      radial(g, 230, 90, 120, 'rgba(255,248,220,0.55)', 'rgba(255,248,220,0)');
      g.fillStyle = '#efe8cf'; g.beginPath(); g.arc(230, 90, 38, 0, 7); g.fill();
      g.fillStyle = 'rgba(30,36,70,0.9)'; for (const x of [20, 70, 250, 292]) g.fillRect(x, 140, 14, 260);
      poly([[0, 150], [160, 120], [320, 150], [320, 170], [0, 170]], 'rgba(20,24,48,0.85)');
      break;
    case 'market':
      for (let i = 0; i < 7; i++) { radial(g, 20 + i * 48, 70 + (i % 2) * 18, 40, 'rgba(255,190,90,0.5)', 'rgba(255,150,50,0)'); g.fillStyle = '#c0452c'; g.beginPath(); g.ellipse(20 + i * 48, 70 + (i % 2) * 18, 10, 13, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(30,20,10,0.55)'; for (let i = 0; i < 6; i++) g.fillRect(i * 56, 170 + (i % 3) * 14, 44, 230);
      poly([[0, 130], [320, 130], [320, 160], [0, 160]], 'rgba(120,50,30,0.7)');
      break;
    case 'harbor':
      g.fillStyle = mix(h, '#0c2a3a', 0.35); g.fillRect(0, 210, PW, 190);
      for (const [x, s] of [[60, 1], [150, 0.8], [250, 1.1]] as const) { g.strokeStyle = '#2a2018'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 90 * s + 60); g.lineTo(x, 214); g.stroke(); poly([[x, 100 * s + 40], [x + 46 * s, 200], [x, 200]], '#d8d0b8'); poly([[x, 112 * s + 50], [x - 36 * s, 200], [x, 200]], '#bdb598'); }
      g.strokeStyle = 'rgba(255,255,255,0.15)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(rng.next() * 300, 220 + i * 10); g.lineTo(rng.next() * 100 + 40 + i * 10, 220 + i * 10); g.stroke(); }
      break;
    case 'study':
      g.fillStyle = 'rgba(20,12,8,0.6)'; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) g.fillRect(8 + c * 52, 20 + r * 62, 44, 54);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) for (let k = 0; k < 4; k++) { g.fillStyle = mix('#8a6a40', '#4a3a28', rng.next()); g.fillRect(12 + c * 52 + k * 10, 26 + r * 62 + 8 + rng.next() * 6, 7, 38 - rng.next() * 8); }
      radial(g, 250, 190, 120, 'rgba(255,200,110,0.5)', 'rgba(255,160,60,0)');
      break;
    case 'bloom':
      radial(g, 240, 120, 170, 'rgba(255,190,120,0.6)', 'rgba(255,120,60,0)');
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,${150 + rng.next() * 60},${150 + rng.next() * 60},${0.35 + rng.next() * 0.4})`; g.beginPath(); g.ellipse(rng.next() * PW, rng.next() * 380, 3 + rng.next() * 4, 2 + rng.next() * 2, rng.next() * 3, 0, 7); g.fill(); }
      poly([[0, 310], [320, 290], [320, 400], [0, 400]], 'rgba(60,30,40,0.6)');
      break;
    case 'rock':
      poly([[0, 400], [0, 120], [70, 160], [90, 90], [150, 200], [210, 130], [270, 190], [320, 110], [320, 400]], dark(h, 0.5));
      poly([[0, 400], [0, 250], [100, 220], [200, 270], [320, 230], [320, 400]], dark(h, 0.65));
      radial(g, 60, 360, 150, 'rgba(255,140,50,0.55)', 'rgba(255,100,20,0)');
      break;
    case 'cloud':
      for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(255,255,255,${0.1 + rng.next() * 0.18})`; g.beginPath(); g.ellipse(rng.next() * PW, 80 + rng.next() * 260, 40 + rng.next() * 60, 10 + rng.next() * 14, 0, 0, 7); g.fill(); }
      poly([[210, 250], [226, 160], [240, 250]], 'rgba(60,70,60,0.5)'); poly([[190, 262], [226, 200], [262, 262]], 'rgba(70,80,70,0.55)');
      break;
    case 'camp':
      for (const [x, y, s] of [[40, 230, 1], [260, 240, 1.1], [150, 210, 0.8]] as const) poly([[x - 50 * s, y + 70], [x, y - 30 * s], [x + 50 * s, y + 70]], 'rgba(30,34,28,0.7)');
      g.strokeStyle = '#20180e'; g.lineWidth = 3; g.beginPath(); g.moveTo(290, 70); g.lineTo(290, 260); g.stroke();
      poly([[290, 74], [340, 90], [290, 116]], rgba(d.main, 0.8));
      break;
    default:
      poly([[0, 400], [0, 250], [320, 250], [320, 400]], mix(h, '#18221a', 0.5));
      for (let i = 0; i < 5; i++) { g.strokeStyle = '#20180e'; g.lineWidth = 2; g.beginPath(); g.moveTo(30 + i * 62, 250); g.lineTo(30 + i * 62, 190); g.stroke(); poly([[30 + i * 62, 192], [60 + i * 62, 200], [30 + i * 62, 210]], rgba(d.main, 0.7)); }
  }
  g.fillStyle = 'rgba(10,12,16,0.28)'; g.fillRect(0, 0, PW, PH);
}

// ======================= 躯干 =======================
function bodyPath(d: PortraitDesign, bcx: number): Path2D {
  const hw = d.female ? 112 : 138;
  const yaw = d.yaw;
  const lw = hw * (1 + 0.07 * Math.max(0, yaw) - 0.12 * Math.max(0, -yaw));
  const rw = hw * (1 + 0.07 * Math.max(0, -yaw) - 0.12 * Math.max(0, yaw));
  const p = new Path2D();
  p.moveTo(bcx - 28, 262);
  p.bezierCurveTo(bcx - 70, 272, bcx - lw * 0.92, 282, bcx - lw, 318);
  p.lineTo(bcx - lw * 1.08, 430); p.lineTo(bcx + rw * 1.08, 430); p.lineTo(bcx + rw, 318);
  p.bezierCurveTo(bcx + rw * 0.92, 282, bcx + 70, 272, bcx + 28, 262);
  p.closePath();
  return p;
}

function drawBody(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng, bcx: number, skin: string): void {
  const bp = bodyPath(d, bcx);
  g.save();
  g.clip(bp);
  const main = d.main; const trim = d.trim;
  const bg = g.createLinearGradient(bcx - 120, 260, bcx + 120, 400);
  bg.addColorStop(0, light(main, 0.14)); bg.addColorStop(0.55, main); bg.addColorStop(1, dark(main, 0.45));
  g.fillStyle = bg; g.fillRect(0, 250, PW, 190);
  switch (d.attire) {
    case 'robe': case 'silk': {
      // 衣褶
      for (let i = 0; i < 5; i++) { const x = bcx - 110 + i * 52 + rng.next() * 12; const sgn = x < bcx ? -1 : 1; fold(g, x, 286 + rng.next() * 12, x + sgn * 16, 350, x + sgn * 30, 430, 18 + rng.next() * 8, 0.26); fold(g, x + 14, 292, x + 14 + sgn * 12, 350, x + 14 + sgn * 24, 430, 12, 0.07, '255,255,255'); }
      // 衣襟下的白色中衣
      g.fillStyle = 'rgba(235,235,225,0.85)'; g.beginPath(); g.moveTo(bcx - 18, 262); g.lineTo(bcx + 18, 262); g.lineTo(bcx, 318); g.closePath(); g.fill();
      if (d.attire === 'silk') { g.fillStyle = rgba(trim, 0.26); for (let r = 0; r < 6; r++) for (let c = 0; c < 14; c++) { g.beginPath(); g.arc(bcx - 120 + c * 19 + (r % 2) * 9, 292 + r * 18, 3.2, 0, 7); g.fill(); } }
      break;
    }
    case 'lamellar': case 'scale': {
      const plate = d.attire === 'lamellar';
      for (let r = 0; r < 9; r++) {
        for (let c = -8; c < 9; c++) {
          const x = bcx + c * 15 + (r % 2) * 7; const y = 288 + r * 13;
          const pg = g.createLinearGradient(x, y, x, y + 14);
          pg.addColorStop(0, light(main, 0.5)); pg.addColorStop(0.5, main); pg.addColorStop(1, dark(main, 0.6));
          g.fillStyle = pg; g.strokeStyle = 'rgba(8,8,10,0.55)'; g.lineWidth = 1;
          g.beginPath();
          if (plate) g.roundRect(x - 7, y, 14, 12, 2.5); else { g.moveTo(x - 7.5, y); g.lineTo(x + 7.5, y); g.quadraticCurveTo(x + 7.5, y + 13, x, y + 14); g.quadraticCurveTo(x - 7.5, y + 13, x - 7.5, y); }
          g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x - 5, y + 1.5, 10, 1.5);
        }
      }
      g.strokeStyle = 'rgba(30,20,12,0.65)'; g.lineWidth = 3;
      for (const dx of [-42, 42]) { g.beginPath(); g.moveTo(bcx + dx, 278); g.lineTo(bcx + dx * 1.5, 400); g.stroke(); }
      break;
    }
    case 'leather': {
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 80; i++) g.fillRect(bcx - 120 + rng.next() * 240, 280 + rng.next() * 120, 2, 2);
      g.strokeStyle = dark(main, 0.5); g.lineWidth = 7; g.beginPath(); g.moveTo(bcx - 100, 290); g.lineTo(bcx + 60, 400); g.stroke();
      g.strokeStyle = trim; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(bcx - 96, 286); g.lineTo(bcx + 64, 396); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#b8a070'; g.fillRect(bcx - 44, 330, 10, 10);
      break;
    }
    case 'fur': {
      g.fillStyle = dark(main, 0.2); g.fillRect(0, 300, PW, 100);
      for (let i = 0; i < 520; i++) {
        const a = rng.next() * Math.PI; const rx = Math.cos(a) * 125; const x = bcx + rx; const y = 272 + Math.sin(a) * 40 + rng.next() * 30;
        g.strokeStyle = rng.next() < 0.5 ? light(trim, 0.1) : mix(trim, '#40454c', 0.5); g.globalAlpha = 0.55; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x < bcx ? -6 : 6) + (rng.next() - 0.5) * 6, y + 12 + rng.next() * 10); g.stroke();
      }
      g.globalAlpha = 1;
      for (let r = 0; r < 4; r++) for (let c = -5; c < 6; c++) { g.fillStyle = rgba(light(main, 0.2), 0.35); g.fillRect(bcx + c * 20 + (r % 2) * 9, 330 + r * 16, 14, 9); }
      break;
    }
    case 'tribal': {
      // 袒露胸膛 + 皮带
      const sg = g.createLinearGradient(bcx - 60, 270, bcx + 60, 400);
      sg.addColorStop(0, skin); sg.addColorStop(1, dark(skin, 0.4));
      g.fillStyle = sg; g.beginPath(); g.moveTo(bcx - 70, 262); g.lineTo(bcx + 70, 262); g.lineTo(bcx + 60, 400); g.lineTo(bcx - 60, 400); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,20,10,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(bcx, 290); g.lineTo(bcx, 350); g.moveTo(bcx - 36, 302); g.quadraticCurveTo(bcx - 18, 316, bcx - 4, 306); g.moveTo(bcx + 36, 302); g.quadraticCurveTo(bcx + 18, 316, bcx + 4, 306); g.stroke();
      g.strokeStyle = dark(main, 0.3); g.lineWidth = 12; g.beginPath(); g.moveTo(bcx - 110, 300); g.lineTo(bcx + 70, 400); g.stroke();
      g.fillStyle = main; g.fillRect(0, 340, bcx - 66, 60); g.fillRect(bcx + 66, 340, 320, 60);
      break;
    }
  }
  // 肩甲 / 披肩
  const pauldron = d.attire === 'lamellar' || d.attire === 'scale' || d.acc.includes('shouldersk');
  if (pauldron) {
    for (const s of [-1, 1]) {
      const px = bcx + s * 96; const py = 306;
      if (d.acc.includes('shouldersk') && d.attire === 'tribal' && s === 1 || (d.acc.includes('shouldersk') && d.attire !== 'tribal' && s === 1)) {
        // 兽颅肩饰
        g.fillStyle = '#cfc7b0'; g.beginPath(); g.ellipse(px, py - 6, 30, 22, 0, 0, 7); g.fill(); g.fillStyle = '#2a2420'; for (const o of [-9, 9]) { g.beginPath(); g.ellipse(px + o, py - 8, 5, 7, 0, 0, 7); g.fill(); }
        g.strokeStyle = '#e8e0c8'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - 18, py - 20); g.quadraticCurveTo(px - 34, py - 54, px - 14, py - 62); g.moveTo(px + 18, py - 20); g.quadraticCurveTo(px + 34, py - 54, px + 14, py - 62); g.stroke();
        continue;
      }
      if (d.attire === 'tribal') continue;
      const pg = g.createRadialGradient(px - s * 8, py - 12, 4, px, py, 44);
      pg.addColorStop(0, light(main, 0.45)); pg.addColorStop(0.5, main); pg.addColorStop(1, dark(main, 0.55));
      g.fillStyle = pg; g.strokeStyle = 'rgba(8,8,10,0.7)'; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(px, py, 38, 26, s * -0.25, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = rgba(trim, 0.85); g.lineWidth = 2; g.beginPath(); g.ellipse(px, py, 33, 21, s * -0.25, 0.3, 2.8); g.stroke();
    }
  }
  // 左肩轮廓光
  const rim = g.createLinearGradient(bcx - 150, 270, bcx - 60, 330);
  rim.addColorStop(0, 'rgba(255,240,220,0.28)'); rim.addColorStop(1, 'rgba(255,240,220,0)');
  g.fillStyle = rim; g.fillRect(0, 250, PW, 190);
  // 整体光影
  const sh = g.createLinearGradient(bcx - 130, 260, bcx + 130, 330);
  sh.addColorStop(0, 'rgba(255,240,220,0.12)'); sh.addColorStop(0.6, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = sh; g.fillRect(0, 250, PW, 150);
  g.restore();
  g.strokeStyle = 'rgba(10,10,12,0.6)'; g.lineWidth = 2; g.stroke(bp);
  if (d.acc.includes('necklace')) {
    g.strokeStyle = '#d4b46a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(bcx - 24, 272); g.quadraticCurveTo(bcx, 310, bcx + 24, 272); g.stroke();
    g.fillStyle = d.female ? '#cfd8e8' : '#d4b46a'; g.beginPath(); g.arc(bcx, 296, 4.4, 0, 7); g.fill();
  }
  if (d.attire === 'tribal' || d.acc.includes('bonebead')) {
    for (let i = 0; i < 11; i++) { const t = i / 10; const x = bcx - 38 + t * 76; const y = 270 + Math.sin(t * Math.PI) * 34; g.fillStyle = i % 3 ? '#e4dcc4' : '#8a2c1c'; g.beginPath(); g.ellipse(x, y, 4.2, 5.4, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.8; g.stroke(); }
  }
}

function drawCollar(g: CanvasRenderingContext2D, d: PortraitDesign, bcx: number, neckW: number): void {
  const trim = d.trim; const main = d.main;
  if (d.attire === 'tribal') return;
  if (d.collar === 'cross') {
    g.fillStyle = dark(main, 0.15); g.strokeStyle = trim; g.lineWidth = 11; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(bcx - neckW - 6, 266); g.lineTo(bcx + 6, 330); g.stroke();
    g.beginPath(); g.moveTo(bcx + neckW + 6, 266); g.lineTo(bcx - 8, 330); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(bcx - neckW - 14, 266); g.lineTo(bcx - 2, 332); g.moveTo(bcx + neckW + 14, 266); g.lineTo(bcx + 2, 332); g.stroke();
    
  } else if (d.collar === 'round') {
    g.strokeStyle = trim; g.lineWidth = 7; g.beginPath(); g.ellipse(bcx, 268, neckW + 10, 22, 0, 0.05, Math.PI - 0.05); g.stroke();
  } else if (d.collar === 'high') {
    const r = neckW + 12;
    const cg = g.createLinearGradient(bcx - r, 0, bcx + r, 0);
    cg.addColorStop(0, light(main, 0.25)); cg.addColorStop(0.5, main); cg.addColorStop(1, dark(main, 0.5));
    g.fillStyle = cg; g.strokeStyle = 'rgba(8,8,10,0.7)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(bcx - r, 248); g.lineTo(bcx - r - 6, 270); g.ellipse(bcx, 270, r + 6, 17, 0, Math.PI, 0, true); g.lineTo(bcx + r, 248); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = rgba(trim, 0.85); g.lineWidth = 2.2; g.beginPath(); g.moveTo(bcx - r, 250); g.lineTo(bcx - r - 5, 268); g.ellipse(bcx, 270, r + 5, 15, 0, Math.PI, 0, true); g.lineTo(bcx + r, 250); g.stroke();
  }
}

// ======================= 五官 =======================
function drawEyesBrows(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng, cx: number, eyeY: number, W0: number, shift: number, hairC: string, skin: string): void {
  const yaw = d.yaw; const ay = Math.abs(yaw);
  const moodBrow = { stern: 0.25, calm: 0, fierce: 0.6, kind: -0.2, sly: 0.35, weary: -0.3 }[d.mood];
  const eyeMoodLid = { stern: 0.15, calm: 0, fierce: 0.2, kind: -0.05, sly: 0.3, weary: 0.35 }[d.mood];
  for (const s of [-1, 1]) {
    const far = s * yaw > 0;
    const sc = far ? 1 - 0.22 * ay : 1 + 0.05 * ay;
    const gap = W0 * 0.43 * (far ? 1 - 0.12 * ay : 1);
    const x = cx + s * gap + shift;
    const ew = 21 * d.eyeSize * sc;
    const lidK = Math.min(1, d.lid + eyeMoodLid);
    const eh = 6.4 * d.eyeSize * (1 - 0.35 * lidK);
    const tilt = d.eyeTilt * 3;
    const xi = x - s * ew * 0.5; const xo = x + s * ew * 0.5;
    const yi = eyeY + 1; const yo = eyeY - tilt;
    // 眼窝暗影
    radial(g, x, eyeY - 2, ew * 0.95, 'rgba(60,30,20,0.32)', 'rgba(60,30,20,0)');
    // 眼睑折痕
    g.strokeStyle = 'rgba(60,30,20,0.38)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(xi + s * 2, yi - 5); g.quadraticCurveTo(x, Math.min(yi, yo) - eh - 5 - (1 - lidK) * 3, xo, yo - 3); g.stroke();
    const eye = new Path2D();
    eye.moveTo(xi, yi); eye.quadraticCurveTo(x, Math.min(yi, yo) - eh * 1.9, xo, yo); eye.quadraticCurveTo(x + s * 1, Math.max(yi, yo) + eh * 0.9, xi, yi); eye.closePath();
    g.save(); g.clip(eye);
    g.fillStyle = '#d6d0c2'; g.fillRect(x - ew, eyeY - 14, ew * 2, 28);
    const irisR = Math.min(eh * 1.15, 5.4 * d.eyeSize * sc);
    const ix = x + yaw * 2.2 - s * 0.6;
    const ig = g.createRadialGradient(ix, eyeY - 0.5, 0.5, ix, eyeY, irisR);
    ig.addColorStop(0, '#2a1a10'); ig.addColorStop(0.7, '#4a3020'); ig.addColorStop(1, '#14100c');
    g.fillStyle = ig; g.beginPath(); g.arc(ix, eyeY - 0.5, irisR, 0, 7); g.fill();
    g.fillStyle = '#050505'; g.beginPath(); g.arc(ix, eyeY - 0.5, irisR * 0.45, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(ix - 1.6, eyeY - 2.4, 1.1, 0, 7); g.fill();
    // 上睑遮挡阴影
    const ug = g.createLinearGradient(0, eyeY - eh * 1.8, 0, eyeY + 1);
    ug.addColorStop(0, 'rgba(20,10,8,0.65)'); ug.addColorStop(0.5, 'rgba(20,10,8,0)');
    g.fillStyle = ug; g.fillRect(x - ew, eyeY - 14, ew * 2, 16);
    g.restore();
    // 上下睑线
    g.strokeStyle = '#150e0b'; g.lineWidth = 2.1 + lidK * 0.9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(xi, yi); g.quadraticCurveTo(x, Math.min(yi, yo) - eh * 1.9, xo + s * 1.5, yo - 0.5); g.stroke();
    if (d.female) { g.lineWidth = 1.2; g.beginPath(); g.moveTo(xo, yo); g.lineTo(xo + s * 3.5, yo - 1.5 - tilt * 0.3); g.stroke(); }
    g.strokeStyle = 'rgba(70,35,25,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(xi, yi); g.quadraticCurveTo(x, Math.max(yi, yo) + eh * 0.9, xo, yo); g.stroke();
    // 眼袋
    if (d.age > 40) { g.strokeStyle = `rgba(70,35,25,${Math.min(0.35, (d.age - 38) * 0.01)})`; g.beginPath(); g.moveTo(xi + s * 2, yi + 5); g.quadraticCurveTo(x, yi + 11, xo, yo + 6); g.stroke(); }
    // 眉
    const bw = ew * 1.35 * (0.95 + d.browThick * 0.1);
    const bth = (d.female ? 2.2 : 3.2) + d.browThick * (d.female ? 2.2 : 5.5);
    const ang = d.browAngle + moodBrow;
    const bx0 = x - s * bw * 0.46; const bx1 = x + s * bw * 0.58;
    const by0 = eyeY - 17 - eh * 0.3 + ang * 5 - (d.female ? 1 : 0);
    const by1 = eyeY - 20 - eh * 0.3 - ang * 4 - d.eyeTilt * 2 + (d.female ? -2 : 0);
    const bc = d.age > 55 || d.hairColor === 'white' || d.hairColor === 'grey' ? mix(hairC, '#3a3a3a', 0.2) : dark(hairC, 0.1);
    g.fillStyle = bc;
    g.beginPath();
    g.moveTo(bx0, by0 + bth * 0.5);
    g.quadraticCurveTo((bx0 + bx1) / 2, Math.min(by0, by1) - bth * 0.9 - 2, bx1, by1);
    g.quadraticCurveTo((bx0 + bx1) / 2, Math.min(by0, by1) - bth * 0.1, bx0, by0 + bth * 0.5 + bth * 0.6);
    g.closePath(); g.fill();
    g.strokeStyle = rgba(bc, 0.7); g.lineWidth = 0.8;
    for (let i = 0; i < 9; i++) { const t = i / 8; const px = bx0 + (bx1 - bx0) * t; const py = by0 + (by1 - by0) * t - bth * 0.6 - Math.sin(t * Math.PI) * 3; g.beginPath(); g.moveTo(px, py + bth * 0.8); g.lineTo(px + s * 3, py - 1 - rng.next() * 2); g.stroke(); }
  }
  void skin;
}

function drawNose(g: CanvasRenderingContext2D, d: PortraitDesign, cx: number, eyeY: number, noseY: number, W0: number, skin: string): void {
  const yaw = d.yaw;
  const nx = cx + yaw * W0 * 0.3;
  const nw = 13 * d.noseW * (d.female ? 0.88 : 1);
  const dirS = yaw >= 0 ? 1 : -1; // 远侧
  const dk = dark(skin, 0.42);
  // 鼻梁侧面阴影
  g.fillStyle = rgba(dk, 0.26 + Math.abs(yaw) * 0.14);
  g.beginPath(); g.moveTo(nx + dirS * 3, eyeY - 2); g.lineTo(nx + dirS * (nw * 0.7), noseY - 8); g.lineTo(nx + dirS * nw, noseY + 2); g.lineTo(nx + dirS * 4, noseY + 2); g.closePath(); g.fill();
  // 鼻梁高光
  g.strokeStyle = 'rgba(255,240,220,0.3)'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(nx - dirS * 2, eyeY + 2); g.lineTo(nx - dirS * 2, noseY - 6); g.stroke();
  // 鼻翼、鼻孔
  g.strokeStyle = 'rgba(50,25,15,0.6)'; g.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    const far = s * yaw > 0;
    const k = far ? 0.78 : 1;
    g.beginPath(); g.moveTo(nx + s * nw * 0.35 * k, noseY - 6); g.quadraticCurveTo(nx + s * nw * k, noseY - 3, nx + s * nw * 0.9 * k, noseY + 3); g.quadraticCurveTo(nx + s * nw * 0.6 * k, noseY + 7, nx + s * nw * 0.3 * k, noseY + 5); g.stroke();
    g.fillStyle = 'rgba(30,12,8,0.7)'; g.beginPath(); g.ellipse(nx + s * nw * 0.38 * k, noseY + 4.4, 3.2 * k, 1.8, 0, 0, 7); g.fill();
  }
  // 鼻尖高光与鼻下阴影
  radial(g, nx, noseY - 2, 9, 'rgba(255,235,210,0.30)', 'rgba(255,235,210,0)');
  g.fillStyle = 'rgba(40,18,10,0.2)'; g.beginPath(); g.ellipse(nx, noseY + 9, nw * 0.8, 3.6, 0, 0, 7); g.fill();
  // 人中
  g.strokeStyle = 'rgba(60,30,18,0.22)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(nx - 2.5, noseY + 9); g.lineTo(nx - 2.5, noseY + 18); g.moveTo(nx + 2.5, noseY + 9); g.lineTo(nx + 2.5, noseY + 18); g.stroke();
}

function drawMouth(g: CanvasRenderingContext2D, d: PortraitDesign, cx: number, mouthY: number, W0: number, skin: string): void {
  const yaw = d.yaw;
  const mx = cx + yaw * W0 * 0.2;
  const mw = 17 * d.mouthW * (d.female ? 0.92 : 1) * (1 - 0.12 * Math.abs(yaw));
  const corner = { stern: 2.6, calm: 0, fierce: 3.4, kind: -2.2, sly: 0, weary: 2 }[d.mood];
  const skew = d.mood === 'sly' ? -2.4 : 0;
  const lipC = d.female ? '#9c4a4c' : mix(skin, '#6a2a24', 0.55);
  const up = 2.2 + d.lip * 2; const lo = 3 + d.lip * 3.4;
  // 唇下阴影
  g.fillStyle = 'rgba(40,18,10,0.20)'; g.beginPath(); g.ellipse(mx, mouthY + lo + 6, mw * 0.8, 3.6, 0, 0, 7); g.fill();
  // 下唇
  const lg = g.createLinearGradient(0, mouthY, 0, mouthY + lo + 2);
  lg.addColorStop(0, rgba(lipC, 0.95)); lg.addColorStop(1, rgba(light(lipC, 0.12), 0.95));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(mx - mw, mouthY + corner * 0.4 + skew); g.quadraticCurveTo(mx, mouthY + lo * 1.5 + 1, mx + mw, mouthY + corner * 0.4 - skew); g.quadraticCurveTo(mx, mouthY + 1, mx - mw, mouthY + corner * 0.4 + skew); g.closePath(); g.fill();
  // 上唇
  g.fillStyle = rgba(dark(lipC, 0.12), 0.95);
  g.beginPath(); g.moveTo(mx - mw, mouthY + corner * 0.4 + skew); g.quadraticCurveTo(mx - mw * 0.35, mouthY - up, mx, mouthY - up * 0.5); g.quadraticCurveTo(mx + mw * 0.35, mouthY - up, mx + mw, mouthY + corner * 0.4 - skew);
  g.quadraticCurveTo(mx, mouthY + 1.4, mx - mw, mouthY + corner * 0.4 + skew); g.closePath(); g.fill();
  // 唇缝
  g.strokeStyle = 'rgba(25,8,6,0.85)'; g.lineWidth = 1.8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(mx - mw - 1, mouthY + corner * 0.4 + skew); g.quadraticCurveTo(mx, mouthY + 2.2 - corner * 0.5, mx + mw + 1, mouthY + corner * 0.4 - skew); g.stroke();
  g.fillStyle = 'rgba(255,235,220,0.16)'; g.beginPath(); g.ellipse(mx, mouthY + lo * 0.9, mw * 0.3, 1.2, 0, 0, 7); g.fill();
  // 颏下凹
  g.strokeStyle = 'rgba(60,30,18,0.2)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(mx - 7, mouthY + lo + 11); g.quadraticCurveTo(mx, mouthY + lo + 13, mx + 7, mouthY + lo + 11); g.stroke();
}

// ======================= 胡须 =======================
function drawBeard(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng, cx: number, W0: number, wl: number, wr: number, eyeY: number, noseY: number, mouthY: number, chinY: number, chinW: number, hairC: string, facePath: Path2D): void {
  if (d.beard === 'none') return;
  const yaw = d.yaw;
  const bc = d.hairColor === 'black' ? '#1a1512' : hairC;
  const mx = cx + yaw * W0 * 0.2;
  const strand = (x0: number, y0: number, x1: number, y1: number, n: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      const o = (rng.next() - 0.5) * spread;
      g.strokeStyle = rng.next() < 0.5 ? rgba(light(bc, 0.2), 0.55) : rgba(dark(bc, 0.5), 0.6); g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(x0 + o * 0.6, y0 + rng.next() * 3); g.quadraticCurveTo((x0 + x1) / 2 + o, (y0 + y1) / 2, x1 + o * 0.5, y1 + rng.next() * 4); g.stroke();
    }
  };
  if (d.beard === 'stubble') {
    g.save(); g.clip(facePath);
    g.fillStyle = 'rgba(20,15,12,0.22)'; g.beginPath(); g.moveTo(cx - wl * 0.9, eyeY + 30); g.quadraticCurveTo(cx, chinY + 30, cx + wr * 0.9, eyeY + 30); g.lineTo(cx + wr * 0.5, mouthY - 14); g.quadraticCurveTo(cx, mouthY - 6, cx - wl * 0.5, mouthY - 14); g.closePath(); g.fill();
    for (let i = 0; i < 320; i++) { g.fillStyle = 'rgba(20,15,12,0.35)'; g.fillRect(cx + (rng.next() - 0.5) * W0 * 1.8, eyeY + 40 + rng.next() * (chinY - eyeY - 36), 1.2, 1.2); }
    g.restore(); return;
  }
  const fill = (path: Path2D) => {
    const bg = g.createLinearGradient(0, mouthY - 20, 0, chinY + 70);
    bg.addColorStop(0, light(bc, 0.06)); bg.addColorStop(1, dark(bc, 0.35));
    g.fillStyle = bg; g.fill(path);
  };
  const must = () => {
    const p = new Path2D();
    p.moveTo(mx, noseY + 12);
    p.bezierCurveTo(mx - 10, noseY + 8, mx - 28, noseY + 12, mx - 40, mouthY + 14);
    p.bezierCurveTo(mx - 24, mouthY + 4, mx - 10, mouthY - 2, mx, mouthY - 1);
    p.bezierCurveTo(mx + 10, mouthY - 2, mx + 24, mouthY + 4, mx + 40, mouthY + 14);
    p.bezierCurveTo(mx + 28, noseY + 12, mx + 10, noseY + 8, mx, noseY + 12);
    fill(p);
    strand(mx - 4, noseY + 12, mx - 38, mouthY + 14, 14, 6); strand(mx + 4, noseY + 12, mx + 38, mouthY + 14, 14, 6);
  };
  switch (d.beard) {
    case 'mustache': must(); break;
    case 'goatee': {
      must();
      const p = new Path2D(); p.moveTo(mx - 15, mouthY + 12); p.quadraticCurveTo(mx, mouthY + 6, mx + 15, mouthY + 12); p.quadraticCurveTo(mx + 14, chinY + 14, mx, chinY + 26); p.quadraticCurveTo(mx - 14, chinY + 14, mx - 15, mouthY + 12);
      fill(p); strand(mx, mouthY + 12, mx, chinY + 24, 16, 20);
      break;
    }
    case 'forked': {
      must();
      const p = new Path2D(); p.moveTo(mx - 20, mouthY + 12); p.quadraticCurveTo(mx, mouthY + 6, mx + 20, mouthY + 12); p.lineTo(mx + 16, chinY + 34); p.lineTo(mx + 2, chinY + 12); p.lineTo(mx - 12, chinY + 36); p.closePath();
      fill(p); strand(mx - 6, mouthY + 12, mx - 10, chinY + 34, 10, 10); strand(mx + 6, mouthY + 12, mx + 12, chinY + 32, 10, 10);
      break;
    }
    case 'full': case 'long': {
      const p = new Path2D();
      const len = d.beard === 'long' ? 92 : 26;
      p.moveTo(cx - wl * 0.98, eyeY + 20);
      p.bezierCurveTo(cx - wl * 1.0, eyeY + 56, cx - wl * 0.82, chinY - 10, cx - chinW * 1.3, chinY + 6);
      p.bezierCurveTo(cx - chinW, chinY + len * 0.9, cx - 6, chinY + len, cx, chinY + len);
      p.bezierCurveTo(cx + 6, chinY + len, cx + chinW, chinY + len * 0.9, cx + chinW * 1.3, chinY + 6);
      p.bezierCurveTo(cx + wr * 0.82, chinY - 10, cx + wr * 1.0, eyeY + 56, cx + wr * 0.98, eyeY + 20);
      p.bezierCurveTo(cx + wr * 0.8, eyeY + 54, cx + wr * 0.55, mouthY - 6, mx + 22, mouthY - 6);
      p.quadraticCurveTo(mx, mouthY + 6, mx - 22, mouthY - 6);
      p.bezierCurveTo(cx - wl * 0.55, mouthY - 6, cx - wl * 0.8, eyeY + 54, cx - wl * 0.98, eyeY + 20);
      p.closePath();
      fill(p);
      for (let i = 0; i < 4; i++) strand(cx + (i - 1.5) * 18, mouthY + 10, cx + (i - 1.5) * 22, chinY + len - 4, 14, 14);
      must();
      // 口部留出
      g.fillStyle = 'rgba(0,0,0,0)';
      break;
    }
  }
}

// ======================= 头发 =======================
function drawHair(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng, cx: number, top: number, W0: number, wl: number, wr: number, eyeY: number, hairC: string): void {
  if (d.hair === 'bald') return;
  const yaw = d.yaw;
  const hg = g.createLinearGradient(0, top - 30, 0, eyeY);
  hg.addColorStop(0, light(hairC, 0.1)); hg.addColorStop(1, dark(hairC, 0.2));
  const cap = (extraTop: number, sideDrop: number, hairline: number): Path2D => {
    const p = new Path2D();
    p.moveTo(cx - wl * 0.95, eyeY - 8 + sideDrop);
    p.bezierCurveTo(cx - wl * 1.12, top + 20, cx - wl * 0.8, top - 14 - extraTop, cx, top - 14 - extraTop);
    p.bezierCurveTo(cx + wr * 0.8, top - 14 - extraTop, cx + wr * 1.12, top + 20, cx + wr * 0.95, eyeY - 8 + sideDrop);
    p.lineTo(cx + wr * 0.88, eyeY - 30);
    p.bezierCurveTo(cx + wr * 0.6, top + hairline - 6, cx + wr * 0.2, top + hairline + 8, cx, top + hairline + 2);
    p.bezierCurveTo(cx - wl * 0.2, top + hairline + 8, cx - wl * 0.6, top + hairline - 6, cx - wl * 0.88, eyeY - 30);
    p.closePath();
    return p;
  };
  const sideburn = d.hair === 'crop' || d.hair === 'short' ? 18 : 6;
  let p: Path2D;
  switch (d.hair) {
    case 'crop': p = cap(2, sideburn, 18); break;
    case 'short': p = cap(6, sideburn, 14); break;
    case 'wrapped': p = cap(0, 0, 22); break;
    default: p = cap(4, sideburn, 16);
  }
  g.fillStyle = hg; g.fill(p);
  g.save(); g.clip(p);
  for (let i = 0; i < 90; i++) {
    const x0 = cx + (rng.next() - 0.5) * W0 * 2; const y0 = top - 10 + rng.next() * 30;
    g.strokeStyle = rng.next() < 0.5 ? rgba(light(hairC, 0.22), 0.5) : rgba(dark(hairC, 0.5), 0.55); g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + (x0 - cx) * 0.2, y0 + 30, x0 + (x0 - cx) * 0.45, y0 + 54 + rng.next() * 12); g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(10,8,6,0.5)'; g.lineWidth = 1.2; g.stroke(p);
  // 发髻 / 马尾根 / 编发
  const tie = (x: number, y: number) => { g.fillStyle = d.female ? '#c8b070' : '#6a5030'; g.fillRect(x - 11, y, 22, 4); };
  if (d.hair === 'topknot') {
    g.fillStyle = hg; g.beginPath(); g.ellipse(cx + yaw * 6, top - 22, 17, 20, 0, 0, 7); g.fill(); strands(g, rng, cx + yaw * 6, top - 38, cx + yaw * 6, top - 6, 14, hairC, 10); tie(cx + yaw * 6, top - 5);
  } else if (d.hair === 'bun') {
    g.fillStyle = hg; g.beginPath(); g.ellipse(cx + yaw * 8, top - 20, 25, 18, 0, 0, 7); g.fill(); strands(g, rng, cx - 20, top - 20, cx + 20, top - 20, 18, hairC, 12);
    g.strokeStyle = '#d8c080'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 26, top - 22); g.lineTo(cx + 32, top - 14); g.stroke();
  } else if (d.hair === 'ponytail') {
    tie(cx - (yaw >= 0 ? 1 : -1) * 28, top + 8);
  } else if (d.hair === 'braids') {
    for (const s of [-1, 1]) {
      const bx = cx + s * (wl + 8); g.fillStyle = hg;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(bx + s * i * 2.4, eyeY + 26 + i * 18, 8 - i * 0.3, 11, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.stroke(); }
    }
  }
}

// ======================= 头饰 =======================
function drawHead(g: CanvasRenderingContext2D, d: PortraitDesign, rng: Rng, cx: number, top: number, W0: number, wl: number, wr: number, eyeY: number, hairC: string): void {
  const hc = d.headColor;
  const metal = (x0: number, y0: number, x1: number, y1: number, base: string) => { const m = g.createLinearGradient(x0, y0, x1, y1); m.addColorStop(0, light(base, 0.4)); m.addColorStop(0.45, base); m.addColorStop(1, dark(base, 0.5)); return m; };
  const outline = () => { g.strokeStyle = 'rgba(8,8,10,0.75)'; g.lineWidth = 1.6; };
  switch (d.head) {
    case 'helm': case 'plumehelm': {
      const p = new Path2D();
      p.moveTo(cx - wl * 1.05, eyeY - 12); p.bezierCurveTo(cx - wl * 1.15, top - 6, cx - wl * 0.6, top - 44, cx, top - 46); p.bezierCurveTo(cx + wr * 0.6, top - 44, cx + wr * 1.15, top - 6, cx + wr * 1.05, eyeY - 12);
      p.lineTo(cx + wr * 0.92, eyeY - 36); p.quadraticCurveTo(cx, top + 6, cx - wl * 0.92, eyeY - 36); p.closePath();
      g.fillStyle = metal(cx - wl, top - 40, cx + wr, eyeY, hc); g.fill(p); outline(); g.stroke(p);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - wl * 0.7, top - 6); g.quadraticCurveTo(cx - wl * 0.4, top - 34, cx - 6, top - 40); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, top - 44); g.lineTo(cx, top - 4); g.stroke();
      g.fillStyle = rgba(d.trim, 0.9); g.fillRect(cx - wl * 1.0, eyeY - 40, wl + wr, 5); outline(); g.strokeRect(cx - wl * 1.0, eyeY - 40, wl + wr, 5);
      for (let i = 0; i < 7; i++) { g.fillStyle = '#d6dae0'; g.beginPath(); g.arc(cx - wl * 0.9 + i * ((wl + wr) * 0.9 / 6), eyeY - 37.5, 1.6, 0, 7); g.fill(); }
      // 护耳
      for (const s of [-1, 1]) { const x = cx + s * (s < 0 ? wl : wr); g.fillStyle = metal(x - 10, eyeY, x + 10, eyeY + 40, hc); g.beginPath(); g.moveTo(x - s * 4, eyeY - 12); g.lineTo(x + s * 14, eyeY - 6); g.lineTo(x + s * 10, eyeY + 40); g.lineTo(x - s * 6, eyeY + 28); g.closePath(); g.fill(); outline(); g.stroke(); }
      if (d.head === 'plumehelm' || d.acc.includes('redtassel')) {
        g.fillStyle = '#9a2a24'; g.beginPath(); g.moveTo(cx - 6, top - 44); g.quadraticCurveTo(cx - 10, top - 80, cx + 18, top - 84); g.quadraticCurveTo(cx + 4, top - 66, cx + 6, top - 44); g.closePath(); g.fill();
        for (let i = 0; i < 14; i++) { g.strokeStyle = i % 2 ? '#c8463c' : '#6a1a18'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, top - 46); g.quadraticCurveTo(cx + 6 + i, top - 74, cx + 14 + i * 0.6, top - 82 + i * 0.5); g.stroke(); }
        g.fillStyle = '#d4b064'; g.beginPath(); g.arc(cx, top - 46, 5, 0, 7); g.fill();
      }
      break;
    }
    case 'furcap': {
      g.fillStyle = hc;
      g.beginPath(); g.ellipse(cx, top - 6, wl + 16, 34, 0, Math.PI, 0); g.lineTo(cx + wr + 14, eyeY - 26); g.lineTo(cx - wl - 14, eyeY - 26); g.closePath(); g.fill();
      for (let i = 0; i < 900; i++) { const x = cx + (rng.next() - 0.5) * (wl + wr + 34); const y = top - 36 + rng.next() * 64; g.strokeStyle = rgba(rng.next() < 0.5 ? light(hc, 0.3) : dark(hc, 0.35), 0.55); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng.next() - 0.5) * 5, y + 7 + rng.next() * 3); g.stroke(); }
      g.fillStyle = rgba(light(hc, 0.25), 0.9); g.fillRect(cx - wl - 14, eyeY - 34, wl + wr + 28, 12);
      for (let i = 0; i < 40; i++) { const x = cx - wl - 14 + rng.next() * (wl + wr + 28); g.strokeStyle = rng.next() < 0.5 ? light(hc, 0.5) : dark(hc, 0.2); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, eyeY - 34); g.lineTo(x + (rng.next() - 0.5) * 4, eyeY - 18); g.stroke(); }
      g.fillStyle = '#c9ccd2'; g.beginPath(); g.arc(cx, eyeY - 32, 4, 0, 7); g.fill(); outline(); g.stroke();
      break;
    }
    case 'headband': {
      g.fillStyle = hc; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx - wl * 0.96, eyeY - 34); g.quadraticCurveTo(cx, eyeY - 48, cx + wr * 0.96, eyeY - 34); g.lineTo(cx + wr * 0.94, eyeY - 22); g.quadraticCurveTo(cx, eyeY - 36, cx - wl * 0.94, eyeY - 22); g.closePath(); g.fill(); g.stroke();
      const s = d.yaw >= 0 ? -1 : 1;
      g.beginPath(); g.moveTo(cx + s * wl, eyeY - 30); g.quadraticCurveTo(cx + s * (wl + 30), eyeY - 20, cx + s * (wl + 36), eyeY + 18); g.lineTo(cx + s * (wl + 26), eyeY + 16); g.quadraticCurveTo(cx + s * (wl + 18), eyeY - 14, cx + s * wl, eyeY - 22); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = d.trim; g.beginPath(); g.arc(cx, eyeY - 36, 4, 0, 7); g.fill();
      break;
    }
    case 'feather': {
      // 羽冠 + 兽角
      const cols = ['#a02a1c', '#d8742a', '#e8b84a', '#a02a1c', '#6a1a14'];
      for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.26; const len = 64 - Math.abs(i) * 6; const x0 = cx + i * 10; const y0 = top - 2; g.fillStyle = cols[Math.abs(i) % cols.length]!; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5 + 12, y0 + Math.sin(a) * len * 0.6, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5 - 12, y0 + Math.sin(a) * len * 0.5, x0, y0); g.fill(); g.stroke(); }
      g.fillStyle = '#4a2a1a'; g.fillRect(cx - wl * 0.92, eyeY - 42, wl + wr, 11);
      g.fillStyle = '#d9a24a'; for (let i = 0; i < 8; i++) g.fillRect(cx - wl * 0.9 + i * ((wl + wr) * 0.9 / 7), eyeY - 40, 5, 7);
      break;
    }
    case 'hood': {
      g.fillStyle = hc; const p = new Path2D();
      p.moveTo(cx - wl * 1.15, eyeY + 30); p.bezierCurveTo(cx - wl * 1.3, top - 20, cx - wl * 0.5, top - 46, cx, top - 46); p.bezierCurveTo(cx + wr * 0.5, top - 46, cx + wr * 1.3, top - 20, cx + wr * 1.15, eyeY + 30);
      p.lineTo(cx + wr * 0.96, eyeY + 6); p.bezierCurveTo(cx + wr * 0.9, eyeY - 36, cx + wr * 0.4, top + 4, cx, top + 6); p.bezierCurveTo(cx - wl * 0.4, top + 4, cx - wl * 0.9, eyeY - 36, cx - wl * 0.96, eyeY + 6); p.closePath();
      const hg = g.createLinearGradient(cx - wl, top, cx + wr, eyeY); hg.addColorStop(0, light(hc, 0.2)); hg.addColorStop(1, dark(hc, 0.5));
      g.fillStyle = hg; g.fill(p); outline(); g.stroke(p);
      for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - wl + i * ((wl + wr) / 7), top - 30); g.quadraticCurveTo(cx - wl * 1.1 + i * ((wl + wr) / 7), top + 10, cx - wl * 1.05 + i * ((wl + wr) / 7), eyeY + 20); g.stroke(); }
      break;
    }
    case 'scarf': {
      g.fillStyle = hc; const p = new Path2D();
      p.moveTo(cx - wl * 1.05, eyeY - 6); p.bezierCurveTo(cx - wl * 1.2, top - 20, cx - wl * 0.5, top - 30, cx, top - 30); p.bezierCurveTo(cx + wr * 0.5, top - 30, cx + wr * 1.2, top - 20, cx + wr * 1.05, eyeY - 6);
      p.lineTo(cx + wr * 0.94, eyeY - 28); p.quadraticCurveTo(cx, eyeY - 44, cx - wl * 0.94, eyeY - 28); p.closePath();
      const sg = g.createLinearGradient(cx - wl, top, cx + wr, eyeY); sg.addColorStop(0, light(hc, 0.2)); sg.addColorStop(1, dark(hc, 0.45));
      g.fillStyle = sg; g.fill(p); outline(); g.stroke(p);
      for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - wl + i * 22, top - 22); g.quadraticCurveTo(cx - wl + i * 22 + 12, top + 6, cx - wl + i * 22 + 4, eyeY - 30); g.stroke(); }
      const s = d.yaw >= 0 ? -1 : 1; g.fillStyle = hc; g.beginPath(); g.moveTo(cx + s * wl * 0.9, eyeY - 30); g.quadraticCurveTo(cx + s * (wl + 34), eyeY - 10, cx + s * (wl + 30), eyeY + 44); g.lineTo(cx + s * (wl + 16), eyeY + 36); g.quadraticCurveTo(cx + s * (wl + 14), eyeY, cx + s * wl * 0.9, eyeY - 20); g.closePath(); g.fill(); outline(); g.stroke();
      break;
    }
    case 'taoist': case 'scholar': {
      const tall = d.head === 'taoist';
      const p = new Path2D(); const hh = tall ? 66 : 38;
      p.moveTo(cx - wl * 0.74, eyeY - 38); p.lineTo(cx - wl * 0.62, top - hh * 0.4); p.quadraticCurveTo(cx, top - hh - 6, cx + wr * 0.62, top - hh * 0.4); p.lineTo(cx + wr * 0.74, eyeY - 38); p.quadraticCurveTo(cx, eyeY - 52, cx - wl * 0.74, eyeY - 38); p.closePath();
      const tg = g.createLinearGradient(cx - wl, top - hh, cx + wr, top); tg.addColorStop(0, light(hc, 0.25)); tg.addColorStop(1, dark(hc, 0.45));
      g.fillStyle = tg; g.fill(p); outline(); g.stroke(p);
      if (tall) { g.strokeStyle = rgba(d.trim, 0.8); g.lineWidth = 2; for (const k of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(cx + k * W0, eyeY - 40); g.lineTo(cx + k * W0 * 0.7, top - hh + 6); g.stroke(); } }
      else { const s = d.yaw >= 0 ? -1 : 1; g.fillStyle = tg; for (const o of [-1, 1]) { g.beginPath(); g.moveTo(cx + o * wl * 0.7, eyeY - 42); g.lineTo(cx + o * (wl + 36 * (o === s ? 1 : 0.8)), eyeY - 50); g.lineTo(cx + o * (wl + 36), eyeY - 40); g.lineTo(cx + o * wl * 0.7, eyeY - 34); g.closePath(); g.fill(); outline(); g.stroke(); } }
      g.fillStyle = '#c9a85a'; g.fillRect(cx - wl * 0.74, eyeY - 40, (wl + wr) * 0.74, 5);
      break;
    }
    case 'guan': {
      // 束发小冠 + 簪
      g.fillStyle = metal(cx - 22, top - 44, cx + 22, top - 8, '#c9a85a');
      g.beginPath(); g.moveTo(cx - 20, top - 6); g.quadraticCurveTo(cx - 24, top - 38, cx, top - 42); g.quadraticCurveTo(cx + 24, top - 38, cx + 20, top - 6); g.closePath(); g.fill(); outline(); g.stroke();
      g.strokeStyle = '#e8d49a'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 40, top - 28); g.lineTo(cx + 40, top - 20); g.stroke();
      g.fillStyle = '#6a8a7a'; g.beginPath(); g.arc(cx, top - 22, 4, 0, 7); g.fill();
      break;
    }
    case 'hairpin': {
      g.strokeStyle = '#d8c080'; g.lineWidth = 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 34, top - 12); g.lineTo(cx + 30, top - 30); g.stroke();
      g.fillStyle = '#cfd8e8'; g.beginPath(); g.arc(cx + 32, top - 31, 5, 0, 7); g.fill();
      g.fillStyle = hc; g.beginPath(); g.moveTo(cx - 14, top - 14); g.lineTo(cx, top - 36); g.lineTo(cx + 14, top - 14); g.closePath(); g.fill();
      break;
    }
    case 'moon': {
      g.fillStyle = metal(cx - 40, top - 40, cx + 40, top, '#d8dce8');
      g.beginPath(); g.moveTo(cx - 50, top + 2); g.quadraticCurveTo(cx - 52, top - 40, cx, top - 32); g.quadraticCurveTo(cx + 52, top - 40, cx + 50, top + 2); g.quadraticCurveTo(cx, top - 20, cx - 50, top + 2); g.fill(); outline(); g.stroke();
      g.fillStyle = '#e8ecf6'; g.beginPath(); g.arc(cx, top - 38, 15, 0.7, Math.PI * 2 - 0.7); g.arc(cx + 6, top - 38, 12, Math.PI * 2 - 0.9, 0.9, true); g.fill();
      g.strokeStyle = '#cfd8e8'; g.lineWidth = 1.6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 40, top - 4); g.lineTo(cx + s * 44, top + 46); g.stroke(); g.fillStyle = '#9aa6c4'; g.beginPath(); g.arc(cx + s * 44, top + 50, 3, 0, 7); g.fill(); }
      break;
    }
    case 'crown': break;
    default: break;
  }
  void hairC;
}

interface FaceGeo { cx: number; top: number; chinY: number; eyeY: number; noseY: number; mouthY: number; W0: number; wl: number; wr: number }

/** 以椭球 + 五官起伏高度场逐像素计算面部明暗，使脸有真实体积感。光源在左上前方。 */
function shadeFace(g: CanvasRenderingContext2D, d: PortraitDesign, path: Path2D, f: FaceGeo, skin: string): void {
  const x0 = Math.floor(f.cx - f.wl - 8); const x1 = Math.ceil(f.cx + f.wr + 8);
  const y0 = Math.floor(f.top - 6); const y1 = Math.ceil(f.chinY + 16);
  const w = x1 - x0; const h = y1 - y0;
  const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
  const mg = mask.getContext('2d')!;
  mg.translate(-x0, -y0); mg.fillStyle = '#fff'; mg.fill(path);
  const md = mg.getImageData(0, 0, w, h);
  const out = g.createImageData(w, h);
  const yaw = d.yaw;
  const hcx = f.cx; const hcy = (f.top + f.chinY) / 2 + 6;
  const rx = (f.wl + f.wr) / 2 * 1.04; const ry = (f.chinY - f.top) / 2 * 1.04;
  const th = yaw * 0.55; const cth = Math.cos(th); const sth = Math.sin(th);
  const gap = f.W0 * 0.43; const nx0 = f.cx + yaw * f.W0 * 0.3; const mx0 = f.cx + yaw * f.W0 * 0.2; const sh = yaw * f.W0 * 0.18;
  const fem = d.female ? 0.6 : 1;
  const gaunt = 1 - d.cheek;
  type B = [number, number, number, number, number];
  const bumps: B[] = [
    [nx0, (f.eyeY + f.noseY) / 2, 5, 24, 13 * d.noseLen * (d.noseW > 1.05 ? 1.1 : 1)],
    [nx0, f.noseY - 3, 9, 7, 11],
    [nx0 - 9 * d.noseW, f.noseY + 1, 5, 5, 5], [nx0 + 9 * d.noseW, f.noseY + 1, 5, 5, 5],
    [f.cx - gap + sh, f.eyeY - 17, 21, 5, 7 * fem * (0.7 + d.browThick * 0.6)], [f.cx + gap + sh, f.eyeY - 17, 21, 5, 7 * fem * (0.7 + d.browThick * 0.6)],
    [f.cx - gap + sh, f.eyeY - 1, 15, 9, -9], [f.cx + gap + sh, f.eyeY - 1, 15, 9, -9],
    [f.cx - f.W0 * 0.62 + sh, f.eyeY + 24, 15, 11, 5 + gaunt * 4], [f.cx + f.W0 * 0.62 + sh, f.eyeY + 24, 15, 11, 5 + gaunt * 4],
    [f.cx - f.W0 * 0.52 + sh, f.eyeY + 48, 13, 12, -3 - gaunt * 6], [f.cx + f.W0 * 0.52 + sh, f.eyeY + 48, 13, 12, -3 - gaunt * 6],
    [mx0, f.mouthY + 2, 17, 6, 4 + d.lip * 2], [mx0, f.mouthY + 15, 12, 4, -4], [f.cx, f.chinY - 12, 15, 9, 5],
    [f.cx + sh * 0.5, f.top + 30, 40, 18, 3],
    [f.cx - f.W0 * 0.8 + sh, f.eyeY - 14, 8, 22, -3], [f.cx + f.W0 * 0.8 + sh, f.eyeY - 14, 8, 22, -3],
  ];
  const L = [-0.55, -0.5, 0.68]; const ln = Math.hypot(L[0]!, L[1]!, L[2]!); const lx = L[0]! / ln; const ly = L[1]! / ln; const lz = L[2]! / ln;
  const sk = toRGB(skin); const warm = toRGB(mix(skin, '#6e4038', 0.5));
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = md.data[(j * w + i) * 4 + 3]!;
      if (a === 0) continue;
      const x = x0 + i; const y = y0 + j;
      const u = (x - hcx) / rx; const v = (y - hcy) / ry;
      const r2 = u * u + v * v;
      const zz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, r2)));
      let nx = u * 0.62; let ny = v * 0.42; let nz = Math.max(0.35, zz);
      // 转向
      const rx2 = nx * cth + nz * sth; const rz2 = -nx * sth + nz * cth; nx = rx2; nz = rz2;
      // 起伏
      let gx = 0; let gy = 0;
      for (const b of bumps) {
        const dx = x - b[0]; const dy = y - b[1];
        const e = b[4] * Math.exp(-(dx * dx) / (2 * b[2] * b[2]) - (dy * dy) / (2 * b[3] * b[3]));
        gx += -e * dx / (b[2] * b[2]); gy += -e * dy / (b[3] * b[3]);
      }
      nx -= gx * 0.09; ny -= gy * 0.09;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
      let shade = 0.5 + 0.62 * Math.pow(diff, 0.8);
      // 边缘轮廓变暗
      shade *= 1 - Math.max(0, r2 - 0.6) * 0.35;
      const t = Math.max(0, Math.min(1, (shade - 0.45) / 0.55));
      const o = (j * w + i) * 4;
      // 阴影偏暖（次表面散射感）
      out.data[o] = cl((warm[0] + (sk[0] - warm[0]) * t) * Math.min(1.12, shade * 1.02));
      out.data[o + 1] = cl((warm[1] + (sk[1] - warm[1]) * t) * Math.min(1.12, shade));
      out.data[o + 2] = cl((warm[2] + (sk[2] - warm[2]) * t) * Math.min(1.12, shade * 0.97));
      out.data[o + 3] = a;
    }
  }
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
  tmp.getContext('2d')!.putImageData(out, 0, 0);
  g.drawImage(tmp, x0, y0);
}
