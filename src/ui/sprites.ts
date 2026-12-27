/**
 * 战场人物：全部用 Canvas 代码绘制，预渲染成帧并缓存。
 * 体型按真实比例（约七头身），以两段式骨架摆姿势：站、行、戒备、攻击、受击、倒下、溃逃。
 * 坐标约定：脚下为原点，向上为负；一名士兵身高约 46 单位；默认朝右。
 */
import { plat } from './platform';
export interface SpriteDims { W: number; H: number; FOOT: number }
export const SOLDIER_DIMS: SpriteDims = { W: 116, H: 96, FOOT: 80 };
export const HERO_DIMS: SpriteDims = { W: 184, H: 168, FOOT: 140 };

export type WeaponKind = 'halberd' | 'glaive' | 'spear' | 'axe' | 'sword' | 'bow' | 'staff';
export interface HeroLook { id: number; ch: string; weapon: WeaponKind; mounted: boolean; cape: string; female?: boolean; scholar?: boolean }
export type PoseKind = 'idle' | 'walk' | 'attack' | 'hit' | 'fall' | 'flee';
export interface Pose { kind: PoseKind; frame: number }
export const FRAMES: Record<PoseKind, number> = { idle: 2, walk: 6, attack: 4, hit: 1, fall: 3, flee: 6 };

type G = CanvasRenderingContext2D;
type P = [number, number];

/** 裁去透明边后的一帧；x、y 为相对脚下原点的像素偏移 */
export interface Frame { c: HTMLCanvasElement; x: number; y: number }
const cache = new Map<string, Frame>();
export function clearSprites(): void { cache.clear(); }

// ---------- 颜色 ----------
const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function mix(a: string, b: string, k: number): string {
  const x = rgb(a); const y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, '0')).join('');
}
const lite = (c: string, k: number) => mix(c, '#fff6e0', k);
const dark = (c: string, k: number) => mix(c, '#0c0b10', k);
const OL = '#15130f';

interface Kit { cloth: string; clothD: string; lacquer: string; iron: string; ironL: string; ironD: string; leather: string; wood: string; skin: string; accent: string; hair: string }
/** 以势力色为引，压低饱和度；每名士兵的皮肤、布料、铁色略有差异 */
function kitOf(color: string, v: number, hero: boolean): Kit {
  const base = mix(color, '#6a6258', hero ? 0.32 : 0.5);
  const cloth = [base, dark(base, 0.12), mix(base, '#7d7462', 0.18)][v % 3]!;
  const iron = ['#72767c', '#686b70', '#7b7a76'][v % 3]!;
  return {
    cloth, clothD: dark(cloth, 0.38), lacquer: dark(mix(color, '#3a2c26', 0.5), 0.2), iron, ironL: lite(iron, 0.42), ironD: dark(iron, 0.45),
    leather: ['#5c4631', '#4f3c2b', '#66503a'][v % 3]!, wood: '#6b5138', skin: ['#b98d68', '#a67a58', '#c49a76'][v % 3]!, accent: mix(color, '#7d7466', hero ? 0.16 : 0.3), hair: ['#1d1916', '#2a221c', '#17161a'][v % 3]!,
  };
}

// ---------- 基本笔法 ----------
function joint(a: P, b: P, l1: number, l2: number, bend: 1 | -1): P {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const d = Math.min(l1 + l2 - 0.01, Math.max(0.01, Math.hypot(dx, dy)));
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
  const ux = dx / (Math.hypot(dx, dy) || 1); const uy = dy / (Math.hypot(dx, dy) || 1);
  return [a[0] + ux * c - uy * h * bend, a[1] + uy * c + ux * h * bend];
}
function seg(g: G, pts: P[], w: number, col: string, hi?: string): void {
  const path = () => { g.beginPath(); g.moveTo(...pts[0]!); for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]!); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  path(); g.lineWidth = w + 1; g.strokeStyle = OL; g.stroke();
  path(); g.lineWidth = w; g.strokeStyle = col; g.stroke();
  if (hi) { g.save(); g.translate(-w * 0.18, -w * 0.12); path(); g.lineWidth = w * 0.32; g.strokeStyle = hi; g.globalAlpha *= 0.7; g.stroke(); g.restore(); }
}
function poly(g: G, pts: P[], fill: string, line = 0.7): void {
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath();
  g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = OL; g.stroke(); }
}
const polar = (o: P, a: number, d: number): P => [o[0] + Math.cos(a) * d, o[1] + Math.sin(a) * d];
const lerp = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

// ---------- 姿势 ----------
interface Rig { hip: P; neck: P; head: P; shR: P; shL: P; footF: P; footB: P; handR: P; handL: P; wpn: number; grip: P }
/** 步态：返回前后脚位置 */
function stride(k: number, len: number, lift: number): [P, P] {
  const f = (p: number): P => { const a = p * Math.PI * 2; return [Math.cos(a) * len, -Math.max(0, Math.sin(a)) * lift]; };
  return [f(k), f(k + 0.5)];
}

