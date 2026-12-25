/**
 * 战场精灵：士兵与武将都用 Canvas 代码绘制，帧动画预渲染并缓存。
 * 士兵按兵种有不同轮廓与兵器；武将体型更大、披风、将旗，并骑马或持专属兵器。
 * 动作：行走 4 帧、攻击 3 帧、静立、受击（整体泛白）、倒下（由视图做倾倒+淡出）。
 */
export interface SpriteDims { W: number; H: number; FOOT: number }
export const SOLDIER_DIMS: SpriteDims = { W: 88, H: 72, FOOT: 62 };
export const HERO_DIMS: SpriteDims = { W: 136, H: 124, FOOT: 104 };
const RES = 2;

export type WeaponKind = 'halberd' | 'glaive' | 'spear' | 'axe' | 'sword' | 'bow' | 'staff';
export interface HeroLook { id: number; ch: string; weapon: WeaponKind; mounted: boolean; cape: string; }

const cache = new Map<string, HTMLCanvasElement>();
const hitCache = new Map<string, HTMLCanvasElement>();

type Pose = { kind: 'walk' | 'attack' | 'idle'; frame: number };

function shade(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v));
  return `rgb(${c((n >> 16) + a)},${c(((n >> 8) & 255) + a)},${c((n & 255) + a)})`;
}
const OL = '#0e0d10';
const SKIN = '#d6ae8a';
const METAL = '#a9afba';
const METAL_D = '#5d6370';
const WOOD = '#7a5634';
const LEATHER = '#5a4128';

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

export function sprite(unit: number, color: string, pose: Pose, dir: 1 | -1, hit: boolean, hero: HeroLook | null): HTMLCanvasElement {
  const key = `${unit}|${color}|${pose.kind}${pose.frame}|${dir}|${hero ? hero.id + hero.ch + hero.weapon + hero.mounted : ''}`;
  let base = cache.get(key);
  if (!base) {
    const c = document.createElement('canvas');
    const D = hero ? HERO_DIMS : SOLDIER_DIMS;
    c.width = D.W * RES; c.height = D.H * RES;
    const g = c.getContext('2d')!;
    g.scale(RES, RES);
    g.translate(D.W / 2, D.FOOT);
    if (dir < 0) g.scale(-1, 1);
    g.lineJoin = 'round'; g.lineCap = 'round';
    draw(g, unit, color, pose, hero, dir);
    cache.set(key, c);
    base = c;
  }
  if (!hit) return base;
  let h = hitCache.get(key);
  if (!h) {
    h = document.createElement('canvas'); h.width = base.width; h.height = base.height;
    const g = h.getContext('2d')!;
    g.drawImage(base, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,255,255,0.78)'; g.fillRect(0, 0, h.width, h.height);
    hitCache.set(key, h);
  }
  return h;
}

function ph(p: Pose): number { return p.kind === 'walk' ? p.frame / 4 : 0; }

function draw(g: CanvasRenderingContext2D, unit: number, color: string, p: Pose, hero: HeroLook | null, dir: 1 | -1): void {
  const k = hero ? 1.32 : 1;
  // 地面阴影
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.beginPath(); g.ellipse(0, 2, (unit === 5 || unit === 6 || hero?.mounted) ? 18 * k : 11 * k, 4, 0, 0, 7); g.fill();
  const mounted = unit === 5 || unit === 6 || !!hero?.mounted;
  if (unit === 7 && !hero) { ram(g, color, p); return; }
  g.save();
  g.scale(k, k);
  if (hero) {
    // 披风（在身后）
    cape(g, hero.cape, p, mounted);
  }
  if (mounted) {
    horse(g, unit === 6 || (!!hero && unit !== 5), color, p, !!hero);
    g.translate(2, -17);
    humanoid(g, unit, color, p, hero, true);
  } else {
    humanoid(g, unit, color, p, hero, false);
  }
  g.restore();
  if (hero) banner(g, hero, color, mounted, dir);
}

