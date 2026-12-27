/** 体验模式面板与“直接体验”（任选双方武将打一场，或直接进剧情某一章）。 */
import type { MiniApp } from '../app';
import { SANDBOX_LABELS, sandboxOf } from '../../core/sandbox';
import { anyBelowMax, cmdFillLoyalty, cmdFillTroops, cmdMaxLevelAll } from '../../core/cheats';
import { MAX_LEVEL } from '../../core/generals';
import { Terrain } from '../../core/battle';
import { DirectBattle, DirectUnit, MAX_DIRECT_PER_SIDE, buildDirectBattle, createStoryGame, listChapters } from '../../core/direct';
import { FACTIONS } from '../../data/factions';
import { GENERALS } from '../../data/generals';
import { UNITS } from '../../data/units';
import { FORMATIONS } from '../../data/formations';
import { STORY_OF } from '../../data/quests';
import { fmt } from '../../ui/dom';
import { C } from '../theme';
import type { Flow } from '../ui';
import { dialogLayer, pickLayer, sheetLayer } from '../widgets';

export function openSandboxPanel(app: MiniApp): void {
  const ui = app.ui;
  ui.push(sheetLayer('sandbox', () => {
    const s = app.state;
    const sb = sandboxOf(s);
    return {
      title: '体验模式', scrollId: 'sandbox', onClose: () => ui.pop('sandbox'),
      body: (f) => {
        f.gap = 8;
        if (!sb) {
          f.text('体验模式会放宽各项限制（资源无限、行动不限、设施立即建成、行军加速、战斗技力无限等），每项可单独开关。', { size: 15, lh: 24 });
          f.dim('开启时，当前局面会复制为一份新的“体验存档”，原存档与当前正式进度都不会被改动。体验存档的结局不计入正式记录。');
          f.btn('开启体验模式（另存为体验存档）', () => { ui.pop('sandbox'); app.enableSandbox(); }, { primary: true });
          f.btn('直接体验…', () => { ui.pop('sandbox'); openDirect(app); });
          return;
        }
        const act = (r: { ok: boolean; msg: string }) => { app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); };
        f.card((c) => {
          c.text('一键便利（只在体验模式可用，不占行动次数）', { size: 14, bold: true, color: C.gold, gapAfter: 4 });
          c.btns([
            { label: anyBelowMax(s) ? '全国武将全部满级' : '全国武将已满级', tap: () => act(cmdMaxLevelAll(s)), o: { disabled: !anyBelowMax(s) } },
            { label: '全国兵力补满', tap: () => act(cmdFillTroops(s)) },
            { label: '全国忠诚补满', tap: () => act(cmdFillLoyalty(s)) },
          ], { h: 42, minW: 130 });
        }, { pad: 8 });
        f.dim(sb.temp ? '这是一局临时的体验局（直接进剧情），不会自动存档。' : '体验局只能存入“体验存档位”，不会覆盖正式存档。');
        for (const [key, label, hint] of SANDBOX_LABELS) f.toggle(label, key === 'autoMax' ? sb.autoMax !== false : !!sb[key], (v) => { sb[key] = v; app.refresh(); }, hint);
        f.btn('直接体验…', () => { ui.pop('sandbox'); openDirect(app); });
      },
    };
  }));
}

const TERRAINS: Array<[Terrain, string]> = [['plain', '平原'], ['forest', '林地'], ['hill', '山地'], ['river', '河滩']];