type Arm = 'spear' | 'shield' | 'axe' | 'bow' | 'xbow' | 'staff' | 'sword' | 'glaive' | 'none';
function rig(p: Pose, arm: Arm, seated: boolean): Rig {
  const n = FRAMES[p.kind]; const k = p.frame / n;
  let hip: P = [0, -22]; let lean = 0.06; let footF: P = [5, 0]; let footB: P = [-5, 0]; let nod = 0;
  if (p.kind === 'walk') { [footF, footB] = stride(k, 7, 4); hip = [0, -22 + Math.abs(Math.sin(k * Math.PI * 2)) * 1.1]; lean = 0.12; }
  else if (p.kind === 'flee') { [footF, footB] = stride(k, 11, 8); hip = [0, -21 + Math.abs(Math.sin(k * Math.PI * 2)) * 1.6]; lean = 0.42; nod = 0.12; }
  else if (p.kind === 'idle') { footF = [6, 0]; footB = [-6, 0]; hip = [0, -21.4 + (p.frame ? 0.5 : 0)]; }
  else if (p.kind === 'attack') { const s = [-0.18, 0.05, 0.36, 0.22][p.frame]!; lean = s; footF = [[5, 0], [8, 0], [12, 0], [10, 0]][p.frame] as P; footB = [-7, 0]; hip = [[-2, -21.4], [0, -21], [3, -19.6], [2, -20.4]][p.frame] as P; }
  else if (p.kind === 'hit') { lean = -0.34; footF = [3, 0]; footB = [-9, 0]; hip = [-2, -20.6]; nod = -0.3; }
  else if (p.kind === 'fall') { if (p.frame === 0) { lean = -0.5; hip = [-3, -16]; footF = [6, 0]; footB = [-7, 0]; nod = -0.4; } else if (p.frame === 2) { lean = 0.04; hip = [0, -21.4]; footF = [4, 0]; footB = [-4, -1]; nod = 0.1; } else { lean = 0.72; hip = [0, -11]; footF = [6, 0]; footB = [-12, 0]; nod = 0.5; } }
  if (seated) { hip = [hip[0] * 0.3, 0]; lean *= 0.8; }
  const up = (d: number): P => [hip[0] + Math.sin(lean) * d, hip[1] - Math.cos(lean) * d];
  const neck = up(15.4); const head: P = [neck[0] + Math.sin(lean + nod) * 5 + 0.6, neck[1] - Math.cos(lean + nod) * 4.9];
  const c = up(13.2); const shR: P = [c[0] + 1.6, c[1] + 0.4]; const shL: P = [c[0] - 1.4, c[1]];
  const wob = p.kind === 'walk' ? Math.sin(k * Math.PI * 2) * 0.8 : 0;
  let grip: P = [shR[0] + 6, shR[1] + 8]; let wpn = -1.2; let handL: P | null = null;
  const at = p.kind === 'attack' ? p.frame : -1;
  switch (arm) {
    case 'spear': {
      if (at >= 0) { wpn = [-0.12, -0.08, -0.03, -0.06][at]!; grip = [shR[0] + [-1, 3, 12, 6][at]!, shR[1] + [5, 5.4, 5, 5.4][at]!]; }
      else if (seated) { wpn = -0.62; grip = [shR[0] + 5, shR[1] + 8 + wob]; }
      else { wpn = p.kind === 'idle' ? -1.32 : -1.2; grip = [shR[0] + 5.4, shR[1] + 8 + wob]; }
      handL = polar(grip, wpn, -7.5); break;
    }
    case 'glaive': case 'axe': {
      const big = arm === 'glaive';
      if (at >= 0) { wpn = [-2.35, -1.5, -0.1, 0.42][at]!; grip = [shR[0] + [-1, 4, 10, 8][at]!, shR[1] + [-3, -2, 6, 10][at]!]; }
      else { wpn = p.kind === 'idle' ? -1.05 : -1.22; grip = [shR[0] + 5, shR[1] + 9 + wob]; }
      handL = polar(grip, wpn, big ? -8 : -6.5); break;
    }
    case 'sword': {
      if (at >= 0) { wpn = [-2.2, -1.2, -0.05, 0.5][at]!; grip = [shR[0] + [0, 6, 12, 10][at]!, shR[1] + [-4, -3, 4, 9][at]!]; } else { wpn = -0.75; grip = [shR[0] + 6, shR[1] + 9 + wob]; }
      handL = [shL[0] + 5, shL[1] + 10]; break;
    }
    case 'shield': {
      if (at >= 0) { wpn = [-2.0, -0.9, -0.05, 0.2][at]!; grip = [shR[0] + [-2, 4, 12, 9][at]!, shR[1] + [-3, 0, 5, 7][at]!]; } else { wpn = -1.0; grip = [shR[0] + 3, shR[1] + 9 + wob]; }
      handL = [shL[0] + 9 + (at === 2 ? 2 : 0), shL[1] + 8]; break;
    }
    case 'bow': {
      const aim = at >= 0 ? -0.14 : p.kind === 'idle' ? 0.4 : 0.7;
      handL = polar(shL, aim, at >= 0 ? 13.6 : 11); wpn = aim;
      grip = at < 0 ? polar(handL, aim, -4) : at === 0 ? polar(handL, aim, -6) : at === 1 ? polar(handL, aim, -13) : polar(handL, aim, -11); break;
    }
    case 'xbow': {
      wpn = at >= 0 ? -0.04 : 0.45; grip = [shR[0] + 5.5 - (at === 2 ? 1.6 : 0), shR[1] + (at >= 0 ? 2.6 : 8)]; handL = polar(grip, wpn, 6.5); break;
    }
    case 'staff': {
      if (at >= 0) { wpn = [-1.75, -1.3, -0.75, -1.1][at]!; grip = [shR[0] + [3, 6, 11, 8][at]!, shR[1] + [2, 0, 1, 4][at]!]; } else { wpn = -1.5; grip = [shR[0] + 7, shR[1] + 7 + wob]; }
      handL = at >= 0 ? [shL[0] + 10, shL[1] - 2] : [shL[0] + 5, shL[1] + 10]; break;
    }
    default: {
      const s = Math.sin(k * Math.PI * 2); grip = [shR[0] + 5 + s * 6, shR[1] + 7 - Math.abs(s) * 2]; handL = [shL[0] + 5 - s * 6, shL[1] + 7 - Math.abs(s) * 2];
    }
  }
  if (p.kind === 'hit') { grip = [grip[0] - 3, grip[1] - 3]; wpn -= 0.5; handL = [shL[0] + 8, shL[1] - 1]; }
  if (p.kind === 'fall' && p.frame === 2) { grip = [shR[0] + 11, shR[1] + 1]; handL = [shL[0] - 8, shL[1] + 9]; wpn = -1.5; }
  else if (p.kind === 'fall') { grip = [shR[0] + 6, shR[1] + (p.frame ? 10 : -2)]; handL = [shL[0] + 3, shL[1] + (p.frame ? 11 : -5)]; wpn = 1.1; }
  return { hip, neck, head, shR, shL, footF, footB, handR: grip, handL: handL!, wpn, grip };
}

