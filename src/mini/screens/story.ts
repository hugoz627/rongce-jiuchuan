/** 剧情对话：左右两席立绘，下方对话框，点按推进，末尾可有抉择。 */
import type { MiniApp } from '../app';
import { finishScene, resolveScene } from '../../core/quests';
import { loreOf } from '../../data/lore';
import { FACTIONS } from '../../data/factions';
import { C } from '../theme';
import type { Layer } from '../ui';

export function showScene(app: MiniApp, id: string, ctx: Record<string, number>): Promise<void> {
  const s = app.state;
  const sc = resolveScene(s, id, ctx);
  if (!sc) return Promise.resolve();
  return new Promise((resolve) => {
    const ui = app.ui;
    let i = 0;
    let lineStart = -1;
    let typedAll = false;
    let choosing = false;
    const seats: number[] = [...new Set(sc.lines.filter((l) => l.who >= 0).map((l) => l.who))].slice(0, 2);
    const spoke = new Map<number, number>();
    const seat = (who: number) => { if (who < 0 || seats.includes(who)) return; if (seats.length < 2) seats.push(who); else seats[(spoke.get(seats[0]!) ?? -1) <= (spoke.get(seats[1]!) ?? -1) ? 0 : 1] = who; };
    const enter = () => { const ln = sc.lines[i]!; seat(ln.who); if (ln.who >= 0) spoke.set(ln.who, i); lineStart = -1; typedAll = false; };
    enter();
    const close = (choice: string | null) => {
      ui.pop('scene');
      finishScene(app.state, id, choice, ctx);
      app.refresh();
      ui.releaseToasts();
      resolve();
    };
    const next = () => {
      const ln = sc.lines[i]!;
      if (!typedAll) { typedAll = true; return; }
      void ln;
      if (i < sc.lines.length - 1) { i++; enter(); app.sfx('page'); return; }
      if (sc.choices && sc.choices.length) { choosing = true; return; }
      close(null);
    };
    const layer: Layer = {
      id: 'scene', modal: true, opaque: true,
      back: () => { next(); return true; },
      draw: (u) => {
        const g = u.g; const a = u.area;
        if (lineStart < 0) lineStart = u.time;
        const bg = g.createLinearGradient(0, 0, 0, u.H); bg.addColorStop(0, '#10141f'); bg.addColorStop(1, '#05060a');
        g.fillStyle = bg; g.fillRect(0, 0, u.W, u.H);
        const ln = sc.lines[i]!;
        const spk = ln.who;
        // 立绘
        const panelH = 118; const panelY = u.H - u.safe.b - panelH - 4;
        const ph = Math.min(a.h - 24, panelY - a.y - 8); const pw = Math.round((ph * 3) / 4);
        seats.forEach((gid, k) => {
          const px = k === 0 ? a.x + 8 : a.x + a.w - pw - 8;
          const py = panelY - ph + 18;
          g.save(); g.globalAlpha = gid === spk ? 1 : 0.55;
          app.portraits.draw(g, gid, px, py, pw, { full: true, color: gid === spk ? C.gold : 'rgba(0,0,0,0)', round: 10 });
          g.restore();
        });
        // 标题条
        u.text(sc.title, a.x + a.w / 2, a.y + 18, { size: 18, bold: true, color: C.gold, align: 'center', shadow: true });
        if (sc.banner) u.text(sc.banner, a.x + a.w / 2, a.y + 40, { size: 13, color: C.dim, align: 'center', shadow: true });
        u.mark('scene-skip', { x: a.x + 4, y: a.y + 2, w: 64, h: 36 });
        u.button({ x: a.x + 4, y: a.y + 2, w: 64, h: 36 }, '跳过', () => { i = sc.lines.length - 1; enter(); typedAll = true; if (sc.choices?.length) choosing = true; }, { size: 14 });
        // 对话框
        const pr = { x: a.x + 6, y: panelY, w: a.w - 12, h: panelH };
        u.box(pr, 'rgba(12,15,24,0.94)', C.goldDim, 12, 1.6);
        if (spk >= 0) { const nm = `${s.generals[spk]!.name} ${loreOf(spk).traits.join('·')}`; u.text(nm, pr.x + 16, pr.y + 18, { size: 16, bold: true, color: C.gold }); }
        const full = (spk < 0 ? '' : '「') + ln.text + (spk < 0 ? '' : '」');
        const total = full.length;
        const typed = typedAll ? total : Math.min(total, Math.floor((u.time - lineStart) / 24) * 2);
        if (typed >= total && !typedAll) typedAll = true;
        const lines = u.wrap(full.slice(0, typed), pr.w - 32, 17, false, spk < 0);
        lines.slice(0, 4).forEach((l, k) => u.text(l, pr.x + 16, pr.y + (spk >= 0 ? 44 : 28) + k * 25, { size: 17, serif: spk < 0, color: spk < 0 ? '#d8d2bd' : C.text }));
        if (!choosing) {
          if (typedAll) u.text('点按继续 ▼', pr.x + pr.w - 14, pr.y + pr.h - 14, { size: 12, color: C.dim, align: 'right' });
          u.hot({ x: 0, y: 0, w: u.W, h: u.H }, () => next(), { quiet: true });
          u.anim = true; u.animInterval = 33;
        } else {
          g.fillStyle = 'rgba(4,6,10,0.7)'; g.fillRect(0, 0, u.W, panelY);
          const n = sc.choices!.length;
          const bw = Math.min(560, a.w - 60); const bh = 62; const gap = 10;
          const y0 = Math.max(a.y + 10, panelY - 10 - n * (bh + gap));
          sc.choices!.forEach((c, k) => {
            const r = { x: a.x + (a.w - bw) / 2, y: y0 + k * (bh + gap), w: bw, h: bh };
            u.mark('choice-' + c.id, r);
            u.button(r, c.label, () => close(c.id), { primary: true, size: 17, sub: u.ellipsize(c.hint, bw - 24, 11) });
          });
        }
      },
    };
    ui.hold = true;
    ui.push(layer);
    void FACTIONS;
  });
}
