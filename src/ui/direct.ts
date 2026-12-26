/** “直接体验”面板：任选双方武将打一场仗，或直接进入某势力主线的任意一章。 */
import type { App } from './app';
import { clear, h, modal } from './dom';
import { FACTIONS } from '../data/factions';
import { GENERALS } from '../data/generals';
import { UNITS } from '../data/units';
import { FORMATIONS } from '../data/formations';
import { STORY_OF } from '../data/quests';
import { Terrain } from '../core/battle';
import { MAX_LEVEL } from '../core/generals';
import { anyBelowMax, cmdFillLoyalty, cmdFillTroops, cmdMaxLevelAll } from '../core/cheats';
import { SANDBOX_LABELS, defaultSandbox, sandboxOf } from '../core/sandbox';
import { SandboxOpts } from '../core/types';
import { DirectBattle, DirectUnit, MAX_DIRECT_PER_SIDE, buildDirectBattle, createStoryGame, listChapters } from '../core/direct';

const TERRAINS: Array<[Terrain, string]> = [['plain', '平原'], ['forest', '林地'], ['hill', '山地'], ['river', '河滩']];

export function openDirect(app: App): void {
  let tab: 'battle' | 'story' = 'battle';
  const o: DirectBattle = {
    kind: 'field', terrain: 'plain', factionA: 0, factionB: 1, wall: 400, defenderSide: 1, freeSkills: true,
    a: [{ gen: 0, unit: GENERALS[0]!.unit, formation: 0, troops: 2400, lv: MAX_LEVEL }],
    b: [{ gen: 1, unit: GENERALS[1]!.unit, formation: 0, troops: 2400, lv: MAX_LEVEL }],
  };
  let sf = 2;
  let chap = '';
  const body = h('div', { id: 'direct-body' });
  const m = modal(app.root, '直接体验', body, { width: 940, id: 'direct', buttons: h('button', { onclick: () => m.close() }, '关闭') });

  const genSelect = (cur: number, on: (id: number) => void) => h('select', { class: 'dgen', onchange: (e: Event) => on(Number((e.target as HTMLSelectElement).value)) },
    ...GENERALS.map((g) => h('option', { value: g.id, selected: g.id === cur }, `${g.name}（武${g.wu} 智${g.zhi}）`))) as HTMLSelectElement;

  const sideEditor = (key: 'a' | 'b', title: string) => {
    const list = o[key];
    const fKey = key === 'a' ? 'factionA' : 'factionB';
    const fsel = h('select', { class: 'dfac', onchange: (e: Event) => { o[fKey] = Number((e.target as HTMLSelectElement).value); } },
      ...FACTIONS.map((f) => h('option', { value: f.id, selected: o[fKey] === f.id }, f.name)));
    return h('div', { class: 'card col grow' }, h('div', { class: 'row' }, h('b', {}, title), fsel),
      ...list.map((u, i) => h('div', { class: 'col', style: { borderTop: '1px solid #3a3426', paddingTop: '4px' } },
        h('div', { class: 'row' }, genSelect(u.gen, (id) => { u.gen = id; u.unit = GENERALS[id]!.unit; render(); }),
          h('button', { class: 'small', title: '移除', onclick: () => { list.splice(i, 1); render(); } }, '×')),
        h('div', { class: 'row' },
          h('select', { class: 'dunit', onchange: (e: Event) => { u.unit = Number((e.target as HTMLSelectElement).value); } }, ...UNITS.map((x) => h('option', { value: x.id, selected: x.id === u.unit }, x.name))),
          h('select', { class: 'dform', onchange: (e: Event) => { u.formation = Number((e.target as HTMLSelectElement).value); } }, ...FORMATIONS.map((x) => h('option', { value: x.id, selected: x.id === u.formation }, x.name))),
          h('input', { class: 'dtroops', type: 'number', min: 100, max: 9000, step: 100, value: u.troops, style: { width: '80px' }, onchange: (e: Event) => { u.troops = Number((e.target as HTMLInputElement).value) || 1000; } }), '兵',
          h('input', { class: 'dlv', type: 'number', min: 1, max: MAX_LEVEL, step: 1, value: u.lv ?? MAX_LEVEL, style: { width: '56px' }, title: '武将等级（默认满级）', onchange: (e: Event) => { u.lv = Math.max(1, Math.min(MAX_LEVEL, Number((e.target as HTMLInputElement).value) || MAX_LEVEL)); } }), '级'))),
      list.length < MAX_DIRECT_PER_SIDE ? h('button', { class: 'small', onclick: () => { const used = new Set([...o.a, ...o.b].map((x) => x.gen)); const id = GENERALS.find((g) => !used.has(g.id))!.id; list.push({ gen: id, unit: GENERALS[id]!.unit, formation: 0, troops: 2000, lv: MAX_LEVEL } as DirectUnit); render(); } }, '＋ 添加武将') : null);
  };

  const renderBattle = () => {
    body.appendChild(h('div', { class: 'row', style: { flexWrap: 'wrap' } },
      h('label', {}, '类型 ', h('select', { id: 'd-kind', onchange: (e: Event) => { o.kind = (e.target as HTMLSelectElement).value as 'field' | 'siege'; render(); } },
        h('option', { value: 'field', selected: o.kind === 'field' }, '野战'), h('option', { value: 'siege', selected: o.kind === 'siege' }, '攻城'))),
      h('label', {}, '地形 ', h('select', { id: 'd-terrain', onchange: (e: Event) => { o.terrain = (e.target as HTMLSelectElement).value as Terrain; } }, ...TERRAINS.map(([v, l]) => h('option', { value: v, selected: o.terrain === v }, l)))),
      o.kind === 'siege' ? h('label', {}, '城防 ', h('input', { id: 'd-wall', type: 'number', min: 0, max: 1000, step: 50, value: o.wall, style: { width: '70px' }, onchange: (e: Event) => { o.wall = Number((e.target as HTMLInputElement).value) || 0; } })) : null,
      o.kind === 'siege' ? h('label', {}, h('select', { id: 'd-def', onchange: (e: Event) => { o.defenderSide = Number((e.target as HTMLSelectElement).value) as 0 | 1; } },
        h('option', { value: 1, selected: o.defenderSide === 1 }, '我方（左）攻城'), h('option', { value: 0, selected: o.defenderSide === 0 }, '我方（左）守城'))) : null,
      h('label', {}, h('input', { id: 'd-free', type: 'checkbox', checked: !!o.freeSkills, onchange: (e: Event) => { o.freeSkills = (e.target as HTMLInputElement).checked; } }), ' 我方技力无限、技能无冷却')));
    body.appendChild(h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } }, sideEditor('a', '我方（左）'), sideEditor('b', '敌方（右）')));
    body.appendChild(h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'primary', id: 'd-go-battle', onclick: () => {
      const r = buildDirectBattle(o);
      if (typeof r === 'string') { app.toast(r, true); return; }
      m.close();
      app.runDirectBattle(r);
    } }, '开战'), h('span', { class: 'dim' }, '结果不影响任何存档。')));
  };

  const renderStory = () => {
    const facs = Object.keys(STORY_OF).map(Number);
    const chapters = listChapters(sf);
    if (!chapters.some((c) => c.id === chap)) chap = chapters[0]?.id ?? '';
    body.appendChild(h('div', { class: 'col' },
      h('div', { class: 'row' }, h('label', {}, '势力 ', h('select', { id: 'd-sfac', onchange: (e: Event) => { sf = Number((e.target as HTMLSelectElement).value); chap = ''; render(); } },
        ...facs.map((f) => h('option', { value: f, selected: f === sf }, `${FACTIONS[f]!.name}《${STORY_OF[f]!.name}》`)))),
      h('label', {}, '章节 ', h('select', { id: 'd-chap', onchange: (e: Event) => { chap = (e.target as HTMLSelectElement).value; } }, ...chapters.map((c) => h('option', { value: c.id, selected: c.id === chap }, c.label))))),
      h('div', { class: 'dim' }, '会新建一局临时的体验局，自动铺好此前各章的分支前提；不会写入正式存档，也不会自动存档。'),
      h('div', { class: 'row' }, h('button', { class: 'primary', id: 'd-go-story', onclick: () => {
        const s = createStoryGame(sf, chap);
        if (typeof s === 'string') { app.toast(s, true); return; }
        m.close();
        app.loadState(s);
      } }, '进入剧情'))));
  };

  const render = () => {
    clear(body);
    body.appendChild(h('div', { class: 'tabs' },
      h('button', { class: tab === 'battle' ? 'active' : '', 'data-dtab': 'battle', onclick: () => { tab = 'battle'; render(); } }, '直接开战'),
      h('button', { class: tab === 'story' ? 'active' : '', 'data-dtab': 'story', onclick: () => { tab = 'story'; render(); } }, '直接进剧情')));
    if (tab === 'battle') renderBattle(); else renderStory();
  };
  render();
}