// ---------- 兵器 ----------
function blade(g: G, k: Kit, tip: P, a: number, len: number, w: number, curve: number): void {
  g.save(); g.translate(...tip); g.rotate(a);
  g.beginPath(); g.moveTo(0, -w * 0.3); g.quadraticCurveTo(len * 0.5, -w * 0.8 - curve, len, -curve * 0.3); g.quadraticCurveTo(len * 0.5, w * 0.7 - curve * 0.4, 0, w * 0.5); g.closePath();
  g.fillStyle = k.iron; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke();
  g.beginPath(); g.moveTo(1, 0); g.quadraticCurveTo(len * 0.5, -curve * 0.7, len * 0.95, -curve * 0.3); g.lineWidth = 0.5; g.strokeStyle = k.ironL; g.stroke();
  g.restore();
}
function weapon(g: G, k: Kit, arm: Arm, r: Rig, kind: WeaponKind | null, s: number, at: number): void {
  const { grip, wpn } = r;
  const pole = (back: number, fwd: number, w = 1.3) => { seg(g, [polar(grip, wpn, -back), polar(grip, wpn, fwd)], w * s, k.wood, lite(k.wood, 0.3)); return polar(grip, wpn, fwd); };
  if (arm === 'spear') {
    const t = pole(16 * s, 28 * s);
    blade(g, k, t, wpn, 7.5 * s, 2.6 * s, 0);
    seg(g, [polar(t, wpn + 1.9, 0.5), polar(t, wpn + 2.4, 4.5 * s)], 1.1, k.accent);
  } else if (arm === 'axe') {
    const t = pole(8 * s, 14 * s, 1.6);
    g.save(); g.translate(...t); g.rotate(wpn);
    g.beginPath(); g.moveTo(-3.4 * s, 0); g.quadraticCurveTo(-1 * s, 3 * s, -4 * s, 7.6 * s); g.quadraticCurveTo(2 * s, 9.4 * s, 5 * s, 5 * s); g.quadraticCurveTo(2.6 * s, 2 * s, 2 * s, 0); g.closePath();
    g.fillStyle = k.iron; g.fill(); g.lineWidth = 0.7; g.strokeStyle = OL; g.stroke();
    g.beginPath(); g.moveTo(-3.6 * s, 7.3 * s); g.quadraticCurveTo(2 * s, 8.8 * s, 4.6 * s, 5 * s); g.lineWidth = 0.8; g.strokeStyle = k.ironL; g.stroke(); g.restore();
  } else if (arm === 'glaive') {
    const t = pole(15 * s, 21 * s, 1.5);
    if (kind === 'halberd') { blade(g, k, t, wpn, 9 * s, 2.8 * s, 0); g.save(); g.translate(...polar(t, wpn, 1)); g.rotate(wpn); g.beginPath(); g.moveTo(0, 0.8); g.quadraticCurveTo(3 * s, 3 * s, 1 * s, 7 * s); g.quadraticCurveTo(7 * s, 5 * s, 6 * s, 0.8); g.closePath(); g.fillStyle = k.iron; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke(); g.restore(); }
    else blade(g, k, t, wpn, 15 * s, 5 * s, 3.4 * s);
    seg(g, [t, polar(t, wpn + 2.2, 5 * s)], 1.2, k.accent);
  } else if (arm === 'sword' || arm === 'shield') {
    seg(g, [polar(grip, wpn, -2.6), grip], 1.4, k.leather);
    seg(g, [polar(polar(grip, wpn, 1), wpn + 1.57, 2), polar(polar(grip, wpn, 1), wpn - 1.57, 2)], 1, k.ironD);
    blade(g, k, polar(grip, wpn, 1.2), wpn, (arm === 'shield' ? 12 : 17) * s, 2 * s, arm === 'shield' ? 0 : 0.8);
  } else if (arm === 'bow') {
    const h = r.handL; const L = 12.5 * s;
    const a: P = polar(h, wpn - 1.75, L); const b: P = polar(h, wpn + 1.75, L); const m = polar(h, wpn, 2.4);
    g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...b); g.lineWidth = 2; g.strokeStyle = OL; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = lite(k.wood, 0.15); g.stroke();
    const pull = at === 1 || at === 0 ? r.handR : lerp(a, b, 0.5);
    g.beginPath(); g.moveTo(...a); g.lineTo(...pull); g.lineTo(...b); g.lineWidth = 0.45; g.strokeStyle = '#d8d0bc'; g.stroke();
    if (at === 0 || at === 1) { seg(g, [r.handR, polar(h, wpn, 4)], 0.5, '#cbb98f'); }
  } else if (arm === 'xbow') {
    seg(g, [polar(grip, wpn, -5), polar(grip, wpn, 12)], 2, k.wood, lite(k.wood, 0.3));
    const c = polar(grip, wpn, 10); const a = polar(c, wpn - 1.9, 7); const b = polar(c, wpn + 1.9, 7);
    g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...polar(c, wpn, 2.6), ...b); g.lineWidth = 1.9; g.strokeStyle = OL; g.stroke(); g.lineWidth = 1.1; g.strokeStyle = k.iron; g.stroke();
    g.beginPath(); g.moveTo(...a); g.lineTo(...polar(grip, wpn, at === 2 ? 9 : 2)); g.lineTo(...b); g.lineWidth = 0.45; g.strokeStyle = '#d8d0bc'; g.stroke();
  } else if (arm === 'staff') {
    const t = pole(13 * s, 20 * s, 1.4);
    const ox = t[0]; const oy = t[1];
    poly(g, [[ox - 2.8, oy - 1], [ox + 2.8, oy - 1], [ox + 1.8, oy + 3], [ox - 1.8, oy + 3]], k.ironD);
    const gr = g.createRadialGradient(ox, oy - 4, 0, ox, oy - 4, 8 * s); gr.addColorStop(0, 'rgba(255,214,130,0.95)'); gr.addColorStop(0.4, 'rgba(232,132,50,0.6)'); gr.addColorStop(1, 'rgba(200,80,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(ox, oy - 4, (at === 2 ? 11 : 8) * s, 0, 7); g.fill();
    g.fillStyle = '#f2b050'; g.beginPath(); g.moveTo(ox - 1.8, oy - 1); g.quadraticCurveTo(ox - 2.4, oy - 5, ox + 0.4, oy - 9); g.quadraticCurveTo(ox + 2.6, oy - 4, ox + 1.8, oy - 1); g.fill();
  }
}
function towerShield(g: G, k: Kit, o: P): void {
  g.save(); g.translate(o[0] + 1.5, o[1] + 4);
  g.beginPath(); g.moveTo(-5, -13); g.quadraticCurveTo(0.5, -15.5, 5, -12.5); g.lineTo(5.4, 11); g.quadraticCurveTo(0.5, 15, -4.6, 11.5); g.closePath();
  const gr = g.createLinearGradient(-5, 0, 6, 0); gr.addColorStop(0, lite(k.accent, 0.1)); gr.addColorStop(0.5, dark(k.accent, 0.18)); gr.addColorStop(1, dark(k.accent, 0.5));
  g.fillStyle = gr; g.fill(); g.lineWidth = 1.5; g.strokeStyle = k.ironD; g.stroke(); g.lineWidth = 0.5; g.strokeStyle = OL; g.stroke();
  g.strokeStyle = dark(k.accent, 0.55); g.lineWidth = 0.5; for (const x of [-2.2, 1.6]) { g.beginPath(); g.moveTo(x, -13.6); g.lineTo(x + 0.1, 12.6); g.stroke(); }
  g.fillStyle = k.iron; g.beginPath(); g.ellipse(0.2, -1, 2.4, 3, 0, 0, 7); g.fill(); g.lineWidth = 0.5; g.strokeStyle = OL; g.stroke();
  g.fillStyle = k.ironL; g.beginPath(); g.ellipse(-0.5, -2, 0.8, 1.1, 0, 0, 7); g.fill(); g.restore();
}

// ---------- 身体 ----------
interface Outfit { armor: 'lamellar' | 'heavy' | 'leather' | 'robe'; helm: 'cone' | 'closed' | 'cap' | 'cloth' | 'hood' | 'crest' | 'wing' | 'crown' | 'bun'; legs: string; sleeve: string; cape?: string }
const armPts = (sh: P, hand: P): P[] => [sh, joint(sh, hand, 7.4, 7.2, -1), hand];

