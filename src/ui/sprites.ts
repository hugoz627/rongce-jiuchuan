/** 战场精灵：用 Canvas 代码绘制并缓存，统一的“剪影+色块”风格。 */
const cache = new Map<string, HTMLCanvasElement>();
export const SP_W = 36;
export const SP_H = 40;
const RES = 2;

function mk(): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = SP_W * RES; c.height = SP_H * RES;
  const g = c.getContext('2d')!;
  g.scale(RES, RES);
  return { c, g };
}

function dark(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, v));
  return `rgb(${cl((n >> 16) + a)},${cl(((n >> 8) & 255) + a)},${cl((n & 255) + a)})`;
}

/** unit 0..8, frame 0/1, dir 1=朝右 -1=朝左, hit=受击闪白, hero=武将 */
export function sprite(unit: number, color: string, frame: number, dir: 1 | -1, hit: boolean, hero: boolean, attack: boolean): HTMLCanvasElement {
  const key = `${unit}|${color}|${frame}|${dir}|${hit ? 1 : 0}|${hero ? 1 : 0}|${attack ? 1 : 0}`;
  const hitSp = cache.get(key);
  if (hitSp) return hitSp;
  const { c, g } = mk();
  g.translate(SP_W / 2, SP_H - 6);
  if (dir < 0) g.scale(-1, 1);
  const main = hit ? '#ffffff' : color;
  const sec = hit ? '#f4f4f4' : dark(color, -55);
  const skin = hit ? '#ffffff' : '#e3b88f';
  const metal = hit ? '#ffffff' : '#aeb4bf';
  const wood = hit ? '#ffffff' : '#7a5530';
  g.lineJoin = 'round'; g.lineCap = 'round';
  const k = hero ? 1.25 : 1;
  g.scale(k, k);
  const bob = frame ? -1 : 0;
  const lunge = attack ? 3 : 0;
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath(); g.ellipse(0, 4, hero ? 11 : 9, 3.2, 0, 0, 7); g.fill();
  const outline = '#0c0d10';
  const cav = unit === 5 || unit === 6;
  if (cav) {
    drawHorse(g, unit === 6, frame, main, sec, hit, outline);
    g.translate(2, -11 + bob);
    rider(g, main, sec, skin, metal, wood, unit, lunge, hero, outline);
  } else if (unit === 7) {
    drawRam(g, frame, main, sec, wood, hit, outline, attack);
  } else {
    g.translate(0, bob);
    // 腿
    g.strokeStyle = outline; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(-2, -4); g.lineTo(-3 + (frame ? 2 : -1), 3); g.moveTo(2, -4); g.lineTo(3 + (frame ? -2 : 1), 3); g.stroke();
    g.strokeStyle = sec; g.lineWidth = 1.8; g.stroke();
    infantry(g, unit, main, sec, skin, metal, wood, lunge, hero, outline, frame);
  }
  if (hero) {
    // 将旗
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.translate(SP_W / 2, SP_H - 6);
    if (dir < 0) g.scale(-1, 1);
    g.strokeStyle = outline; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-7, -2); g.lineTo(-7, -34); g.stroke();
    g.fillStyle = hit ? '#fff' : '#d9b45b';
    g.beginPath(); g.moveTo(-7, -34); g.lineTo(-17, -31); g.lineTo(-7, -26); g.closePath(); g.fill();
    g.strokeStyle = '#d9b45b'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-7, -34); g.lineTo(-7, -2); g.stroke();
  }
  cache.set(key, c);
  return c;
}