export function openDirect(app: MiniApp): void {
  const ui = app.ui;
  let tab = 0;
  const o: DirectBattle = {
    kind: 'field', terrain: 'plain', factionA: 0, factionB: 1, wall: 400, defenderSide: 1, freeSkills: true,
    a: [{ gen: 0, unit: GENERALS[0]!.unit, formation: 0, troops: 2400, lv: MAX_LEVEL }],
    b: [{ gen: 1, unit: GENERALS[1]!.unit, formation: 0, troops: 2400, lv: MAX_LEVEL }],
  };
  let sf = Number(Object.keys(STORY_OF)[0] ?? 2);
  let chap = '';
  const pick = <T,>(title: string, items: Array<{ label: string; sub?: string; value: T; color?: string }>, cur: T, set: (v: T) => void) => ui.push(pickLayer('d-pick', title, items, cur, (v) => { set(v); ui.pop('d-pick'); }, () => ui.pop('d-pick')));

  const side = (f: Flow, key: 'a' | 'b', title: string) => {
    const list = o[key];
    const fKey = key === 'a' ? 'factionA' : 'factionB';
    f.card((c) => {
      c.row(44, (r) => { ui.text(title, r.x + 10, r.y + 22, { size: 15, bold: true, color: C.gold }); ui.text(FACTIONS[o[fKey]]!.name + ' ›', r.x + r.w - 10, r.y + 22, { size: 15, color: FACTIONS[o[fKey]]!.color, align: 'right', bold: true }); },
        () => pick('选择势力（决定旗色与战场台词）', FACTIONS.map((x) => ({ label: x.name, value: x.id, color: x.color })), o[fKey], (v) => { o[fKey] = v; }), { fill: null });
      list.forEach((u, i) => {
        c.row(44, (r) => { app.portraits.draw(ui.g, u.gen, r.x + 4, r.y + 3, 38, { color: FACTIONS[o[fKey]]!.color }); ui.text(GENERALS[u.gen]!.name, r.x + 50, r.y + 15, { size: 15, bold: true }); ui.text(`武${GENERALS[u.gen]!.wu} 智${GENERALS[u.gen]!.zhi} · 更换 ›`, r.x + 50, r.y + 34, { size: 12, color: C.dim }); },
          () => pick('选择武将', GENERALS.map((g) => ({ label: g.name, sub: `武${g.wu} 智${g.zhi}`, value: g.id })), u.gen, (v) => { u.gen = v; u.unit = GENERALS[v]!.unit; }));
        c.cols([1, 1], [
          (a) => a.row(40, (r) => { ui.text(`${UNITS[u.unit]!.name} ›`, r.x + 10, r.y + 20, { size: 15, bold: true, color: C.gold }); }, () => pick('选择兵种', UNITS.map((x) => ({ label: x.name, sub: x.desc, value: x.id })), u.unit, (v) => { u.unit = v; })),
          (b) => b.row(40, (r) => { ui.text(`${FORMATIONS[u.formation]!.name} ›`, r.x + 10, r.y + 20, { size: 15, bold: true, color: C.gold }); }, () => pick('选择阵形', FORMATIONS.map((x) => ({ label: x.name, sub: x.desc, value: x.id })), u.formation, (v) => { u.formation = v; })),
        ]);
        c.cols([1, 1], [
          (a) => a.stepper('兵力', u.troops, 100, 9000, 100, (v) => { u.troops = v; }, { quick: false, fmt: (v) => fmt(v) }),
          (b) => b.stepper('等级', u.lv ?? MAX_LEVEL, 1, MAX_LEVEL, 1, (v) => { u.lv = v; }, { quick: false }),
        ]);
        c.btn('移除此将', () => { list.splice(i, 1); }, { h: 36, size: 13 });
      });
      if (list.length < MAX_DIRECT_PER_SIDE) c.btn('＋ 添加武将', () => { const used = new Set([...o.a, ...o.b].map((x) => x.gen)); const id = GENERALS.find((g) => !used.has(g.id))!.id; list.push({ gen: id, unit: GENERALS[id]!.unit, formation: 0, troops: 2000, lv: MAX_LEVEL } as DirectUnit); }, { h: 40, size: 14 });
    }, { pad: 8 });
  };

  ui.push(sheetLayer('direct', () => ({
    title: '直接体验', scrollId: 'direct', onClose: () => ui.pop('direct'),
    tabs: { labels: ['直接开战', '直接进剧情'], cur: tab, set: (i) => { tab = i; ui.scrollTo('direct', 0); } },
    body: (f) => {
      f.gap = 8;
      if (tab === 0) {
        f.segment('类型', ['野战', '攻城'], o.kind === 'field' ? 0 : 1, (i) => { o.kind = i === 0 ? 'field' : 'siege'; });
        f.btns(TERRAINS.map(([v, l]) => ({ label: l, tap: () => { o.terrain = v; }, o: { active: o.terrain === v } })), { h: 40, minW: 80 });
        if (o.kind === 'siege') {
          f.stepper('城防', o.wall ?? 0, 0, 1000, 50, (v) => { o.wall = v; }, { quick: false });
          f.segment(null, ['我方（左）攻城', '我方（左）守城'], o.defenderSide === 1 ? 0 : 1, (i) => { o.defenderSide = i === 0 ? 1 : 0; });
        }
        f.toggle('我方技力无限、技能无冷却', !!o.freeSkills, (v) => { o.freeSkills = v; });
        side(f, 'a', '我方（左）');
        side(f, 'b', '敌方（右）');
        f.btn('开战', () => {
          const r = buildDirectBattle(o);
          if (typeof r === 'string') { app.toast(r, true); return; }
          ui.pop('direct');
          app.runDirectBattle(r);
        }, { primary: true });
        f.dim('结果不影响任何存档。');
      } else {
        const facs = Object.keys(STORY_OF).map(Number);
        const chapters = listChapters(sf);
        if (!chapters.some((c) => c.id === chap)) chap = chapters[0]?.id ?? '';
        f.row(50, (r) => { ui.text('势力', r.x + 12, r.y + 25, { size: 14, color: C.dim }); ui.text(`${FACTIONS[sf]!.name}《${STORY_OF[sf]!.name}》 ›`, r.x + 60, r.y + 25, { size: 16, bold: true, color: C.gold }); },
          () => pick('选择势力主线', facs.map((x) => ({ label: `${FACTIONS[x]!.name}《${STORY_OF[x]!.name}》`, value: x, color: FACTIONS[x]!.color })), sf, (v) => { sf = v; chap = ''; }));
        f.row(50, (r) => { ui.text('章节', r.x + 12, r.y + 25, { size: 14, color: C.dim }); ui.text(`${chapters.find((c) => c.id === chap)?.label ?? ''} ›`, r.x + 60, r.y + 25, { size: 16, bold: true, color: C.gold }); },
          () => pick('选择章节', chapters.map((c) => ({ label: c.label, value: c.id })), chap, (v) => { chap = v; }));
        f.dim('会新建一局临时的体验局，自动铺好此前各章的分支前提；不会写入正式存档，也不会自动存档。');
        f.btn('进入剧情', () => {
          const s = createStoryGame(sf, chap);
          if (typeof s === 'string') { app.toast(s, true); return; }
          ui.pop('direct');
          app.loadState(s);
        }, { primary: true });
      }
    },
  })));
  void dialogLayer;
}