function torso(g: G, k: Kit, r: Rig, o: Outfit): void {
  const { hip, neck } = r; const ax = neck[0] - hip[0]; const ay = neck[1] - hip[1]; const L = Math.hypot(ax, ay); const ux = ax / L; const uy = ay / L; const nx = -uy; const ny = ux;
  const at = (d: number, w: number): P => [hip[0] + ux * d + nx * w, hip[1] + uy * d + ny * w];
  const body = o.armor === 'robe' ? k.cloth : o.armor === 'leather' ? k.leather : o.armor === 'heavy' ? k.iron : mix(k.iron, k.leather, 0.35);
  const shape: P[] = [at(-1, -4), at(6, -3.5), at(12.6, -4.6), at(15, -2.4), at(15, 2.4), at(12.6, 4.7), at(6, 3.7), at(-1, 4.1)];
  const gr = g.createLinearGradient(...at(8, -4.6), ...at(8, 4.8)); gr.addColorStop(0, dark(body, 0.45)); gr.addColorStop(0.6, body); gr.addColorStop(1, lite(body, 0.22));
  g.beginPath(); shape.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = gr; g.fill(); g.lineWidth = 0.8; g.strokeStyle = OL; g.stroke();
  if (o.armor === 'lamellar' || o.armor === 'heavy') {
    // 札甲：横排甲片
    g.lineWidth = 0.45; g.strokeStyle = dark(body, 0.6);
    for (let d = 1.4; d < 13; d += 2.1) { g.beginPath(); g.moveTo(...at(d, -3.9)); g.lineTo(...at(d - 0.4, 4)); g.stroke(); }
    g.strokeStyle = lite(body, 0.35); g.lineWidth = 0.35; for (let d = 2.1; d < 13; d += 2.1) { g.beginPath(); g.moveTo(...at(d, 0.4)); g.lineTo(...at(d - 0.2, 3.6)); g.stroke(); }
    if (o.armor === 'heavy') { g.fillStyle = k.ironL; g.beginPath(); g.ellipse(...at(9.4, 1.6), 1.9, 2.2, 0, 0, 7); g.fill(); g.lineWidth = 0.5; g.strokeStyle = OL; g.stroke(); }
  } else if (o.armor === 'leather') { g.lineWidth = 0.6; g.strokeStyle = dark(k.leather, 0.5); g.beginPath(); g.moveTo(...at(14, -2.6)); g.lineTo(...at(2, 3.6)); g.stroke(); }
  else { g.lineWidth = 0.7; g.strokeStyle = k.clothD; g.beginPath(); g.moveTo(...at(14.5, 1.8)); g.lineTo(...at(0, 0.2)); g.stroke(); }
  // 腰带与势力色束带
  poly(g, [at(-0.6, -4.2), at(1.8, -4), at(1.6, 4.1), at(-0.8, 4.2)], k.accent, 0.5);
}
function skirt(g: G, k: Kit, r: Rig, o: Outfit, seated: boolean): void {
  const h = r.hip; const long = o.armor === 'robe';
  if (seated) { poly(g, [[h[0] - 4.4, h[1] - 1], [h[0] + 4.6, h[1] - 1], [h[0] + 8, h[1] + 7], [h[0] + 1, h[1] + 9], [h[0] - 4.8, h[1] + 5]], long ? k.cloth : o.armor === 'heavy' ? k.ironD : k.clothD); return; }
  const f = (r.footF[0] - r.footB[0]) * 0.16; const len = long ? 17.5 : 8.4;
  const pts: P[] = [[h[0] - 4.3, h[1] - 1], [h[0] + 4.4, h[1] - 1], [h[0] + 5.6 + Math.max(0, r.footF[0] * 0.3), h[1] + len], [h[0] + f, h[1] + len + 0.8], [h[0] - 5.4 + Math.min(0, r.footB[0] * 0.3), h[1] + len - 0.4]];
  const gr = g.createLinearGradient(h[0] - 6, 0, h[0] + 6, 0); gr.addColorStop(0, k.clothD); gr.addColorStop(1, lite(k.cloth, 0.08)); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = gr; g.fill(); g.lineWidth = 0.7; g.strokeStyle = OL; g.stroke();
  if (o.armor === 'lamellar' || o.armor === 'heavy') { // 腿裙甲片
    const c = o.armor === 'heavy' ? k.iron : mix(k.iron, k.leather, 0.45);
    poly(g, [[h[0] - 0.2, h[1]], [h[0] + 4.8, h[1]], [h[0] + 6, h[1] + 7], [h[0] + 0.6, h[1] + 7.6]], c, 0.6);
    g.strokeStyle = dark(c, 0.55); g.lineWidth = 0.4; for (const d of [2, 4, 6]) { g.beginPath(); g.moveTo(h[0], h[1] + d); g.lineTo(h[0] + 5.4, h[1] + d - 0.2); g.stroke(); }
  }
}
function head(g: G, k: Kit, r: Rig, o: Outfit, s: number, female: boolean): void {
  const [x, y] = r.head; const a = Math.atan2(r.head[0] - r.neck[0], -(r.head[1] - r.neck[1]));
  g.save(); g.translate(x, y); g.rotate(a * 0.8);
  seg(g, [[-0.6, 3], [-0.4, 5]], 2.6, dark(k.skin, 0.25));
  if (female && o.helm !== 'closed') { g.beginPath(); g.moveTo(-2, -2.6); g.quadraticCurveTo(-6.6, 2, -5.4, 11); g.quadraticCurveTo(-3, 9, -1.4, 3); g.closePath(); g.fillStyle = k.hair; g.fill(); }
  // 面部（侧四分之三）
  g.beginPath(); g.moveTo(-2.6, -2.4); g.quadraticCurveTo(0, -4.4, 2.4, -2.6); g.lineTo(3, -0.2); g.lineTo(3.6, 0.9); g.lineTo(2.8, 1.3); g.lineTo(2.5, 3); g.quadraticCurveTo(0.8, 4.4, -1.4, 3.2); g.quadraticCurveTo(-3, 1, -2.6, -2.4); g.closePath();
  const gr = g.createLinearGradient(-3, 0, 3.4, 0); gr.addColorStop(0, dark(k.skin, 0.42)); gr.addColorStop(0.7, k.skin); gr.addColorStop(1, lite(k.skin, 0.12)); g.fillStyle = gr; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke();
  g.strokeStyle = '#1a1412'; g.lineWidth = 0.55; g.beginPath(); g.moveTo(1, -0.7); g.lineTo(2.6, -0.5); g.stroke();
  if (!female && o.helm !== 'closed') { g.fillStyle = k.hair; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(-1, 2); g.quadraticCurveTo(1.4, 1.7, 2.7, 1.9); g.quadraticCurveTo(2, 4.8, -0.4, 3.7); g.closePath(); g.fill(); g.globalAlpha = 1; }
  const metal = () => { const m = g.createLinearGradient(-3.4, 0, 3.4, 0); m.addColorStop(0, k.ironD); m.addColorStop(0.62, k.iron); m.addColorStop(1, k.ironL); return m; };
  const shell = () => { g.beginPath(); g.moveTo(-3.5, -0.4); g.quadraticCurveTo(-3.6, -5.2, 0.2, -5.8); g.quadraticCurveTo(3.7, -5, 3.3, -1.2); g.closePath(); g.fillStyle = metal(); g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke(); };
  const flap = () => poly(g, [[-3.5, -0.8], [-0.4, -0.8], [-0.7, 4], [-3.9, 3.8]], mix(k.iron, k.leather, 0.5), 0.5);
  const plume = (h: number, c: string) => { g.beginPath(); g.moveTo(0, -5.6); g.quadraticCurveTo(-1.4, -6 - h, -5.6, -4.6 - h * 0.4); g.quadraticCurveTo(-3, -6, -0.8, -5); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 0.4; g.strokeStyle = OL; g.stroke(); };
  switch (o.helm) {
    case 'cone': flap(); shell(); poly(g, [[-0.6, -5.6], [0.9, -5.6], [0.2, -8]], k.ironD, 0.4); plume(2.4, k.accent); break;
    case 'closed': flap(); shell(); poly(g, [[-0.4, -1.4], [3.4, -1.2], [3.2, 3.2], [0.6, 4]], k.ironD, 0.5); g.strokeStyle = '#0a0908'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(1, -0.4); g.lineTo(3.2, -0.2); g.stroke(); plume(4, k.accent); break;
    case 'cap': g.beginPath(); g.moveTo(-3.3, -1); g.quadraticCurveTo(-3.2, -5, 0.2, -5.2); g.quadraticCurveTo(3.2, -4.6, 3, -1.6); g.closePath(); g.fillStyle = k.leather; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke(); seg(g, [[-3.2, -1.4], [3, -1.7]], 0.9, k.accent); break;
    case 'cloth': g.beginPath(); g.moveTo(-3.2, -0.8); g.quadraticCurveTo(-3.2, -4.6, 0.2, -4.8); g.quadraticCurveTo(3, -4.2, 2.9, -2); g.closePath(); g.fillStyle = k.accent; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke(); seg(g, [[-3, -1.6], [-6, 0.6]], 0.9, k.accent); break;
    case 'hood': g.beginPath(); g.moveTo(1.8, -4.6); g.quadraticCurveTo(-3.6, -7, -4.4, -0.4); g.quadraticCurveTo(-4.8, 4, -1.6, 5); g.quadraticCurveTo(-1.6, 1, -0.6, -1.8); g.quadraticCurveTo(0.4, -3, 2.6, -2.8); g.closePath(); g.fillStyle = k.cloth; g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke(); break;
    case 'crest': flap(); shell(); seg(g, [[-3.4, -1.2], [3.6, -1.6]], 1, '#a58b4c'); poly(g, [[-0.8, -5.4], [1.4, -5.6], [0.6, -10]], '#a58b4c', 0.5); plume(7 * s, k.accent); break;
    case 'wing': flap(); shell(); seg(g, [[-3.4, -1.2], [3.6, -1.6]], 1, '#8d9098'); poly(g, [[-2.6, -3], [-1, -4], [-4.6, -10.4], [-5.2, -7]], '#a9a18a', 0.5); plume(4, k.accent); break;
    case 'crown': g.beginPath(); g.moveTo(-3.2, 0); g.quadraticCurveTo(-3.6, -4.8, 0.2, -5); g.quadraticCurveTo(3, -4.4, 2.8, -2.2); g.closePath(); g.fillStyle = k.hair; g.fill(); poly(g, [[-2.4, -4.4], [1.6, -5], [0.8, -8.8], [-1.8, -8.4]], '#3c3428', 0.5); seg(g, [[-3.6, -6.4], [2.8, -7]], 0.7, '#a58b4c'); break;
    case 'bun': g.beginPath(); g.moveTo(-3.2, 0.6); g.quadraticCurveTo(-3.8, -5, 0.2, -5.2); g.quadraticCurveTo(3, -4.6, 2.7, -2.2); g.closePath(); g.fillStyle = k.hair; g.fill(); g.beginPath(); g.ellipse(-1.6, -6.2, 2.2, 1.9, 0, 0, 7); g.fill(); seg(g, [[-4.8, -6.8], [1.4, -5.6]], 0.6, '#b89a55'); break;
  }
  g.restore();
}
function pauldron(g: G, k: Kit, sh: P, big: boolean): void {
  const w = big ? 4.4 : 3.2; const c = big ? k.iron : mix(k.iron, k.leather, 0.35);
  g.beginPath(); g.ellipse(sh[0] + 0.3, sh[1] + 1.4, w, w * 0.92, 0.2, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 0.7; g.strokeStyle = OL; g.stroke();
  g.strokeStyle = dark(c, 0.5); g.lineWidth = 0.4; g.beginPath(); g.moveTo(sh[0] - w * 0.8, sh[1] + 1.6); g.lineTo(sh[0] + w, sh[1] + 1.4); g.moveTo(sh[0] - w * 0.6, sh[1] + 3.2); g.lineTo(sh[0] + w * 0.8, sh[1] + 3); g.stroke();
  g.strokeStyle = k.ironL; g.beginPath(); g.arc(sh[0] + 0.4, sh[1] + 1.2, w * 0.72, -2.2, -0.7); g.stroke();
}
function capeOf(g: G, col: string, r: Rig, p: Pose, seated: boolean): void {
  const t = p.kind === 'walk' || p.kind === 'flee' ? 1 : p.kind === 'attack' ? 0.8 : 0.25; const w = Math.sin((p.frame / FRAMES[p.kind]) * Math.PI * 2) * 2;
  const a = r.shL; const L = seated ? 23 : 31;
  g.beginPath(); g.moveTo(a[0] - 1.5, a[1] - 1.5); g.quadraticCurveTo(a[0] - 7 - t * 6, a[1] + L * 0.4, a[0] - 8 - t * 13, a[1] + L * (0.96 - t * 0.2) + w);
  g.quadraticCurveTo(a[0] - 3 - t * 8, a[1] + L * (1.03 - t * 0.12) - w, a[0] + 0.5 - t * 3, a[1] + L * 0.9); g.quadraticCurveTo(a[0] + 2, a[1] + L * 0.4, a[0] + 2.6, a[1]); g.closePath();
  const c = mix(col, '#5a5048', 0.25); const gr = g.createLinearGradient(a[0] - 16, 0, a[0] + 2, 0); gr.addColorStop(0, dark(c, 0.1)); gr.addColorStop(0.5, dark(c, 0.42)); gr.addColorStop(1, dark(c, 0.25)); g.fillStyle = gr; g.fill(); g.lineWidth = 0.8; g.strokeStyle = OL; g.stroke();
  g.strokeStyle = dark(c, 0.6); g.lineWidth = 0.6; for (const f of [0.35, 0.65]) { g.beginPath(); g.moveTo(a[0] + 1 - f * 3, a[1] + 3); g.quadraticCurveTo(a[0] - 5 * f - t * 5, a[1] + L * 0.5, a[0] - 7 * f - t * 11 * f, a[1] + L * 0.86); g.stroke(); }
}

function figure(g: G, k: Kit, p: Pose, arm: Arm, o: Outfit, x: { hero: HeroLook | null; seated: boolean; s: number }): void {
  const r = rig(p, arm, x.seated); const at = p.kind === 'attack' ? p.frame : -1; const s = x.s;
  if (o.cape) capeOf(g, o.cape, r, p, x.seated);
  if (arm === 'bow') { const q = r.shL; g.save(); g.translate(q[0] - 2.5, q[1] + 5); g.rotate(-0.4); poly(g, [[-1.8, -6], [1.8, -6], [1.6, 7], [-1.6, 7]], k.leather, 0.6); g.strokeStyle = '#cbb98f'; g.lineWidth = 0.6; for (const d of [-1, 0, 1]) { g.beginPath(); g.moveTo(d, -6); g.lineTo(d * 1.2, -9); g.stroke(); } g.restore(); }
  // 远侧手臂与腿
  seg(g, armPts(r.shL, r.handL), 3, dark(o.sleeve, 0.35)); g.fillStyle = dark(k.skin, 0.25); g.beginPath(); g.arc(...r.handL, 1.3, 0, 7); g.fill();
  const boot = dark(k.leather, 0.35);
  const leg = (foot: P, hx: number, far: boolean) => {
    const h: P = [r.hip[0] + hx, r.hip[1] + 0.5]; const kn = joint(h, [foot[0], foot[1] - 1.6], 11, 10.6, -1); const c = far ? dark(o.legs, 0.35) : o.legs;
    seg(g, [h, kn], 4.3, c, far ? undefined : lite(o.legs, 0.2)); seg(g, [kn, [foot[0], foot[1] - 1.8]], 3.3, far ? dark(boot, 0.25) : boot, far ? undefined : lite(boot, 0.2));
    if (!far && (o.armor === 'lamellar' || o.armor === 'heavy')) seg(g, [lerp(kn, foot, 0.15), lerp(kn, foot, 0.72)], 2.2, k.ironD, k.iron);
    seg(g, [[foot[0] - 1, foot[1] - 1.1], [foot[0] + 3.4, foot[1] - 0.8]], 2.2, far ? dark(boot, 0.3) : boot);
  };
  if (!x.seated) { leg(r.footB, -1.6, true); leg(r.footF, 1.6, false); }
  skirt(g, k, r, o, x.seated);
  torso(g, k, r, o);
  head(g, k, r, o, s, !!x.hero?.female);
  if (arm === 'shield' && p.kind !== 'fall') { /* 盾在兵器之后画，见下 */ }
  if (p.kind !== 'flee') weapon(g, k, arm, r, x.hero?.weapon ?? null, x.hero ? 1.22 : 1, at);
  // 近侧手臂
  const pts = armPts(r.shR, r.handR); seg(g, pts, 3.3, o.sleeve, lite(o.sleeve, 0.25)); seg(g, [lerp(pts[1]!, pts[2]!, 0.35), lerp(pts[1]!, pts[2]!, 0.85)], 2.6, o.armor === 'robe' ? k.cloth : k.leather);
  g.fillStyle = k.skin; g.beginPath(); g.arc(...r.handR, 1.5, 0, 7); g.fill(); g.lineWidth = 0.4; g.strokeStyle = OL; g.stroke();
  if (o.armor === 'lamellar' || o.armor === 'heavy') pauldron(g, k, r.shR, o.armor === 'heavy' || !!x.hero);
  if (arm === 'shield' && p.kind !== 'flee' && p.kind !== 'fall') towerShield(g, k, r.handL);
}

// ---------- 马 ----------
function horse(g: G, k: Kit, p: Pose, heavy: boolean, coat: string): void {
  const moving = p.kind === 'walk' || p.kind === 'flee'; const n = FRAMES[p.kind]; const ph = p.frame / n;
  const down = p.kind === 'fall' && p.frame === 2;
  const fast = p.kind === 'flee' ? 1.25 : 1; const bob = moving ? Math.sin(ph * Math.PI * 4) * 1.2 : 0;
  const rear = p.kind === 'attack' ? [0, -0.1, -0.05, 0][p.frame]! : p.kind === 'hit' ? -0.16 : 0;
  g.save(); g.translate(0, down ? 19.5 : bob); g.rotate(down ? 0.1 : rear);
  const dk = dark(coat, 0.4);
  const leg = (hx: number, hy: number, phase: number, front: boolean, far: boolean) => {
    let f: P = [hx + (front ? 1 : -1), -bob];
    if (down) f = [hx + (front ? 19 : 17) - (far ? 5 : 0), hy + 7];
    else if (moving) { const a = (ph + phase) * Math.PI * 2; f = [hx + Math.cos(a) * 12 * fast, -Math.max(0, Math.sin(a)) * 9 - bob]; } else if (p.kind === 'attack' && front && (p.frame === 1 || p.frame === 2)) f = [hx + 8, -8];
    const kn = joint([hx, hy], [f[0], f[1] - 2.6], 12.6, 12.4, front ? -1 : 1); const c = far ? dk : coat;
    seg(g, [[hx, hy], kn], front ? 4.4 : 5.4, c, far ? undefined : lite(coat, 0.16)); seg(g, [kn, [f[0], f[1] - 2.6]], 2.4, far ? dark(dk, 0.2) : dark(coat, 0.18)); seg(g, [[f[0] - 0.6, f[1] - 1.4], [f[0] + 1.4, f[1] - 1.2]], 2.4, '#1c1713');
  };
  leg(-14, -25, 0.55, false, true); leg(13, -24, 0.08, true, true);
  // 尾
  g.beginPath(); g.moveTo(-20, -33); g.quadraticCurveTo(-29 - (moving ? 5 : 0), -32, -29 - (moving ? 8 : 0), -15 - (moving ? 6 : 0)); g.quadraticCurveTo(-25, -22, -19, -27); g.closePath(); g.fillStyle = dark(coat, 0.6); g.fill(); g.lineWidth = 0.6; g.strokeStyle = OL; g.stroke();
  // 躯干与颈首
  const body = () => {
    g.beginPath(); g.moveTo(-20, -33); g.quadraticCurveTo(-12, -38, -3, -34.6); g.quadraticCurveTo(6, -34, 11, -37); g.quadraticCurveTo(16, -46, 22, -52); g.lineTo(23.4, -55); g.lineTo(25, -52.4); g.quadraticCurveTo(29, -49, 33.6, -42); g.quadraticCurveTo(34, -39.6, 31.4, -39.4); g.quadraticCurveTo(27, -41.4, 24.6, -43); g.quadraticCurveTo(22.4, -36, 19.6, -29); g.quadraticCurveTo(17, -21, 9, -20.4); g.quadraticCurveTo(-4, -17.4, -12, -20.6); g.quadraticCurveTo(-22, -23, -20, -33); g.closePath();
  };
  body(); const gr = g.createLinearGradient(0, -52, 0, -18); gr.addColorStop(0, lite(coat, 0.2)); gr.addColorStop(0.45, coat); gr.addColorStop(1, dark(coat, 0.5)); g.fillStyle = gr; g.fill(); g.lineWidth = 0.9; g.strokeStyle = OL; g.stroke();
  g.beginPath(); g.moveTo(11, -37); g.quadraticCurveTo(15, -47, 22.6, -53); g.quadraticCurveTo(17.6, -45, 14.6, -36); g.closePath(); g.fillStyle = dark(coat, 0.62); g.fill();
  g.fillStyle = '#0c0a08'; g.beginPath(); g.arc(27.2, -47, 0.8, 0, 7); g.fill(); g.strokeStyle = k.leather; g.lineWidth = 0.9; g.beginPath(); g.moveTo(30.6, -45); g.lineTo(28.6, -41); g.moveTo(25.4, -50); g.lineTo(26.6, -42.6); g.moveTo(29.8, -42.4); g.quadraticCurveTo(18, -36, 6, -39); g.stroke();
  if (heavy) {
    // 马铠：颈、胸、臀三片
    const plate = (pts: P[]) => { poly(g, pts, mix(k.iron, k.lacquer, 0.4), 0.7); };
    plate([[12, -37.6], [19.6, -47], [24, -44], [20.6, -31], [14, -28]]); plate([[-20.6, -34], [-9, -36.4], [-7, -20], [-20, -19]]); plate([[4, -34], [14, -33], [17.6, -22], [5, -18.4]]);
    g.strokeStyle = dark(k.iron, 0.6); g.lineWidth = 0.45; for (let y = -32; y < -20; y += 2.6) { g.beginPath(); g.moveTo(-20, y); g.lineTo(-7.6, y - 1); g.moveTo(4.4, y); g.lineTo(16, y + 0.4); g.stroke(); }
    poly(g, [[24.6, -51.6], [29.6, -47], [32, -42.4], [29.4, -43.6], [25.8, -47]], k.iron, 0.6);
  }
  poly(g, [[-9, -36.4], [4, -36], [6, -27], [-1, -23.6], [-10, -27]], k.accent, 0.7); g.strokeStyle = dark(k.accent, 0.45); g.lineWidth = 0.6; g.beginPath(); g.moveTo(-9.4, -28.4); g.lineTo(-1, -25.4); g.lineTo(5.4, -28.4); g.stroke();
  poly(g, [[-7, -37.6], [3.4, -37.2], [4.8, -34.6], [-7.6, -34.8]], k.leather, 0.6);
  leg(-13, -26, 0.45, false, false); leg(14, -25, 0, true, false);
  g.restore();
}
function rider(g: G, k: Kit, p: Pose, arm: Arm, o: Outfit, hero: HeroLook | null, coat: string, heavy: boolean): void {
  const seatY = -37; const moving = p.kind === 'walk' || p.kind === 'flee'; const bob = moving ? Math.sin((p.frame / FRAMES[p.kind]) * Math.PI * 4) * 1.8 : 0;
  if (hero && o.cape) { g.save(); g.translate(-2, seatY + bob); capeOf(g, o.cape, rig(p, arm, true), p, true); g.restore(); }
  horse(g, k, p, heavy, coat);
  g.save(); g.translate(-2, seatY + bob);
  figure(g, k, p, arm, { ...o, cape: undefined }, { hero, seated: true, s: hero ? 1.1 : 1 });
  // 近侧腿与镫
  seg(g, [[1.5, 1], [8, 7.6]], 4.6, o.legs, lite(o.legs, 0.2)); seg(g, [[8, 7.6], [4.6, 17]], 3.4, dark(k.leather, 0.35)); seg(g, [[3.4, 18], [8, 18.2]], 2.2, dark(k.leather, 0.45));
  g.restore();
}

// ---------- 攻城器械 ----------
function engine(g: G, k: Kit, p: Pose, v: number): void {
  const at = p.kind === 'attack' ? p.frame : -1; const roll = p.kind === 'walk' ? p.frame : 0; const W = k.wood; const WD = dark(W, 0.45);
  const wheel = (x: number) => { g.beginPath(); g.arc(x, -5.4, 5.4, 0, 7); g.fillStyle = WD; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OL; g.stroke(); g.lineWidth = 0.9; g.strokeStyle = W; for (let i = 0; i < 4; i++) { const a = i * 0.785 + roll * 0.3; g.beginPath(); g.moveTo(x - Math.cos(a) * 4.6, -5.4 - Math.sin(a) * 4.6); g.lineTo(x + Math.cos(a) * 4.6, -5.4 + Math.sin(a) * 4.6); g.stroke(); } g.fillStyle = k.ironD; g.beginPath(); g.arc(x, -5.4, 1.3, 0, 7); g.fill(); };
  const crew = (x: number, f: number) => { g.save(); g.translate(x, 0); g.scale(0.92, 0.92); figure(g, k, { kind: p.kind === 'fall' || p.kind === 'hit' ? 'idle' : p.kind === 'walk' ? 'walk' : 'idle', frame: (p.frame + f) % (p.kind === 'walk' ? 6 : 2) }, 'none', { armor: 'leather', helm: 'cloth', legs: k.clothD, sleeve: k.cloth }, { hero: null, seated: false, s: 1 }); g.restore(); };
  if (p.kind === 'fall' && p.frame > 0) { g.save(); g.rotate(0.16); poly(g, [[-24, -4], [20, -9], [22, -4], [-22, 1]], W); seg(g, [[-16, -3], [4, -22]], 3, WD); seg(g, [[6, -4], [18, -16]], 2.6, W); wheel(-15); g.restore(); return; }
  if (v % 2 === 0) { // 撞车
    crew(-26, 0); wheel(-14); wheel(12);
    const push = at >= 0 ? [-6, 2, 11, 5][at]! : 0;
    seg(g, [[-22 + push, -14], [24 + push, -14]], 4.6, W, lite(W, 0.25)); poly(g, [[23 + push, -17.6], [31 + push, -15.8], [32.6 + push, -13.8], [31 + push, -11.8], [23 + push, -10.4]], k.iron, 0.9);
    poly(g, [[-22, -9], [20, -9], [20, -6], [-22, -6]], W); for (const x of [-18, -2, 15]) seg(g, [[x, -8], [x, -27]], 2.2, WD); g.strokeStyle = '#8d7a58'; g.lineWidth = 0.9; for (const x of [-10, 8]) { g.beginPath(); g.moveTo(x, -27); g.lineTo(x + push * 0.6, -16); g.stroke(); }
    poly(g, [[-25, -26], [-1, -39], [23, -26]], dark(k.leather, 0.12), 1); g.strokeStyle = dark(k.leather, 0.55); g.lineWidth = 0.6; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(-1 - i * 4, -39 + i * 2.2); g.lineTo(-1 - i * 3.6, -26); g.moveTo(-1 + i * 4, -39 + i * 2.2); g.lineTo(-1 + i * 3.6, -26); g.stroke(); }
    crew(28 - 34, 1);
  } else { // 投石机
    wheel(-15); wheel(13); poly(g, [[-22, -9], [20, -9], [20, -6], [-22, -6]], W); seg(g, [[-12, -8], [0, -32], [12, -8]], 2.6, WD, W);
    const a = at >= 0 ? [2.72, 2.2, -1.0, -0.6][at]! : 2.72; const o: P = [0, -31]; const tip = polar(o, a, 29); const back = polar(o, a + Math.PI, 10);
    seg(g, [back, tip], 2.4, W, lite(W, 0.25)); poly(g, [[back[0] - 4, back[1]], [back[0] + 4, back[1]], [back[0] + 3.4, back[1] + 7], [back[0] - 3.4, back[1] + 7]], k.ironD); g.fillStyle = '#77716a'; if (at < 2) { g.beginPath(); g.arc(tip[0], tip[1] - 2, 3.4, 0, 7); g.fill(); g.lineWidth = 0.7; g.strokeStyle = OL; g.stroke(); }
    crew(-27, 0);
  }
}