function infantry(g: CanvasRenderingContext2D, unit: number, main: string, sec: string, skin: string, metal: string, wood: string, lunge: number, hero: boolean, ol: string, frame: number): void {
  // 身体
  g.fillStyle = main; g.strokeStyle = ol; g.lineWidth = 1.4;
  if (unit === 8) {
    g.beginPath(); g.moveTo(-5, -5); g.lineTo(-3, -17); g.lineTo(3, -17); g.lineTo(5, -5); g.closePath(); g.fill(); g.stroke();
  } else {
    g.beginPath(); g.rect(-4, -17, 8, 13); g.fill(); g.stroke();
    g.fillStyle = sec; g.fillRect(-4, -9, 8, 2);
  }
  // 头
  g.fillStyle = skin; g.beginPath(); g.arc(0, -21, 4, 0, 7); g.fill(); g.stroke();
  // 盔
  g.fillStyle = unit === 8 ? sec : metal;
  g.beginPath(); g.arc(0, -22, 4.2, Math.PI, 0); g.fill(); g.stroke();
  if (hero) { g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(-4, -33, -7, -29); g.lineTo(-2, -26); g.fill(); }
  g.strokeStyle = ol; g.lineWidth = 1.4;
  const L = lunge;
  switch (unit) {
    case 0: // 枪
      g.strokeStyle = wood; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-5, -10); g.lineTo(15 + L, -15); g.stroke();
      g.fillStyle = metal; g.beginPath(); g.moveTo(15 + L, -17.5); g.lineTo(21 + L, -15); g.lineTo(15 + L, -12.5); g.closePath(); g.fill();
      break;
    case 1: // 盾
      g.fillStyle = sec; g.strokeStyle = ol; g.beginPath(); g.ellipse(7 + L / 2, -11, 5, 8, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = metal; g.beginPath(); g.arc(7 + L / 2, -11, 1.8, 0, 7); g.fill();
      g.strokeStyle = metal; g.lineWidth = 1.6; g.beginPath(); g.moveTo(3, -12); g.lineTo(10 + L, -17); g.stroke();
      break;
    case 2: // 斧
      g.strokeStyle = wood; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-3, -6); g.lineTo(9 + L, -20); g.stroke();
      g.fillStyle = metal; g.strokeStyle = ol; g.lineWidth = 1; g.beginPath(); g.moveTo(9 + L, -22); g.quadraticCurveTo(16 + L, -19, 10 + L, -13); g.lineTo(8 + L, -18); g.closePath(); g.fill(); g.stroke();
      break;
    case 3: // 弓
      g.strokeStyle = wood; g.lineWidth = 1.6; g.beginPath(); g.arc(6, -12, 8, -1.2, 1.2); g.stroke();
      g.strokeStyle = '#e8e0cc'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(6 + 8 * Math.cos(-1.2), -12 + 8 * Math.sin(-1.2)); g.lineTo(L ? 2 : 6 - 1, -12); g.lineTo(6 + 8 * Math.cos(1.2), -12 + 8 * Math.sin(1.2)); g.stroke();
      break;
    case 4: // 弩
      g.strokeStyle = wood; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-3, -9); g.lineTo(11, -11); g.stroke();
      g.strokeStyle = metal; g.lineWidth = 1.8; g.beginPath(); g.moveTo(8, -17); g.lineTo(8, -5); g.stroke();
      break;
    case 8: // 术士
      g.strokeStyle = wood; g.lineWidth = 1.8; g.beginPath(); g.moveTo(7, -3); g.lineTo(7, -24); g.stroke();
      g.fillStyle = frame ? '#ffcf70' : '#ff8a3a'; g.beginPath(); g.arc(7, -26, 3.4, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,140,50,0.28)'; g.beginPath(); g.arc(7, -26, 7, 0, 7); g.fill();
      break;
    default: break;
  }
}

