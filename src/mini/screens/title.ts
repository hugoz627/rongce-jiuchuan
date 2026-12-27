/** 标题页：横屏左侧标题、右侧两列菜单，背景沿用网页版的夜空与军旗。 */
import type { MiniApp } from '../app';
import { FACTIONS } from '../../data/factions';
import { SLOT_IDS, slotMeta } from '../../core/save';
import { C } from '../theme';
import type { Layer, Ui } from '../ui';
import { openSettings } from './settings';

const stars = Array.from({ length: 90 }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 600) / 1000, r: 0.8 + ((i * 31) % 10) / 8 }));

function backdrop(ui: Ui, t: number): void {
  const g = ui.g; const W = ui.W; const H = ui.H;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#080a12'); sky.addColorStop(0.55, '#1c2238'); sky.addColorStop(1, '#3a2a28');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (const s of stars) { g.fillStyle = `rgba(255,248,220,${0.4 + 0.4 * Math.sin(t / 700 + s.x * 20)})`; g.fillRect(s.x * W, s.y * H, s.r, s.r); }
  g.fillStyle = 'rgba(240,214,138,0.9)'; g.beginPath(); g.arc(W * 0.5, H * 0.17, 30, 0, 7); g.fill();
  g.fillStyle = 'rgba(20,24,40,0.9)'; g.beginPath(); g.arc(W * 0.5 + 9, H * 0.17 - 6, 27, 0, 7); g.fill();
  for (let layer = 0; layer < 4; layer++) {
    g.fillStyle = ['#262c46', '#1d2338', '#151a2c', '#0e1220'][layer]!;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, H * (0.62 + layer * 0.07) - (Math.sin(x * 0.006 + layer * 1.7) * 50 + Math.sin(x * 0.017 + layer) * 20) * (1.1 - layer * 0.2));
    g.lineTo(W, H); g.closePath(); g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const bx = W * (0.08 + i * 0.12); const by = H * 0.9 + (i % 2) * 8;
    g.strokeStyle = '#0a0a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 70); g.stroke();
    g.fillStyle = FACTIONS[i]!.color;
    g.beginPath(); g.moveTo(bx, by - 70); g.lineTo(bx + 36 + Math.sin(t / 300 + i) * 5, by - 60 + Math.sin(t / 250 + i) * 3); g.lineTo(bx, by - 44); g.closePath(); g.fill();
  }
}

export function titleLayer(app: MiniApp): Layer {
  return {
    id: 'title', modal: false, opaque: true,
    draw: (ui) => {
      backdrop(ui, ui.time);
      const a = ui.area;
      const cx = a.x + a.w * 0.27;
      ui.text('戎策九川', cx, a.y + a.h * 0.36, { size: Math.min(64, a.h * 0.17), bold: true, color: C.gold, align: 'center', serif: true, shadow: true });
      ui.text('九 川 逐 鹿 · 一 统 天 下', cx, a.y + a.h * 0.36 + 44, { size: 15, color: '#d9cfae', align: 'center', shadow: true });
      const hasSave = SLOT_IDS.some((id) => slotMeta(app.env.kv, id)?.meta);
      const items: Array<[string, () => void, boolean?]> = [
        ['新的征程', () => { app.sfx('ok'); app.showNewGame(); }, true],
        [hasSave ? '读取存档' : '读取存档', () => app.openSaves('load')],
        ['导入存档', () => app.openImport()],
        ['直接体验', () => app.openDirect()],
        ['游戏设置', () => openSettings(app)],
        ['帮助', () => app.openHelp()],
      ];
      const colW = Math.min(168, (a.w * 0.5 - 12) / 2); const bh = 54; const gap = 12;
      const x0 = a.x + a.w - 2 * colW - gap - 16;
      const y0 = a.y + (a.h - 3 * bh - 2 * gap) / 2;
      items.forEach(([label, tap, primary], i) => ui.button({ x: x0 + (i % 2) * (colW + gap), y: y0 + Math.floor(i / 2) * (bh + gap), w: colW, h: bh }, label, tap, { primary, size: 18 }));
      ui.text('单机策略游戏 · 世界观、人物、美术与音乐均为原创', a.x + a.w / 2, a.y + a.h - 6, { size: 12, color: '#8d93a3', align: 'center', shadow: true });
      ui.anim = true;
    },
  };
}