// ---------- 总装 ----------
const COATS = ['#5b4230', '#3a2d26', '#6e5a44', '#4a4038', '#7a7268'];
const SOLDIER: Array<{ arm: Arm; armor: Outfit['armor']; helm: Outfit['helm'] }> = [
  { arm: 'spear', armor: 'lamellar', helm: 'cone' }, { arm: 'shield', armor: 'heavy', helm: 'closed' }, { arm: 'axe', armor: 'lamellar', helm: 'cloth' },
  { arm: 'bow', armor: 'leather', helm: 'cap' }, { arm: 'xbow', armor: 'lamellar', helm: 'cap' }, { arm: 'spear', armor: 'leather', helm: 'cone' },
  { arm: 'spear', armor: 'heavy', helm: 'closed' }, { arm: 'none', armor: 'leather', helm: 'cloth' }, { arm: 'staff', armor: 'robe', helm: 'hood' },
  { arm: 'axe', armor: 'leather', helm: 'cloth' }, // 9：器械营的役卒
];
const HERO_ARM: Record<WeaponKind, Arm> = { halberd: 'glaive', glaive: 'glaive', spear: 'spear', axe: 'axe', sword: 'sword', bow: 'bow', staff: 'staff' };

function heroBanner(g: G, hero: HeroLook, k: Kit, dir: 1 | -1, p: Pose): void {
  const top = hero.mounted ? -112 : -84; const x = hero.mounted ? -13 : -12; const w = Math.sin((p.frame / FRAMES[p.kind]) * Math.PI * 2) * 1.6;
  seg(g, [[x, hero.mounted ? -36 : -16], [x, top]], 1.4, k.wood, lite(k.wood, 0.3)); poly(g, [[x - 1.6, top], [x + 1.6, top], [x, top - 6]], '#a58b4c', 0.5);
  g.beginPath(); g.moveTo(x, top + 2); g.quadraticCurveTo(x - 9, top + 1 + w, x - 17, top + 3); g.lineTo(x - 16.4, top + 27); g.quadraticCurveTo(x - 8, top + 25 - w, x, top + 27); g.closePath();
  const c = mix(hero.cape, '#4a4038', 0.2); g.fillStyle = c; g.fill(); g.lineWidth = 0.8; g.strokeStyle = OL; g.stroke(); g.strokeStyle = lite(c, 0.35); g.lineWidth = 0.6; g.strokeRect(x - 14.8, top + 5.4, 12.8, 19);
  g.save(); g.translate(x - 8.4, top + 15.2); if (dir < 0) g.scale(-1, 1); g.font = '700 12px "KaiTi","STKaiti","Noto Serif CJK SC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3ead2'; g.fillText(hero.ch, 0, 0.5); g.restore();
}

