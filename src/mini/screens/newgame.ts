/** 选剧本、势力与难度。横屏：左侧剧本与难度，右侧势力列表。 */
import type { MiniApp } from '../app';
import { SCENARIOS } from '../../data/scenarios';
import { FACTIONS } from '../../data/factions';
import { GENERALS } from '../../data/generals';
import { CITIES, ROADS, WORLD_H, WORLD_W } from '../../data/map';
import { DIFFICULTY_INFO } from '../../core/world';
import { Difficulty, SandboxOpts } from '../../core/types';
import { loreOf } from '../../data/lore';
import { STORY_OF } from '../../data/quests';
import { SANDBOX_LABELS, defaultSandbox } from '../../core/sandbox';
import { C } from '../theme';
import type { Layer } from '../ui';
import { drawSheet } from '../widgets';
import { dialogLayer } from '../widgets';

export function newGameLayer(app: MiniApp): Layer {
  let scIdx = 0;
  let fac = SCENARIOS[0]!.factions[0]!;
  let diff: Difficulty = 'normal';
  let sbx = false;
  const sbxOpts = defaultSandbox();
  const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
  return {
    id: 'newgame', modal: false, opaque: true,
    draw: (ui) => {
      const sc = SCENARIOS[scIdx]!;
      if (!sc.factions.includes(fac)) fac = sc.factions[0]!;
      const owners = sc.owners.split('').map((c) => c.charCodeAt(0) - 65);
      drawSheet(ui, {
        title: '择剧本 · 选势力', scrollId: 'ng', onClose: () => app.showTitle(),
        raw: (u, area) => {
          const lw = Math.min(250, area.w * 0.34);
          const left = { x: area.x, y: area.y, w: lw, h: area.h };
          const right = { x: area.x + lw + 10, y: area.y, w: area.w - lw - 10, h: area.h };
          // 左：剧本、难度、开始（固定在一屏内，不需要滚动）
          const startH = 54;
          const lf = { x: left.x, y: left.y, w: left.w, h: left.h - startH - 8 };
          let y = lf.y;
          u.text('剧本', lf.x + 2, y + 8, { size: 13, color: C.dim }); y += 17;
          SCENARIOS.forEach((s, i) => {
            const r = { x: lf.x, y, w: lf.w, h: 40 }; y += 43;
            const sel = i === scIdx;
            u.box(r, sel ? '#2b3550' : C.card, sel ? C.gold : C.lineSoft, 10, sel ? 2 : 1.2);
            u.text(s.name, r.x + 10, r.y + 15, { size: 16, bold: true, color: sel ? C.gold : C.text });
            u.text(`星历${s.year}年 · ${s.factions.length}势力`, r.x + 10, r.y + 33, { size: 12, color: C.dim });
            u.mark('scenario-' + i, r);
            u.hot(r, () => { scIdx = i; app.sfx('click'); });
          });
          u.text('难度', lf.x + 2, y + 8, { size: 13, color: C.dim }); y += 17;
          const bw = (lf.w - 12) / 3;
          diffs.forEach((d, i) => u.button({ x: lf.x + i * (bw + 6), y, w: bw, h: 38 }, DIFFICULTY_INFO[d].name, () => { diff = d; }, { active: d === diff }));
          y += 43;
          u.button({ x: lf.x, y, w: lf.w, h: 36 }, sbx ? '更多选项（体验模式：开）' : '更多选项（难度详情、体验模式）', () => openMore(), { size: 13 });
          const openMore = () => app.ui.push(dialogLayer('ng-more', {
            title: '更多选项', width: 560, closable: true,
            body: (g) => {
              g.section(`「${DIFFICULTY_INFO[diff].name}」下敌方的加成与限制`);
              for (const t of DIFFICULTY_INFO[diff].bonus) g.text('· ' + t, { size: 13, lh: 20 });
              g.section('体验模式');
              g.toggle('体验模式', sbx, (v) => { sbx = v; }, '资源无限等，结局不计入记录');
              if (sbx) for (const [key, label] of SANDBOX_LABELS) g.toggle(label, !!sbxOpts[key], (v) => { (sbxOpts as unknown as Record<string, boolean>)[key] = v; });
            },
            buttons: [{ label: '完成', o: { primary: true }, tap: () => app.ui.pop('ng-more') }],
          }));
          const opts = (): SandboxOpts | undefined => (sbx ? { ...sbxOpts, on: true } : undefined);
          u.button({ x: left.x, y: left.y + left.h - startH, w: left.w, h: startH }, '踏上征程', () => app.startNewGame(sc.id, fac, diff, opts()), { primary: true, size: 19 });
          // 右：势力
          u.scroll('ng-right', right, (f) => {
            f.gap = 8;
            f.text(sc.summary, { size: 15, bold: true, color: C.gold, gapAfter: 2 }); f.text(sc.lore, { size: 13, color: C.dim, lh: 19 }); f.text(sc.hint, { size: 12, color: C.dim, lh: 18 });
            for (const fid of sc.factions) {
              const fo = FACTIONS[fid]!;
              const n = owners.filter((o) => o === fid).length;
              const ruler = GENERALS[fo.ruler]!;
              const st = STORY_OF[fid];
              f.row(86, (r) => {
                u.mark('faction-' + fid, r);
                app.portraits.draw(u.g, ruler.id, r.x + 8, r.y + 8, 70, { color: fo.color });
                u.g.fillStyle = fo.color; u.g.beginPath(); u.g.arc(r.x + 92, r.y + 20, 5, 0, 7); u.g.fill();
                u.text(fo.name, r.x + 102, r.y + 20, { size: 17, bold: true, color: fid === fac ? C.gold : C.text });
                u.text(`${n} 城`, r.x + 102 + u.measure(fo.name, 17, true) + 10, r.y + 20, { size: 13, color: C.dim });
                if (st) u.text(`主线·${st.name}`, r.x + r.w - 8, r.y + 20, { size: 12, color: C.gold, align: 'right' });
                u.text(u.ellipsize(`君主 ${ruler.name}（${ruler.age}岁）· ${loreOf(ruler.id).traits.join('、')}`, r.w - 112, 12), r.x + 90, r.y + 41, { size: 12, color: C.dim });
                const ls = u.wrap(st?.theme ?? fo.desc, r.w - 100, 12, false);
                ls.slice(0, 2).forEach((l, k) => u.text(l, r.x + 90, r.y + 58 + k * 16, { size: 12, color: '#cfc9b6' }));
              }, () => { fac = fid; }, { sel: fid === fac });
            }
            // 地图预览
            f.row(140, (r) => {
              const k = Math.min((r.w - 16) / WORLD_W, (r.h - 16) / WORLD_H);
              const ox = r.x + (r.w - WORLD_W * k) / 2; const oy = r.y + (r.h - WORLD_H * k) / 2;
              const g = u.g;
              g.strokeStyle = '#6b5a3a'; g.lineWidth = 1;
              for (const [a, b] of ROADS) { g.beginPath(); g.moveTo(ox + CITIES[a]!.x * k, oy + CITIES[a]!.y * k); g.lineTo(ox + CITIES[b]!.x * k, oy + CITIES[b]!.y * k); g.stroke(); }
              for (const c of CITIES) { g.fillStyle = FACTIONS[owners[c.id]!]!.color; g.beginPath(); g.arc(ox + c.x * k, oy + c.y * k, owners[c.id] === fac ? 4.2 : 3.2, 0, 7); g.fill(); g.strokeStyle = owners[c.id] === fac ? '#fff' : '#000'; g.lineWidth = owners[c.id] === fac ? 1.6 : 0.8; g.stroke(); }
            }, undefined, { fill: '#0b0e14' });
          });
        },
      });
    },
  };
}
