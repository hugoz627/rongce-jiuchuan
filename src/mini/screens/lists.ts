/** 势力一览、战报日志、敌方城池情报。 */
import type { MiniApp } from '../app';
import { generalsInCity } from '../../core/world';
import { FACTIONS } from '../../data/factions';
import { CITIES, NEIGHBORS } from '../../data/map';
import { UNITS } from '../../data/units';
import { fmt } from '../../ui/dom';
import { resTxt } from '../../ui/sbx';
import { cityTrends, spark } from '../../ui/trend';
import { C } from '../theme';
import { sheetLayer } from '../widgets';
import { genRow } from './city';

export function openFactionList(app: MiniApp): void {
  const ui = app.ui;
  ui.push(sheetLayer('factions', () => {
    const s = app.state;
    const rows = s.factions.map((f) => {
      const cs = s.cities.filter((c) => c.owner === f.id);
      const gs = s.generals.filter((g) => g.status === 'active' && g.faction === f.id);
      return { f, cities: cs.length, gens: gs.length, troops: gs.reduce((a, g) => a + g.troops, 0) + cs.reduce((a, c) => a + c.reserve, 0), gold: f.treasury };
    }).sort((a, b) => b.cities - a.cities);
    return {
      title: '势力一览', scrollId: 'factions', onClose: () => ui.pop('factions'),
      body: (f) => {
        f.gap = 6;
        for (const r of rows) {
          f.row(66, (rc) => {
            ui.g.fillStyle = FACTIONS[r.f.id]!.color; ui.g.beginPath(); ui.g.arc(rc.x + 16, rc.y + 20, 7, 0, 7); ui.g.fill();
            ui.text(`${FACTIONS[r.f.id]!.name}${r.f.id === s.player ? ' ★' : ''}`, rc.x + 32, rc.y + 20, { size: 17, bold: true, color: r.f.alive ? C.text : C.dim });
            ui.text(`君主 ${s.generals[r.f.ruler]!.name}`, rc.x + rc.w - 12, rc.y + 20, { size: 13, color: C.dim, align: 'right' });
            const status = r.f.alive ? (s.factions[s.player]!.truce[r.f.id] !== undefined && r.f.id !== s.player ? '停战中' : '') : '已灭亡';
            ui.text(`城 ${r.cities}　将 ${r.gens}　兵 ${r.f.id === s.player ? resTxt(s, s.player, r.troops) : fmt(r.troops)}　金 ${r.f.id === s.player ? resTxt(s, s.player, r.gold) : fmt(r.gold)}${status ? '　' + status : ''}`, rc.x + 16, rc.y + 46, { size: 14, color: r.f.alive ? '#d9d2bd' : C.dim });
          }, undefined, { fill: r.f.alive ? C.card : '#171b27' });
        }
      },
    };
  }));
}

export function openLog(app: MiniApp): void {
  const ui = app.ui;
  const colorOf = (k: string) => (k === 'war' ? '#f0a49c' : k === 'bad' ? '#ff9a8a' : k === 'good' ? '#9ee0b0' : k === 'event' ? C.gold : k === 'econ' ? '#a8c8f0' : C.text);
  ui.push(sheetLayer('log', () => ({
    title: '战报日志', scrollId: 'log', onClose: () => ui.pop('log'),
    body: (f) => {
      f.gap = 4;
      const log = app.state.log;
      if (!log.length) f.dim('暂无记录。');
      for (let i = log.length - 1; i >= Math.max(0, log.length - 120); i--) { const l = log[i]!; f.text(`[${l.y}年${l.m}月] ${l.text}`, { size: 14, color: colorOf(l.kind), lh: 21, gapAfter: 5 }); }
    },
  })));
}

export function openCityInfo(app: MiniApp, cid: number): void {
  const ui = app.ui;
  const id = 'cityinfo';
  ui.push(sheetLayer(id, () => {
    const s = app.state;
    const c = s.cities[cid]!; const def = CITIES[cid]!; const fo = FACTIONS[c.owner]!;
    const gens = generalsInCity(s, cid, c.owner);
    const t = cityTrends(s, c);
    return {
      title: `${def.name} · 城池情报`, scrollId: 'cityinfo', onClose: () => ui.pop(id),
      footer: c.owner !== s.player ? (u, r) => { u.button({ x: r.x + r.w - 170, y: r.y + 4, w: 170, h: r.h - 8 }, '出兵攻打', () => { ui.pop(id); app.attackFlow(cid); }, { primary: true, size: 18 }); } : undefined,
      body: (f) => {
        f.gap = 8;
        f.cols([1, 1], [
          (a) => {
            a.card((k) => {
              k.text(`${fo.name}${c.owner === s.player ? '（我方）' : ''}　${def.region} · ${def.size === 'L' ? '大城' : def.size === 'M' ? '中城' : '小城'}`, { size: 14, color: C.dim });
              k.kv([['农业', String(c.farm)], ['商业', String(c.commerce)], ['城防', String(c.wall)], ['民忠', String(Math.round(c.loyalty))], ['驻军', `${gens.length} 将 / ${fmt(gens.reduce((x, g) => x + g.troops, 0) + c.reserve)} 兵`]], 1);
            }, { pad: 8 });
            if (c.owner !== s.player) a.card((k) => {
              const n = Math.max(t.troops.months, t.wall.months);
              k.text(n ? `对方近 ${n} 个月的变化` : '对方的兵力与城防', { size: 14, bold: true, color: C.gold, gapAfter: 3 });
              for (const [label, tr] of [['兵力', t.troops], ['城防', t.wall]] as const) {
                if (tr.months < 1) k.text(`${label} ${fmt(tr.now)}（暂无记录）`, { size: 13, color: C.dim });
                else { const up = tr.delta > 0; k.text(`${label} ${fmt(tr.now)}　${spark(tr.series)}`, { size: 14, color: up ? C.bad : C.good, gapAfter: 0 }); k.text(`${tr.delta >= 0 ? '+' : ''}${fmt(tr.delta)}（${(tr.pct * 100).toFixed(0)}%）${tr.pct >= 0.25 ? ' 增强迅速' : ''}`, { size: 12, color: C.dim }); }
              }
            }, { pad: 8 });
            a.card((k) => {
              k.text('相邻城池', { size: 14, bold: true, color: C.gold, gapAfter: 3 });
              for (const n of NEIGHBORS[cid]!) { const o = s.cities[n]!; k.text(`${CITIES[n]!.name}　${FACTIONS[o.owner]!.name}${o.owner === s.player ? '（我方）' : ''}`, { size: 14, color: FACTIONS[o.owner]!.color, gapAfter: 2 }); }
            }, { pad: 8 });
          },
          (b) => {
            b.text(`驻将（${gens.length}）`, { size: 15, bold: true, color: C.gold });
            if (!gens.length) b.dim('无驻将');
            for (const g of gens) genRow(app, b, g, `武${g.wu} 智${g.zhi} · ${UNITS[g.unit]!.name} ${g.troops}`);
          },
        ]);
      },
    };
  }));
}