function draw(g: G, unit: number, color: string, p: Pose, hero: HeroLook | null, dir: 1 | -1, v: number): void {
  const k = kitOf(color, v, !!hero);
  const lying = p.kind === 'fall' && p.frame === 2;
  const cav = hero ? hero.mounted : unit === 5 || unit === 6;
  // 影子
  g.save(); g.fillStyle = 'rgba(14,12,8,0.34)'; g.beginPath(); g.ellipse(lying ? -4 : -1.5, 0.4, cav ? 25 : lying ? 21 : unit === 7 && !hero ? 27 : 9.4, cav ? 4.4 : 2.8, 0, 0, 7); g.fill(); g.restore();
  if (hero) {
    const id = hero.id; const arm = HERO_ARM[hero.weapon]; const cloth = !!hero.scholar;
    const helm: Outfit['helm'] = cloth ? (hero.female ? 'bun' : 'crown') : hero.female ? (id % 2 ? 'bun' : 'wing') : (['crest', 'wing', 'crest', 'closed'] as const)[id % 4]!;
    const o: Outfit = { armor: cloth ? 'robe' : arm === 'bow' ? 'lamellar' : 'heavy', helm, legs: k.clothD, sleeve: k.cloth, cape: hero.cape };
    g.save(); g.scale(1.2, 1.2);
    const body = () => (hero.mounted ? rider(g, k, p, arm, o, hero, COATS[(id * 3 + 1) % COATS.length]!, !cloth && id % 2 === 0) : figure(g, k, p, arm, o, { hero, seated: false, s: 1.1 }));
    if (lying) { if (cav) horse(g, k, p, !cloth && id % 2 === 0, COATS[(id * 3 + 1) % COATS.length]!); g.translate(cav ? 6 : 21, cav ? 4 : -4); g.rotate(-1.52); figure(g, k, p, arm, { ...o, cape: undefined }, { hero, seated: false, s: 1.1 }); }
    else { if (p.kind !== 'fall') heroBanner(g, hero, k, dir, p); if (p.kind === 'fall' && cav) { g.rotate(-0.18 * (p.frame + 1)); g.translate(0, p.frame * 5); } body(); }
    g.restore(); return;
  }
  if (unit === 7) { engine(g, k, p, v); return; }
  const sd = SOLDIER[unit]!;
  const o: Outfit = { armor: sd.armor, helm: v === 2 && sd.helm === 'cone' ? 'cap' : sd.helm, legs: v === 1 ? k.leather : k.clothD, sleeve: unit === 2 ? k.skin : k.cloth };
  const sz = [1, 0.965, 1.03][v % 3]!; g.scale(sz, sz);
  const body = () => (cav ? rider(g, k, p, sd.arm, o, null, COATS[(v + unit) % COATS.length]!, unit === 6) : figure(g, k, p, sd.arm, o, { hero: null, seated: false, s: 1 }));
  if (lying) {
    if (cav) { horse(g, k, p, unit === 6, COATS[(v + unit) % COATS.length]!); g.translate(4, 3); } else g.translate(v % 2 ? -20 : 21, -3.6);
    g.rotate(v % 2 && !cav ? 1.5 : -1.52); figure(g, k, p, sd.arm, o, { hero: null, seated: false, s: 1 }); return;
  }
  if (p.kind === 'fall' && cav) { g.rotate(-0.16 * (p.frame + 1)); g.translate(0, p.frame * 5); }
  body();
}