/** 体验模式面板：各项开关（逐项可调）；非体验局则提供“另存为体验存档”入口 */
export function openSandboxPanel(app: App): void {
  const s = app.state;
  const sb = sandboxOf(s);
  const body = h('div', { class: 'col', id: 'sbx-panel' });
  const m = modal(app.root, '体验模式', body, { width: 560, id: 'sandbox', buttons: h('div', { class: 'row' }, h('button', { id: 'btn-sbx-direct', onclick: () => { m.close(); app.openDirect(); } }, '直接体验…'), h('button', { class: 'primary', onclick: () => m.close() }, '关闭')) });
  if (!sb) {
    body.append(h('div', { style: { lineHeight: '1.7' } }, '体验模式会放宽各项限制（资源无限、行动不限、设施立即建成、行军加速、战斗技力无限等），每项可单独开关。'),
      h('div', { class: 'dim' }, '开启时，当前局面会复制为一份新的“体验存档”，原存档与当前正式进度都不会被改动。体验存档的结局不计入正式记录。'),
      h('button', { class: 'primary', id: 'btn-sbx-enable', onclick: () => { m.close(); app.enableSandbox(); } }, '开启体验模式（另存为体验存档）'));
    return;
  }
  const act = (f: () => { ok: boolean; msg: string }) => () => { const r = f(); app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); m.close(); openSandboxPanel(app); };
  body.append(h('div', { class: 'card col', id: 'sbx-oneclick' }, h('b', {}, '一键便利（只在体验模式可用，不占行动次数）'),
    h('div', { class: 'row', style: { flexWrap: 'wrap' } },
      h('button', { id: 'btn-maxlv-all', disabled: !anyBelowMax(s), onclick: act(() => cmdMaxLevelAll(s)) }, anyBelowMax(s) ? '全国武将全部满级' : '全国武将已全部满级'),
      h('button', { id: 'btn-fill-troops', onclick: act(() => cmdFillTroops(s)) }, '全国兵力补满'),
      h('button', { id: 'btn-fill-loyalty', onclick: act(() => cmdFillLoyalty(s)) }, '全国忠诚补满'))));
  body.append(h('div', { class: 'dim' }, sb.temp ? '这是一局临时的体验局（直接进剧情），不会自动存档。' : '体验局只能存入“体验存档位”，不会覆盖正式存档。'));
  for (const [key, label, hint] of SANDBOX_LABELS) {
    body.append(h('label', { class: 'row', style: { cursor: 'pointer' } }, h('input', { type: 'checkbox', id: 'sbx-' + key, checked: key === 'autoMax' ? sb.autoMax !== false : !!sb[key], onchange: (e: Event) => { sb[key] = (e.target as HTMLInputElement).checked; app.refresh(); } }),
      h('div', {}, h('div', {}, label), h('div', { class: 'dim', style: { fontSize: '12px' } }, hint))));
  }
}

/** 开局页用的开关组：返回元素与读取当前选择的函数 */
export function sandboxPicker(): { el: HTMLElement; get: () => SandboxOpts | undefined } {
  const opts = defaultSandbox();
  let on = false;
  const list = h('div', { class: 'col', style: { display: 'none', paddingLeft: '8px' }, id: 'sbx-list' },
    ...SANDBOX_LABELS.map(([key, label]) => h('label', { class: 'row', style: { cursor: 'pointer', fontSize: '13px' } },
      h('input', { type: 'checkbox', id: 'new-sbx-' + key, checked: !!opts[key], onchange: (e: Event) => { opts[key] = (e.target as HTMLInputElement).checked; } }), label)));
  const el = h('div', { class: 'card col' },
    h('label', { class: 'row', style: { cursor: 'pointer' } }, h('input', { type: 'checkbox', id: 'new-sbx', onchange: (e: Event) => { on = (e.target as HTMLInputElement).checked; list.style.display = on ? 'flex' : 'none'; } }), h('b', {}, '体验模式'), h('span', { class: 'dim', style: { fontSize: '12px' } }, '资源无限等，结局不计入记录')),
    list);
  return { el, get: () => (on ? { ...opts, on: true } : undefined) };
}