function rider(g: CanvasRenderingContext2D, main: string, sec: string, skin: string, metal: string, wood: string, unit: number, lunge: number, hero: boolean, ol: string): void {
  g.fillStyle = main; g.strokeStyle = ol; g.lineWidth = 1.4;
  g.beginPath(); g.rect(-3.5, -13, 7, 11); g.fill(); g.stroke();
  g.fillStyle = skin; g.beginPath(); g.arc(0, -17, 3.6, 0, 7); g.fill(); g.stroke();
  g.fillStyle = metal; g.beginPath(); g.arc(0, -18, 3.8, Math.PI, 0); g.fill(); g.stroke();
  if (hero || unit === 6) { g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(0, -22); g.quadraticCurveTo(-4, -28, -7, -24); g.lineTo(-2, -22); g.fill(); }
  g.strokeStyle = wood; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-3, -6); g.lineTo(18 + lunge, -9); g.stroke();
  g.fillStyle = metal; g.beginPath(); g.moveTo(18 + lunge, -11); g.lineTo(24 + lunge, -9); g.lineTo(18 + lunge, -7); g.closePath(); g.fill();
  void sec;
}

function drawHorse(g: CanvasRenderingContext2D, heavy: boolean, frame: number, main: string, sec: string, hit: boolean, ol: string): void {
  const coat = hit ? '#fff' : heavy ? '#4a4048' : '#8a6040';
  g.fillStyle = coat; g.strokeStyle = ol; g.lineWidth = 1.4;
  // 腿
  g.strokeStyle = ol; g.lineWidth = 3;
  const sw = frame ? 3 : -3;
  g.beginPath(); g.moveTo(-9, -6); g.lineTo(-10 + sw, 3); g.moveTo(-5, -6); g.lineTo(-5 - sw, 3); g.moveTo(8, -6); g.lineTo(9 + sw, 3); g.moveTo(12, -6); g.lineTo(12 - sw, 3); g.stroke();
  g.strokeStyle = coat; g.lineWidth = 1.6; g.stroke();
  g.strokeStyle = ol; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(1, -9, 13, 6.5, 0, 0, 7); g.fill(); g.stroke();
  // 颈头
  g.beginPath(); g.moveTo(9, -12); g.lineTo(15, -20); g.lineTo(21, -17); g.lineTo(18, -10); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = hit ? '#fff' : '#2a2018'; g.beginPath(); g.moveTo(9, -13); g.quadraticCurveTo(8, -20, 13, -22); g.lineTo(14, -19); g.fill();
  if (heavy) { g.fillStyle = sec; g.fillRect(-8, -13, 18, 8); g.strokeStyle = ol; g.strokeRect(-8, -13, 18, 8); g.fillStyle = hit ? '#fff' : '#aeb4bf'; g.fillRect(-1, -13, 3, 8); }
  else { g.fillStyle = main; g.fillRect(-6, -14, 10, 4); }
}

function drawRam(g: CanvasRenderingContext2D, frame: number, main: string, sec: string, wood: string, hit: boolean, ol: string, attack: boolean): void {
  // 带轮撞车
  g.fillStyle = wood; g.strokeStyle = ol; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(-14, -8); g.lineTo(-10, -22); g.lineTo(8, -22); g.lineTo(12, -8); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = main; g.beginPath(); g.moveTo(-10, -22); g.lineTo(0, -28); g.lineTo(8, -22); g.closePath(); g.fill(); g.stroke();
  const ext = attack ? 6 : 0;
  g.fillStyle = hit ? '#fff' : '#5a3d22'; g.fillRect(-4, -15, 24 + ext, 5); g.strokeRect(-4, -15, 24 + ext, 5);
  g.fillStyle = hit ? '#fff' : '#8a8f98'; g.beginPath(); g.moveTo(20 + ext, -16); g.lineTo(26 + ext, -12.5); g.lineTo(20 + ext, -9); g.closePath(); g.fill();
  g.fillStyle = sec; g.strokeStyle = ol;
  for (const wx of [-8, 6]) { g.beginPath(); g.arc(wx, -3, 4.2, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#c8c8c8'; g.beginPath(); g.moveTo(wx, -3); g.lineTo(wx + (frame ? 3 : 0), frame ? -3 : -7); g.stroke(); g.strokeStyle = ol; }
}