// ---------------- 披风与将旗 ----------------
function cape(g: CanvasRenderingContext2D, col: string, p: Pose, mounted: boolean): void {
  const w = Math.sin(ph(p) * Math.PI * 2) * 3;
  g.fillStyle = shade(col, -20); g.strokeStyle = OL; g.lineWidth = 1;
  const y0 = mounted ? -42 : -34;
  g.beginPath(); g.moveTo(-3, y0); g.quadraticCurveTo(-16 + w, y0 + 14, -22 + w * 1.4, y0 + 34); g.lineTo(-12 + w, y0 + 36); g.quadraticCurveTo(-8, y0 + 18, 0, y0 + 6); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.moveTo(-4, y0 + 2); g.quadraticCurveTo(-12 + w, y0 + 14, -16 + w, y0 + 28); g.lineTo(-14 + w, y0 + 28); g.quadraticCurveTo(-9, y0 + 14, -2, y0 + 4); g.fill();
}

function banner(g: CanvasRenderingContext2D, hero: HeroLook, color: string, mounted: boolean, dir: 1 | -1): void {
  const px = mounted ? -20 : -14;
  g.strokeStyle = OL; g.lineWidth = 2.6; g.beginPath(); g.moveTo(px, -4); g.lineTo(px, -74); g.stroke();
  g.strokeStyle = '#d9b45b'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, -4); g.lineTo(px, -74); g.stroke();
  // 旗面
  g.fillStyle = color; g.strokeStyle = OL; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(px, -73); g.lineTo(px - 24, -70); g.lineTo(px - 22, -52); g.lineTo(px - 26, -48); g.lineTo(px, -50); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#d9b45b'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px - 2, -71); g.lineTo(px - 21, -68.5); g.lineTo(px - 20, -53.5); g.lineTo(px - 2, -52); g.stroke();
  g.save(); g.translate(px - 12, -60); g.scale(dir, 1);
  g.fillStyle = '#f4e6b0'; g.font = 'bold 13px "KaiTi","STKaiti","Noto Serif CJK SC","Microsoft YaHei",serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 2.4; g.strokeStyle = shade(color, -70); g.strokeText(hero.ch, 0, 0); g.fillText(hero.ch, 0, 0);
  g.restore();
  g.fillStyle = '#d9b45b'; g.beginPath(); g.moveTo(px - 1, -78); g.lineTo(px + 2.5, -73); g.lineTo(px - 4.5, -73); g.closePath(); g.fill();
}

// ---------------- 马 ----------------
function horse(g: CanvasRenderingContext2D, heavy: boolean, color: string, p: Pose, hero: boolean): void {
  const t = ph(p) * Math.PI * 2;
  const coat = hero ? '#3e3a40' : heavy ? '#4a424a' : '#8a6444';
  const coatL = shade(coat, 28);
  const sw = p.kind === 'walk' ? Math.sin(t) * 6 : p.kind === 'attack' ? 2 : 0;
  g.strokeStyle = OL; g.lineWidth = 3.4; g.lineCap = 'round';
  // 四条腿（前后交错）
  const legs: Array<[number, number]> = [[-12, 1], [-7, -1], [9, 1], [13, -1]];
  for (const [x, s] of legs) {
    const o = sw * s;
    g.strokeStyle = OL; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, -16); g.lineTo(x + o * 0.5, -8); g.lineTo(x + o, 0); g.stroke();
    g.strokeStyle = coat; g.lineWidth = 2.4; g.stroke();
  }
  // 身躯
  const body = g.createLinearGradient(0, -34, 0, -12);
  body.addColorStop(0, coatL); body.addColorStop(1, shade(coat, -20));
  g.fillStyle = body; g.strokeStyle = OL; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(-17, -22); g.quadraticCurveTo(-18, -34, -6, -34); g.lineTo(10, -33); g.quadraticCurveTo(18, -30, 17, -22); g.quadraticCurveTo(14, -12, 4, -13); g.lineTo(-8, -13); g.quadraticCurveTo(-17, -14, -17, -22); g.closePath(); g.fill(); g.stroke();
  // 颈与头
  g.beginPath(); g.moveTo(11, -32); g.quadraticCurveTo(20, -42, 25, -44); g.lineTo(31, -39); g.quadraticCurveTo(29, -33, 22, -29); g.quadraticCurveTo(18, -24, 14, -22); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = coat; g.beginPath(); g.moveTo(11, -33); g.quadraticCurveTo(14, -44, 22, -46); g.lineTo(23, -43); g.quadraticCurveTo(17, -41, 14, -32); g.closePath(); g.fill(); // 鬃
  g.fillStyle = '#111'; g.beginPath(); g.arc(27.5, -41, 1, 0, 7); g.fill();
  // 尾
  g.strokeStyle = shade(coat, -30); g.lineWidth = 3.2; g.beginPath(); g.moveTo(-17, -28); g.quadraticCurveTo(-26 - sw, -24, -24 - sw * 1.5, -8); g.stroke();
  // 马衣（用军色）与鞍
  g.fillStyle = color; g.strokeStyle = OL; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-9, -34); g.lineTo(8, -33); g.lineTo(11, -18); g.lineTo(-11, -17); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#d9b45b'; g.fillRect(-10, -20, 21, 2);
  if (heavy) { g.fillStyle = METAL; g.beginPath(); g.moveTo(22, -45); g.lineTo(30, -39); g.lineTo(26, -33); g.lineTo(20, -38); g.closePath(); g.fill(); g.stroke(); }
}