/** 取一帧。res 为像素密度（屏幕像素 / 逻辑单位），v 为 0~2 的个体差异 */
export function sprite(unit: number, color: string, pose: Pose, dir: 1 | -1, hero: HeroLook | null, v = 0, res = 2, tint = ''): Frame {
  const key = `${hero ? 'h' + hero.id + hero.ch + hero.weapon + hero.mounted : unit}|${color}|${pose.kind}${pose.frame}|${dir}|${v}|${res}|${tint}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const D = hero ? HERO_DIMS : SOLDIER_DIMS;
  const c = plat.createCanvas(Math.ceil(D.W * res), Math.ceil(D.H * res));
  const g = c.getContext('2d', { willReadFrequently: true })!; g.scale(res, res); g.translate(D.W / 2, D.FOOT); if (dir < 0) g.scale(-1, 1);
  draw(g, unit, color, pose, hero, dir, v);
  // 整身罩一层阵营色（手机小屏上一眼分清敌我）：只染已有像素
  if (tint) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.42; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); g.restore(); }
  // 裁边：贴图面积约为原先的六分之一
  const W = c.width; const H = c.height; const d = g.getImageData(0, 0, W, H).data; let x0 = W; let y0 = H; let x1 = 0; let y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]! > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const o = plat.createCanvas(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1)); o.getContext('2d')!.drawImage(c, -x0, -y0);
  const f = { c: o, x: x0 - (D.W / 2) * res, y: y0 - D.FOOT * res };
  cache.set(key, f);
  return f;
}

export function weaponForHero(arch: string, id: number): WeaponKind {
  const h = (id * 2654435761) >>> 0;
  const pick = <T,>(a: T[]) => a[h % a.length]!;
  switch (arch) {
    case 'W': return pick<WeaponKind>(['axe', 'halberd', 'glaive']);
    case 'C': return pick<WeaponKind>(['spear', 'halberd']);
    case 'L': return pick<WeaponKind>(['glaive', 'sword', 'halberd']);
    case 'A': return 'bow';
    case 'Z': case 'M': return pick<WeaponKind>(['staff', 'sword']);
    default: return pick<WeaponKind>(['spear', 'sword', 'halberd']);
  }
}