// ---------------- 人形 ----------------
function humanoid(g: CanvasRenderingContext2D, unit: number, color: string, p: Pose, hero: HeroLook | null, onHorse: boolean): void {
  const t = ph(p) * Math.PI * 2;
  const bob = onHorse ? 0 : p.kind === 'walk' ? -Math.abs(Math.sin(t)) * 1.4 : 0;
  const atk = p.kind === 'attack' ? [0.1, 0.55, 1][p.frame] ?? 0 : 0; // 攻击进度
  g.save();
  g.translate(0, bob);
  const body = hero ? shade(color, 6) : color;
  // 腿
  if (!onHorse) {
    const sw = p.kind === 'walk' ? Math.sin(t) * 5.5 : p.kind === 'attack' ? 2.5 : 0;
    for (const s of [-1, 1]) {
      const o = sw * s;
      g.strokeStyle = OL; g.lineWidth = 4.6; g.beginPath(); g.moveTo(1 + s * 0.5, -17); g.lineTo(2 + o * 0.7, -9); g.lineTo(2 + o + (s > 0 ? 1.5 : 0), -1); g.stroke();
      g.strokeStyle = s > 0 ? shade(color, -35) : shade(color, -15); g.lineWidth = 3; g.stroke();
      g.fillStyle = '#2a2018'; g.beginPath(); g.ellipse(4 + o, -0.5, 4, 2.2, 0, 0, 7); g.fill();
    }
  } else {
    g.strokeStyle = OL; g.lineWidth = 4.6; g.beginPath(); g.moveTo(0, -16); g.lineTo(5, -9); g.stroke();
    g.strokeStyle = shade(color, -20); g.lineWidth = 3; g.stroke();
  }
  const ty = onHorse ? 0 : -17;
  // 躯干
  const heavy = unit === 1 || unit === 6 || unit === 2 || !!hero;
  const tg = g.createLinearGradient(-6, ty - 16, 6, ty);
  tg.addColorStop(0, shade(body, 24)); tg.addColorStop(1, shade(body, -35));
  g.fillStyle = tg; g.strokeStyle = OL; g.lineWidth = 1.4;
  if (unit === 8) { g.beginPath(); g.moveTo(-6, ty + 14); g.lineTo(-5, ty - 15); g.lineTo(5, ty - 15); g.lineTo(7, ty + 14); g.closePath(); g.fill(); g.stroke(); }
  else { g.beginPath(); g.roundRect(-6, ty - 16, 12, 17, 2.5); g.fill(); g.stroke(); }
  // 甲片/腰带
  if (heavy) { g.fillStyle = METAL; g.globalAlpha = 0.85; g.beginPath(); g.roundRect(-5.5, ty - 15, 11, 9, 2); g.fill(); g.globalAlpha = 1; g.strokeStyle = METAL_D; g.lineWidth = 0.8; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-5, ty - 13 + i * 3); g.lineTo(5, ty - 13 + i * 3); g.stroke(); } }
  g.fillStyle = LEATHER; g.fillRect(-6, ty - 3, 12, 2.4);
  if (hero) { g.fillStyle = '#d9b45b'; g.fillRect(-1.5, ty - 3.4, 3, 3.2); }
  // 肩甲（英雄更大）
  if (hero || unit === 6 || unit === 2) { g.fillStyle = hero ? '#c9a24a' : METAL; g.strokeStyle = OL; g.lineWidth = 1; g.beginPath(); g.ellipse(-1, ty - 15, hero ? 6.4 : 5, hero ? 3.4 : 2.8, 0, 0, 7); g.fill(); g.stroke(); }
  // 头
  const hy = ty - 22;
  g.fillStyle = SKIN; g.strokeStyle = OL; g.lineWidth = 1.2;
  g.beginPath(); g.ellipse(1, hy, 4.6, 5.2, 0, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#2a1a10'; g.beginPath(); g.arc(3.4, hy - 0.4, 0.8, 0, 7); g.fill();
  helmet(g, unit, color, hy, hero);
  // 手臂与武器
  arms(g, unit, color, ty, p, atk, hero, t);
  g.restore();
}

function helmet(g: CanvasRenderingContext2D, unit: number, color: string, hy: number, hero: HeroLook | null): void {
  g.strokeStyle = OL; g.lineWidth = 1.2;
  const steel = (a: number) => { const m = g.createLinearGradient(-5, hy - 8, 5, hy); m.addColorStop(0, shade('#aab0bb', a + 25)); m.addColorStop(1, shade('#5d6370', a)); return m; };
  if (hero) {
    g.fillStyle = steel(0); g.beginPath(); g.moveTo(-5.4, hy + 1); g.quadraticCurveTo(-5.6, hy - 8.6, 1, hy - 8.8); g.quadraticCurveTo(7, hy - 8.4, 6, hy + 1); g.lineTo(6, hy - 2); g.lineTo(-5, hy - 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c9a24a'; g.fillRect(-5.5, hy - 3.6, 11.5, 1.6);
    g.fillStyle = color; g.beginPath(); g.moveTo(1, hy - 8.6); g.quadraticCurveTo(-3, hy - 17, 6, hy - 15); g.quadraticCurveTo(2, hy - 13, 2.5, hy - 8.4); g.closePath(); g.fill(); g.stroke();
    return;
  }
  switch (unit) {
    case 0: g.fillStyle = steel(0); g.beginPath(); g.moveTo(-4.8, hy - 1); g.lineTo(1, hy - 9.5); g.lineTo(6.2, hy - 1); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#b8342a'; g.beginPath(); g.arc(1, hy - 9.5, 1.5, 0, 7); g.fill(); break;
    case 1: g.fillStyle = steel(-10); g.beginPath(); g.moveTo(-5.4, hy + 2); g.quadraticCurveTo(-5.6, hy - 7.6, 1, hy - 8); g.quadraticCurveTo(7, hy - 7.6, 6.4, hy + 2); g.lineTo(5, hy - 1); g.lineTo(-4.6, hy - 1); g.closePath(); g.fill(); g.stroke(); break;
    case 2: g.fillStyle = '#5a4a38'; g.beginPath(); g.moveTo(-4.8, hy); g.quadraticCurveTo(-5, hy - 8, 1.4, hy - 8); g.quadraticCurveTo(6.4, hy - 7, 5.8, hy); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = '#e8e0c8'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-3, hy - 6); g.quadraticCurveTo(-8, hy - 10, -5.6, hy - 13); g.moveTo(5, hy - 6); g.quadraticCurveTo(10, hy - 10, 7.6, hy - 13); g.stroke(); break;
    case 3: g.fillStyle = shade(color, -30); g.beginPath(); g.moveTo(-5, hy + 2); g.quadraticCurveTo(-5.6, hy - 8, 1, hy - 8); g.quadraticCurveTo(6.6, hy - 7, 6, hy + 1); g.lineTo(2, hy - 2); g.closePath(); g.fill(); g.stroke(); break;
    case 4: g.fillStyle = steel(-15); g.beginPath(); g.ellipse(1, hy - 3.4, 8, 2.2, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(1, hy - 5, 4.4, 3.8, 0, Math.PI, 0); g.fill(); g.stroke(); break;
    case 5: g.fillStyle = color; g.fillRect(-5, hy - 3.8, 11, 2.6); g.beginPath(); g.moveTo(-5, hy - 2.6); g.quadraticCurveTo(-11, hy - 2, -10, hy + 5); g.lineTo(-7, hy + 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1b1714'; g.beginPath(); g.ellipse(0.6, hy - 5.2, 5, 3, 0, Math.PI, 0); g.fill(); break;
    case 6: g.fillStyle = steel(-10); g.beginPath(); g.moveTo(-5.4, hy + 2); g.quadraticCurveTo(-5.6, hy - 8.4, 1, hy - 8.8); g.quadraticCurveTo(7, hy - 8, 6.4, hy + 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#a02a24'; g.beginPath(); g.moveTo(0, hy - 8.6); g.quadraticCurveTo(-6, hy - 16, 3, hy - 15); g.quadraticCurveTo(0, hy - 12, 2, hy - 8.4); g.closePath(); g.fill(); g.stroke(); break;
    case 8: g.fillStyle = shade(color, -50); g.beginPath(); g.moveTo(-5, hy - 1); g.lineTo(0, hy - 14); g.lineTo(6.4, hy - 1); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#d9b45b'; g.fillRect(-4.6, hy - 2.4, 11, 1.2); break;
    default: g.fillStyle = steel(0); g.beginPath(); g.ellipse(1, hy - 3, 5.6, 4.6, 0, Math.PI, 0); g.fill(); g.stroke();
  }
}

function arms(g: CanvasRenderingContext2D, unit: number, color: string, ty: number, p: Pose, atk: number, hero: HeroLook | null, t: number): void {
  const sx = 2; const sy = ty - 13; // 肩
  const swing = p.kind === 'walk' ? Math.sin(t + Math.PI) * 0.25 : 0;
  const limb = (x0: number, y0: number, x1: number, y1: number, w = 3.4) => {
    g.strokeStyle = OL; g.lineWidth = w + 1.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = shade(color, -12); g.lineWidth = w; g.stroke();
    g.fillStyle = SKIN; g.beginPath(); g.arc(x1, y1, 1.9, 0, 7); g.fill();
  };
  const weapon = hero ? hero.weapon : (['spear', 'sword', 'axe', 'bow', 'crossbow', 'lance', 'lance', 'none', 'staff'][unit] as string);
  const thrust = atk * 9;
  switch (weapon) {
    case 'spear': case 'lance': {
      const hx = 8 + thrust; const hy = sy + 7 - atk * 2;
      limb(sx, sy, hx, hy); limb(sx - 1, sy + 1, hx - 7, hy + 1.5);
      g.strokeStyle = OL; g.lineWidth = 3.2; g.beginPath(); g.moveTo(hx - 17, hy + 4 + swing * 4); g.lineTo(hx + 22 + thrust * 0.4, hy - 6 - atk * 2); g.stroke();
      g.strokeStyle = WOOD; g.lineWidth = 1.8; g.stroke();
      g.fillStyle = METAL; g.strokeStyle = OL; g.lineWidth = 1; const tx = hx + 22 + thrust * 0.4; const ty2 = hy - 6 - atk * 2;
      g.beginPath(); g.moveTo(tx, ty2 - 2.6); g.lineTo(tx + 9, ty2 - 0.2); g.lineTo(tx, ty2 + 2.6); g.closePath(); g.fill(); g.stroke();
      if (unit === 0 || weapon === 'spear') { g.fillStyle = '#b8342a'; g.beginPath(); g.moveTo(tx - 1, ty2 - 1); g.lineTo(tx - 6, ty2 + 4); g.lineTo(tx - 1, ty2 + 2); g.fill(); }
      break;
    }
    case 'sword': case 'shieldsword': {
      const a = -1.1 + atk * 2.2; const hx = sx + 6; const hy = sy + 6;
      limb(sx, sy, hx, hy);
      const ex = hx + Math.cos(a) * 17; const ey = hy + Math.sin(a) * 17;
      g.strokeStyle = OL; g.lineWidth = 3.4; g.beginPath(); g.moveTo(hx, hy); g.lineTo(ex, ey); g.stroke(); g.strokeStyle = '#dfe3ea'; g.lineWidth = 1.7; g.stroke();
      if (unit === 1 && !hero) shield(g, color, 6 + atk * 4, sy + 6);
      break;
    }
    case 'axe': case 'glaive': case 'halberd': {
      const a = -1.35 + atk * 2.5; const hx = sx + 5; const hy = sy + 6;
      limb(sx, sy, hx, hy); limb(sx - 1, sy + 1, hx - 5, hy + 2);
      const len = weapon === 'axe' ? 22 : 30;
      const ex = hx + Math.cos(a) * len; const ey = hy + Math.sin(a) * len;
      const bx = hx - Math.cos(a) * 8; const by = hy - Math.sin(a) * 8;
      g.strokeStyle = OL; g.lineWidth = 3.6; g.beginPath(); g.moveTo(bx, by); g.lineTo(ex, ey); g.stroke(); g.strokeStyle = WOOD; g.lineWidth = 2; g.stroke();
      g.save(); g.translate(ex, ey); g.rotate(a);
      g.fillStyle = METAL; g.strokeStyle = OL; g.lineWidth = 1.1;
      if (weapon === 'axe') { g.beginPath(); g.moveTo(-2, -2); g.quadraticCurveTo(2, -13, 8, -8); g.quadraticCurveTo(5, -2, 8, 4); g.quadraticCurveTo(2, 8, -2, 2); g.closePath(); g.fill(); g.stroke(); }
      else if (weapon === 'glaive') { g.beginPath(); g.moveTo(-3, -1.5); g.quadraticCurveTo(4, -9, 15, -6); g.quadraticCurveTo(8, -1, 15, 3); g.lineTo(-3, 2); g.closePath(); g.fill(); g.stroke(); }
      else { g.beginPath(); g.moveTo(-2, -1.2); g.lineTo(12, -0.2); g.lineTo(-2, 1.2); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(1, -1); g.lineTo(5, -7); g.lineTo(6, -1); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(1, 1); g.lineTo(5, 7); g.lineTo(6, 1); g.closePath(); g.fill(); g.stroke(); }
      g.restore();
      break;
    }
    case 'bow': {
      const hx = 9; const hy = sy + 5;
      limb(sx, sy, hx, hy); limb(sx - 1, sy + 1, hx - 7 + atk * 4, hy + 0.5);
      g.strokeStyle = OL; g.lineWidth = 3.6; g.beginPath(); g.arc(hx - 4, hy, 14, -1.15, 1.15); g.stroke(); g.strokeStyle = '#8a6036'; g.lineWidth = 2; g.stroke();
      const tx = hx - 4 + Math.cos(-1.15) * 14; const ty2 = hy + Math.sin(-1.15) * 14; const bx = hx - 4 + Math.cos(1.15) * 14; const by = hy + Math.sin(1.15) * 14;
      g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(tx, ty2); g.lineTo(hx - 8 + atk * 4, hy); g.lineTo(bx, by); g.stroke();
      if (atk < 0.9) { g.strokeStyle = '#d8d0b0'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(hx - 8 + atk * 4, hy); g.lineTo(hx + 12, hy); g.stroke(); g.fillStyle = METAL; g.beginPath(); g.moveTo(hx + 12, hy - 1.6); g.lineTo(hx + 16, hy); g.lineTo(hx + 12, hy + 1.6); g.fill(); }
      break;
    }
    case 'crossbow': {
      const hx = 8; const hy = sy + 7;
      limb(sx, sy, hx, hy); limb(sx - 1, sy + 1, hx - 6, hy + 1);
      g.strokeStyle = OL; g.lineWidth = 4; g.beginPath(); g.moveTo(hx - 8, hy + 1); g.lineTo(hx + 12, hy - 1); g.stroke(); g.strokeStyle = WOOD; g.lineWidth = 2.4; g.stroke();
      g.strokeStyle = OL; g.lineWidth = 3.4; g.beginPath(); g.moveTo(hx + 8, hy - 8); g.quadraticCurveTo(hx + 12, hy - 1, hx + 8, hy + 6); g.stroke(); g.strokeStyle = METAL; g.lineWidth = 1.8; g.stroke();
      g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(hx + 8, hy - 8); g.lineTo(hx + (atk > 0.4 ? 8 : 3), hy - 1); g.lineTo(hx + 8, hy + 6); g.stroke();
      break;
    }
    case 'staff': {
      const hx = 7; const hy = sy + 6 - atk * 4;
      limb(sx, sy, hx, hy); limb(sx - 1, sy + 1, hx - 3, hy + 3 + atk * 3);
      g.strokeStyle = OL; g.lineWidth = 3.2; g.beginPath(); g.moveTo(hx + 1, hy + 24); g.lineTo(hx + 1 + atk * 3, hy - 22); g.stroke(); g.strokeStyle = WOOD; g.lineWidth = 1.8; g.stroke();
      const ox = hx + 1 + atk * 3; const oy = hy - 25;
      const og = g.createRadialGradient(ox, oy, 0, ox, oy, 5.4 + atk * 3);
      og.addColorStop(0, '#fff4c0'); og.addColorStop(0.5, '#ff9a3a'); og.addColorStop(1, 'rgba(255,100,30,0)');
      g.fillStyle = og; g.beginPath(); g.arc(ox, oy, 6 + atk * 4, 0, 7); g.fill();
      break;
    }
    case 'none': {
      // 器械：不画手臂
      break;
    }
    default: break;
  }
  if (unit === 1 && !hero && weapon !== 'sword') shield(g, color, 7, sy + 6);
  void swing;
}

function shield(g: CanvasRenderingContext2D, color: string, x: number, y: number): void {
  const sg = g.createLinearGradient(x - 6, y - 10, x + 6, y + 10);
  sg.addColorStop(0, shade(color, 40)); sg.addColorStop(1, shade(color, -60));
  g.fillStyle = sg; g.strokeStyle = OL; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(x + 3, y, 7, 11, 0, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = '#d9b45b'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x + 3, y, 5.2, 9.2, 0, 0, 7); g.stroke();
  g.fillStyle = METAL; g.beginPath(); g.arc(x + 3, y, 2.4, 0, 7); g.fill(); g.stroke();
}

// ---------------- 器械（撞车） ----------------
function ram(g: CanvasRenderingContext2D, color: string, p: Pose): void {
  const t = ph(p) * Math.PI * 2;
  const atk = p.kind === 'attack' ? [0.1, 0.6, 1][p.frame] ?? 0 : 0;
  const roll = p.kind === 'walk' ? Math.sin(t) * 0.6 : 0;
  g.save(); g.scale(1.15, 1.15);
  // 车轮
  for (const wx of [-14, 12]) {
    g.fillStyle = '#4a3a28'; g.strokeStyle = OL; g.lineWidth = 1.4; g.beginPath(); g.arc(wx, -7, 7.5, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = '#8a8f98'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + roll * 2 + p.frame * 0.4; g.beginPath(); g.moveTo(wx, -7); g.lineTo(wx + Math.cos(a) * 6.5, -7 + Math.sin(a) * 6.5); g.stroke(); }
  }
  // 车架与顶棚
  g.fillStyle = WOOD; g.strokeStyle = OL; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-20, -12); g.lineTo(-17, -32); g.lineTo(17, -32); g.lineTo(20, -12); g.closePath(); g.fill(); g.stroke();
  const rg = g.createLinearGradient(0, -42, 0, -30); rg.addColorStop(0, shade(color, 30)); rg.addColorStop(1, shade(color, -50));
  g.fillStyle = rg; g.beginPath(); g.moveTo(-21, -31); g.lineTo(0, -44); g.lineTo(21, -31); g.closePath(); g.fill(); g.stroke();
  for (let i = -2; i <= 2; i++) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i * 8, -43 + Math.abs(i) * 2); g.lineTo(i * 9, -31); g.stroke(); }
  // 撞木
  const ext = atk * 9;
  g.fillStyle = '#5a3d22'; g.strokeStyle = OL; g.lineWidth = 1.4; g.fillRect(-10, -22, 34 + ext, 7); g.strokeRect(-10, -22, 34 + ext, 7);
  g.fillStyle = METAL; g.beginPath(); g.moveTo(24 + ext, -23); g.lineTo(32 + ext, -18.5); g.lineTo(24 + ext, -14); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = METAL_D; g.lineWidth = 1.2; for (const bx of [-4, 6, 16]) { g.beginPath(); g.moveTo(bx + ext * 0.5, -22); g.lineTo(bx + ext * 0.5, -15); g.stroke(); }
  g.restore();
}
