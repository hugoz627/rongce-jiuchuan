/** 城池内政、武将、出征等对话框。 */
import { AppApi } from './appapi';
import { bar, clear, fmt, h, modal, ModalHandle } from './dom';
import { portrait } from './portrait';
import { CITY_MODES, CityMode, CityState, GeneralState } from '../core/types';
import {
  captivesIn, cityCap, cityDef, cityDistance, ownerCities, effMaxHp, effMaxMp, effWu, effZhi, expNeed, freeGeneralsIn, generalsInCity, itemBonus, troopCap, unitAvailable,
} from '../core/world';
import {
  cmdAssign, cmdBuild, cmdCaptive, cmdDevelop, cmdTax, cmdRelief, cmdGovernor, cmdHire, cmdLearn, cmdRecruit, cmdReward, cmdSearch, cmdTrain, cmdTruce, CmdResult,
  cityHarvest, cityIncome, cityUpkeep, cityBesieged, COST, cmdBatch, cmdSetFloor, cmdSetMode, BATCH_LABELS, BatchKind,
} from '../core/economy';
import { calcCityLoss, cityShare } from '../core/treasury';
import { dispatchArmy, planPath, armySpeed, cmdTransport, transportPath, convoyDays, pathRisk, remainingDays } from '../core/campaign';
import { CITY_BUDGET_CAP, PAYROLL_MONTHS, payrollFloor } from '../core/ai';
import { canLearn, MAX_LEVEL, MAX_SKILLS, skillLearnCost, formationAvailable } from '../core/generals';
import { equipItem, unequipItem } from '../core/world';
import { UNITS } from '../data/units';
import { FORMATIONS } from '../data/formations';
import { SKILLS } from '../data/skills';
import { ITEMS } from '../data/items';
import { FACTIONS } from '../data/factions';
import { CITIES, NEIGHBORS, roadLength } from '../data/map';
import { GENERALS } from '../data/generals';
import { TRAIT_DESC, loreOf, RelKind } from '../data/lore';
import { ambitionProgress } from '../core/lore';
import { resTxt } from './sbx';
import { infRes, instantBuild, sandboxOf } from '../core/sandbox';
import { anyBelowMax, cmdMaxLevel, cmdMaxLevelAll } from '../core/cheats';

const facName = { barracks: '兵营', stable: '马厩', forge: '工坊', academy: '书院' } as const;
const facDesc = {
  barracks: '1级：枪/盾/弓；2级：斧卒；提升基础兵营规模。',
  stable: '1级：轻骑；2级：玄铠重骑（需将领Lv8）。',
  forge: '1级：穿云弩；2级：崩城器械（需将领Lv5）。',
  academy: '1级：焚天术士（需将领Lv6），并提升学宫事件收益。',
} as const;

function res(app: AppApi, r: CmdResult, rerender: () => void): void {
  app.toast(r.msg, !r.ok);
  app.sfx(r.ok ? 'ok' : 'err');
  app.refresh();
  rerender();
}

function statLine(label: string, v: number, max = 100): HTMLElement {
  return h('div', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'dim', style: { width: '34px' } }, label), h('div', { class: 'grow' }, bar(v / max)), h('span', { style: { width: '34px', textAlign: 'right' } }, String(Math.round(v))));
}

function genChip(app: AppApi, g: GeneralState, extra?: string): HTMLElement {
  const f = g.faction >= 0 ? FACTIONS[g.faction]!.color : '#666';
  return h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => app.openGeneral(g.id) },
    portrait(g.id, 40, f),
    h('div', {}, h('div', {}, g.name, h('span', { class: 'dim' }, ` Lv${g.lv}`)), h('div', { class: 'dim', style: { fontSize: '12px' } }, extra ?? `武${effWu(app.state, g)} 智${effZhi(app.state, g)} 忠${Math.round(g.loyalty)}`)));
}

// ================= 城池内政 =================
const TABS = ['概览', '内政', '武将', '运输', '出征/调动', '设施', '人才与外交', '委任'] as const;
type Tab = (typeof TABS)[number];

export function openCityPanel(app: AppApi, cityId: number, tab: string = '概览'): ModalHandle {
  let cur: Tab = (TABS as readonly string[]).includes(tab) ? (tab as Tab) : '概览';
  let cmd = 'farm';
  const body = h('div', {});
  const tabs = h('div', { class: 'tabs' });
  const msg = h('div', { class: 'dim', style: { minHeight: '20px', marginBottom: '6px' }, id: 'city-msg' });
  const m = modal(app.root, `${cityDef(cityId).name} · 城池`, h('div', {}, tabs, msg, body), { width: 960, id: 'city', buttons: h('button', { onclick: () => m.close() }, '关闭') });
  const render = () => {
    const s = app.state;
    const city = s.cities[cityId]!;
    clear(tabs);
    for (const t of TABS) tabs.appendChild(h('button', { class: (cur === t ? 'active' : '') + (t === '运输' ? ' hl' : ''), 'data-tab': t, onclick: () => { cur = t; render(); } }, t));
    clear(body);
    const own = city.owner === s.player;
    if (!own) { body.appendChild(h('div', { class: 'bad' }, '这不是你的城池。')); return; }
    if (cur === '概览') body.appendChild(overview(app, city, render, (t) => { cur = t; render(); }));
    else if (cur === '内政') body.appendChild(domestic(app, city, cmd, (c) => { cmd = c; render(); }, msg, render));
    else if (cur === '武将') body.appendChild(generalsTab(app, city, render));
    else if (cur === '运输') body.appendChild(transportTab(app, city, render));
    else if (cur === '委任') body.appendChild(delegateTab(app, city, render));
    else if (cur === '出征/调动') body.appendChild(expeditionForm(app, city.id, undefined, render, () => {}));
    else if (cur === '设施') body.appendChild(facilitiesTab(app, city, render));
    else body.appendChild(talentTab(app, city, render, msg));
  };
  const origRefresh = app.refresh;
  void origRefresh;
  render();
  (m as any).rerender = render;
  return m;
}

function overview(app: AppApi, city: CityState, render: () => void, goTab: (t: Tab) => void): HTMLElement {
  const s = app.state;
  const def = cityDef(city.id);
  const cap = cityCap(def.size);
  const gens = generalsInCity(s, city.id, city.owner);
  const income = cityIncome(s, city);
  const up = cityUpkeep(s, city);
  const harvest = cityHarvest(city, s.month);
  const gov = s.generals[city.governor];
  const select = h('select', { id: 'gov-select', onchange: (e: Event) => { const v = Number((e.target as HTMLSelectElement).value); const r = cmdGovernor(s, city.id, v); res(app, r, render); } },
    h('option', { value: -1 }, '（无）'), ...gens.map((g) => h('option', { value: g.id, selected: g.id === city.governor }, g.name))) as HTMLSelectElement;
  const total = gens.reduce((a, g) => a + g.troops, 0);
  const nat = nationLine(s, city.owner);
  return h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '16px' } },
    h('div', { class: 'col grow' },
      h('div', { class: 'row card' }, h('div', { class: 'grow dim', id: 'ov-nation' }, nat), h('button', { class: 'primary', id: 'btn-open-transport', title: '把粮草、预备兵运到别的己方城池，无需派武将', onclick: () => goTab('运输') }, '运输')),
      h('div', { class: 'card col' },
        h('div', {}, h('span', { class: 'fdot', style: { background: FACTIONS[city.owner]!.color } }), h('b', {}, FACTIONS[city.owner]!.name), h('span', { class: 'dim' }, `  ${def.region} · ${def.size === 'L' ? '大城' : def.size === 'M' ? '中城' : '小城'} · ${{ plain: '平原', forest: '林地', hill: '山地', river: '水畔' }[def.terrain]}`)),
        statLine('农业', city.farm, cap), statLine('商业', city.commerce, cap), statLine('城防', city.wall, cap), statLine('民忠', city.loyalty)),
      h('div', { class: 'card' }, h('div', { class: 'kv' },
        h('span', { class: 'k' }, '国库（全国通用）'), h('span', { class: 'gold', id: 'ov-treasury' }, resTxt(s, city.owner, s.factions[city.owner]!.treasury)),
        h('span', { class: 'k' }, '粮草'), h('span', { class: 'gold' }, resTxt(s, city.owner, city.food)),
        h('span', { class: 'k' }, '人口'), h('span', {}, fmt(city.pop)),
        h('span', { class: 'k' }, '预备兵'), h('span', {}, resTxt(s, city.owner, city.reserve)),
        h('span', { class: 'k' }, '驻军'), h('span', {}, `${gens.length} 将 / ${fmt(total)} 兵`),
        h('span', { class: 'k' }, '本城月上缴'), h('span', { class: 'good' }, cityBesieged(s, city) ? '0（围城中，本月不上缴）' : `+${fmt(income)} 金`),
        h('span', { class: 'k' }, '本城月军饷'), h('span', { class: 'bad' }, infRes(s, city.owner) ? '免（体验模式）' : `-${fmt(up.gold)} 金 / -${fmt(up.food)} 粮`),
        h('span', { class: 'k' }, '国库份额'), h('span', { id: 'ov-share' }, `${(cityShare(s, city.id) * 100).toFixed(1)}%  若失守约损失 ${fmt(calcCityLoss(s, city.id).loss)} 金${calcCityLoss(s, city.id).capital ? '（含首府加损）' : ''}`),
        h('span', { class: 'k' }, '下次收获'), h('span', {}, s.month <= 6 ? `6月：+${fmt(Math.round(city.farm * 4 * (0.6 + city.loyalty / 250)))} 粮` : `10月：+${fmt(Math.round(city.farm * 8 * (0.6 + city.loyalty / 250)))} 粮`),
        h('span', { class: 'k' }, '本月（预估）'), h('span', {}, harvest ? `收获 +${fmt(harvest)} 粮` : '—')))),
    h('div', { class: 'col', style: { width: '300px' } },
      h('div', { class: 'card col' }, h('div', { class: 'dim' }, '太守'), h('div', { class: 'row' }, gov ? portrait(gov.id, 48) : null, select),
        h('div', { class: 'row' }, h('span', { class: 'dim' }, '管理方式：'), h('b', { id: 'ov-mode' }, CITY_MODES.find((m) => m[0] === city.mode)![1]), h('button', { class: 'small', onclick: () => goTab('委任') }, '更改'))),
      h('div', { class: 'card' }, h('div', { class: 'dim' }, '设施'), h('div', { class: 'kv' }, ...(['barracks', 'stable', 'forge', 'academy'] as const).flatMap((k) => [h('span', { class: 'k' }, facName[k]), h('span', {}, `Lv${city.fac[k]}`)])), city.building ? h('div', { class: 'gold' }, `建设中：${facName[city.building.kind]}（剩 ${city.building.months} 月）`) : null),
      h('div', { class: 'card' }, h('div', { class: 'dim' }, '相邻'), h('div', { style: { lineHeight: '1.7' } }, ...neighborInfo(app, city.id)))));
}

function neighborInfo(app: AppApi, id: number): HTMLElement[] {
  const s = app.state;
  return NEIGHBORS[id]!.map((n) => {
    const c = s.cities[n]!;
    return h('div', {}, h('span', { class: 'fdot', style: { background: FACTIONS[c.owner]!.color } }), CITIES[n]!.name, h('span', { class: 'dim' }, ` ${FACTIONS[c.owner]!.name}${c.owner === s.player ? '（我方）' : ''}`));
  });
}

const COMMANDS: Array<[string, string, string]> = [
  ['farm', '开发农业', `耗国库 ${COST.develop} 金，提升农业（影响收获与人口上限）`],
  ['commerce', '开发商业', `耗国库 ${COST.develop} 金，提升商业（影响月收入）`],
  ['wall', '修筑城防', `耗国库 ${COST.wall} 金，提升城防（守城时城门更坚固、箭塔更多）`],
  ['relief', '安民', `耗国库 ${COST.reliefGold} 金、本城粮 ${COST.reliefFood}，提升民忠（影响收入、收获与人口）`],
  ['tax', '征税', '立刻向国库征收一笔钱，代价是民忠下降（民忠低于35不可用）'],
  ['recruit', '征兵', '耗国库金钱与本城粮草，消耗人口，增加预备兵'],
  ['search', '搜索人才', `耗国库 ${COST.search} 金，可能发现在野武将、宝物或钱财`],
  ['train', '练兵', '耗粮 100，武将获得大量经验'],
];

function domestic(app: AppApi, city: CityState, cmd: string, setCmd: (c: string) => void, msg: HTMLElement, render: () => void): HTMLElement {
  const s = app.state;
  const gens = generalsInCity(s, city.id, city.owner);
  const run = (g: GeneralState) => {
    let r: CmdResult;
    if (cmd === 'farm' || cmd === 'commerce' || cmd === 'wall') r = cmdDevelop(s, city.id, g.id, cmd);
    else if (cmd === 'recruit') r = cmdRecruit(s, city.id, g.id);
    else if (cmd === 'relief') r = cmdRelief(s, city.id, g.id);
    else if (cmd === 'tax') r = cmdTax(s, city.id, g.id);
    else if (cmd === 'search') r = cmdSearch(s, city.id, g.id);
    else r = cmdTrain(s, city.id, g.id);
    msg.textContent = r.msg;
    msg.className = r.ok ? 'good' : 'bad';
    app.toast(r.msg, !r.ok);
    app.sfx(r.ok ? 'ok' : 'err');
    app.refresh();
    render();
    msg.textContent = r.msg;
  };
  const desc = COMMANDS.find((c) => c[0] === cmd)![2];
  const idleN = gens.filter((g) => !g.acted).length;
  const batch = (k: BatchKind) => { const r = cmdBatch(s, city.id, k); msg.textContent = r.msg; msg.className = r.ok ? 'good' : 'bad'; app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); render(); msg.textContent = r.msg; };
  return h('div', { class: 'col' },
    sandboxOf(s) ? h('div', { class: 'row card', id: 'sbx-city-row' }, h('b', {}, '体验模式：'), h('button', { id: 'btn-maxlv-city', disabled: !anyBelowMax(s, city.id), title: '本城（不含行军途中）的我方武将直接升到等级上限', onclick: () => { const r = cmdMaxLevelAll(s, city.id); app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); render(); } }, anyBelowMax(s, city.id) ? '本城武将全部满级' : '本城武将已全部满级')) : null,
    h('div', { class: 'row card', id: 'batch-row', style: { flexWrap: 'wrap' } }, h('b', {}, `本城空闲武将（${idleN}）全部执行：`),
      ...(['farm', 'commerce', 'wall', 'recruit', 'train', 'relief'] as BatchKind[]).map((k) => h('button', { class: 'small', 'data-batch': k, disabled: idleN === 0, onclick: () => batch(k) }, BATCH_LABELS[k]))),
    h('div', { class: 'row', style: { flexWrap: 'wrap' } }, ...COMMANDS.map(([k, name]) => h('button', { class: cmd === k ? 'active' : '', 'data-cmd': k, onclick: () => setCmd(k) }, name))),
    h('div', { class: 'dim' }, desc),
    h('table', { class: 't' },
      h('tr', {}, h('th', {}, '武将'), h('th', {}, '武'), h('th', {}, '智'), h('th', {}, '状态'), h('th', {}, '')),
      ...gens.map((g) => h('tr', {},
        h('td', {}, genChip(app, g, `${UNITS[g.unit]!.name} ${g.troops}`)),
        h('td', {}, String(effWu(s, g))), h('td', {}, String(effZhi(s, g))),
        h('td', {}, g.acted ? h('span', { class: 'dim' }, '本月已行动') : h('span', { class: 'good' }, '待命')),
        h('td', {}, h('button', { class: 'primary small', 'data-run': g.id, disabled: g.acted, onclick: () => run(g) }, '派遣'))))),
    gens.length === 0 ? h('div', { class: 'dim' }, '城中没有武将。') : null);
}

function generalsTab(app: AppApi, city: CityState, render: () => void): HTMLElement {
  const s = app.state;
  const gens = generalsInCity(s, city.id, city.owner);
  const fillAll = () => {
    let n = 0;
    for (const g of gens) {
      const cap = troopCap(s, g);
      if (g.troops < cap && (city.reserve > 0 || infRes(s, city.owner))) {
        const unit = g.troops === 0 ? (unitAvailable(s, city, g, GENERALS[g.id]!.unit) ? GENERALS[g.id]!.unit : 0) : g.unit;
        const r = cmdAssign(s, city.id, g.id, unit, cap, g.formation);
        if (r.ok) n++;
      }
    }
    app.toast(n ? `已为 ${n} 名武将补兵。` : '无需补兵或预备兵不足。');
    app.refresh();
    render();
  };
  return h('div', { class: 'col' },
    h('div', { class: 'row' }, h('span', {}, `预备兵：${resTxt(app.state, city.owner, city.reserve)}`), h('button', { id: 'btn-fill', onclick: fillAll }, '一键补满兵力'), h('span', { class: 'dim' }, '点击武将可查看详情、更换兵种/阵形/装备、学习武将技。')),
    h('table', { class: 't' },
      h('tr', {}, h('th', {}, '武将'), h('th', {}, '体力'), h('th', {}, '技力'), h('th', {}, '忠诚'), h('th', {}, '兵种/兵力'), h('th', {}, '阵形'), h('th', {}, '')),
      ...gens.map((g) => h('tr', {},
        h('td', {}, genChip(app, g, `武${effWu(s, g)} 智${effZhi(s, g)}${city.governor === g.id ? ' · 太守' : ''}`)),
        h('td', {}, String(effMaxHp(s, g))), h('td', {}, String(effMaxMp(s, g))), h('td', {}, String(Math.round(g.loyalty))),
        h('td', {}, `${UNITS[g.unit]!.name} ${fmt(g.troops)}/${fmt(troopCap(s, g))}`), h('td', {}, FORMATIONS[g.formation]!.name),
        h('td', {}, h('button', { class: 'small', onclick: () => app.openGeneral(g.id) }, '详情'))))));
}

function facilitiesTab(app: AppApi, city: CityState, render: () => void): HTMLElement {
  const s = app.state;
  void s;
  const size = cityDef(city.id).size;
  const rows = (['barracks', 'stable', 'forge', 'academy'] as const).map((k) => {
    const lv = city.fac[k];
    const max = size === 'S' ? 2 : 3;
    const cost = COST.buildBase * (lv + 1);
    return h('tr', {},
      h('td', {}, h('b', {}, facName[k])), h('td', {}, '★'.repeat(lv) + '☆'.repeat(3 - lv)), h('td', { class: 'dim' }, facDesc[k]),
      h('td', {}, lv >= max ? h('span', { class: 'dim' }, lv >= 3 ? '已满级' : '小城上限') : h('button', { class: 'small', 'data-build': k, disabled: !!city.building, onclick: () => res(app, cmdBuild(app.state, city.id, k), render) }, instantBuild(s, city.owner) ? '升级（立即）' : `升级（${cost}金·3月）`)));
  });
  const gens = generalsInCity(app.state, city.id, city.owner);
  void gens;
  return h('div', { class: 'col' },
    city.building ? h('div', { class: 'gold' }, `正在建设：${facName[city.building.kind]}，还需 ${city.building.months} 个月。`) : null,
    h('table', { class: 't' }, h('tr', {}, h('th', {}, '设施'), h('th', {}, '等级'), h('th', {}, '作用'), h('th', {}, '')), ...rows),
    h('h3', {}, '本城可编成兵种'),
    h('div', { class: 'row', style: { flexWrap: 'wrap' } }, ...UNITS.map((u) => {
      const ok = city.fac.barracks >= (u.req.barracks ?? 0) && city.fac.stable >= (u.req.stable ?? 0) && city.fac.forge >= (u.req.forge ?? 0) && city.fac.academy >= (u.req.academy ?? 0);
      return h('span', { class: 'tag', style: { color: ok ? '#9ee0b0' : '#7a7a80', borderColor: ok ? '#4a8a60' : '#444' }, title: u.desc }, `${u.glyph} ${u.name}${u.req.lv ? `（将领Lv${u.req.lv}）` : ''}${ok ? '' : ' 🔒'}`);
    })));
}

function talentTab(app: AppApi, city: CityState, render: () => void, msg: HTMLElement): HTMLElement {
  const s = app.state;
  const gens = generalsInCity(s, city.id, city.owner);
  const idle = gens.filter((g) => !g.acted);
  const caps = captivesIn(s, city.id).filter((c) => c.captor === city.owner);
  const free = freeGeneralsIn(s, city.id);
  const stash = s.factions[city.owner]!.stash;
  const execSel = h('select', { id: 'hire-exec' }, ...idle.map((g) => h('option', { value: g.id }, `${g.name}（智${effZhi(s, g)}）`))) as HTMLSelectElement;
  const rewardSel = h('select', { id: 'reward-target' }, ...gens.map((g) => h('option', { value: g.id }, `${g.name}（忠${Math.round(g.loyalty)}）`))) as HTMLSelectElement;
  const others = s.factions.filter((f) => f.alive && f.id !== s.player);
  const dipSel = h('select', { id: 'dip-target' }, ...others.map((f) => h('option', { value: f.id }, FACTIONS[f.id]!.name))) as HTMLSelectElement;
  const doRes = (r: CmdResult) => { msg.textContent = r.msg; res(app, r, render); msg.textContent = r.msg; };
  return h('div', { class: 'col' },
    h('h3', {}, `俘虏（${caps.length}）`),
    caps.length === 0 ? h('div', { class: 'dim' }, '暂无俘虏。') : h('table', { class: 't' }, ...caps.map((c) => h('tr', {},
      h('td', {}, genChip(app, c, `原属${c.faction >= 0 ? FACTIONS[c.faction]!.name : '在野'} · 忠${Math.round(c.loyalty)}`)),
      h('td', {}, h('div', { class: 'row' },
        h('button', { class: 'small primary', 'data-cap': 'recruit', onclick: () => doRes(cmdCaptive(s, city.id, c.id, 'recruit')) }, '招降'),
        h('button', { class: 'small', 'data-cap': 'release', onclick: () => doRes(cmdCaptive(s, city.id, c.id, 'release')) }, '释放'),
        h('button', { class: 'small danger', 'data-cap': 'execute', onclick: () => doRes(cmdCaptive(s, city.id, c.id, 'execute')) }, '处决')))))),
    h('h3', {}, `在野人才（${free.length}）`),
    free.length === 0 ? h('div', { class: 'dim' }, '本城暂无已发现的在野人才。可用“内政→搜索人才”寻找。') : h('div', { class: 'col' },
      h('div', { class: 'row' }, h('span', { class: 'dim' }, '执行武将：'), execSel, h('span', { class: 'dim' }, `（登用耗金 ${COST.recruitGeneral}）`)),
      ...free.map((f) => h('div', { class: 'row' }, h('div', { class: 'grow' }, genChip(app, f, `武${f.wu} 智${f.zhi}`)), h('button', { class: 'small primary', 'data-hire': f.id, disabled: idle.length === 0, onclick: () => doRes(cmdHire(s, city.id, Number(execSel.value), f.id)) }, '登用')))),
    h('h3', {}, '赏赐'),
    h('div', { class: 'row' }, rewardSel, h('button', { class: 'small', id: 'btn-reward-gold', onclick: () => doRes(cmdReward(s, city.id, Number(rewardSel.value), { gold: COST.reward })) }, `赏金 ${COST.reward}`),
      stash.length ? h('span', { class: 'dim' }, '库中宝物：') : h('span', { class: 'dim' }, '（宝物库为空）'),
      ...stash.map((it) => h('button', { class: 'small', title: ITEMS[it]!.desc, onclick: () => doRes(cmdReward(s, city.id, Number(rewardSel.value), { item: it })) }, ITEMS[it]!.name))),
    h('h3', {}, '外交'),
    h('div', { class: 'row' }, dipSel, h('button', { class: 'small', id: 'btn-truce', disabled: others.length === 0, onclick: () => doRes(cmdTruce(s, s.player, Number(dipSel.value), city.id)) }, `赠礼求和（${COST.truce}金）`), h('span', { class: 'dim' }, '成功则一年内互不攻伐。')));
}

/** 全国一行：城数、国库、月收入、月军饷 */
function nationLine(s: AppApi['state'], f: number): string {
  const cs = s.cities.filter((c) => c.owner === f);
  const inc = cs.reduce((a, c) => a + (cityBesieged(s, c) ? 0 : cityIncome(s, c)), 0);
  const up = cs.reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
  const free = infRes(s, f);
  return `全国 ${cs.length} 城  国库 ${resTxt(s, f, s.factions[f]!.treasury)}  月收入 +${fmt(inc)}  月军饷 ${free ? '免' : '-' + fmt(up)}  （${free ? '体验模式' : `每月约 ${inc - up >= 0 ? '+' : ''}${fmt(inc - up)}`}）`;
}

// ================= 运输（不派武将，路上有时间，可能被截获） =================
function transportTab(app: AppApi, city: CityState, render: () => void): HTMLElement {
  const s = app.state;
  const others = ownerCities(s, s.player).filter((c) => c.id !== city.id).sort((a, b) => cityDistance(a.id, city.id) - cityDistance(b.id, city.id));
  const inTransit = s.armies.filter((a) => a.kind === 'transport' && a.faction === s.player);
  const list = h('div', { class: 'col', id: 'convoy-list' }, h('b', {}, `在途的运输队（${inTransit.length}）`),
    ...(inTransit.length ? inTransit.map((a) => h('div', { class: 'row dim' }, `${cityDef(a.origin).name} → ${cityDef(a.path[a.path.length - 1]!).name}：粮 ${fmt(a.cargo.food)} · 兵 ${fmt(a.cargo.reserve)} · 约 ${remainingDays(a)} 日`)) : [h('div', { class: 'dim' }, '暂无。')]));
  if (!others.length) return h('div', { class: 'col' }, h('div', { class: 'dim' }, '你只有这一座城，没有可运输的目的地。'), list);
  const dest = h('select', { id: 'tp-dest', style: { minWidth: '260px' } }, ...others.map((c) => h('option', { value: c.id }, `${cityDef(c.id).name}（粮 ${resTxt(s, c.owner, c.food)} · 预备兵 ${resTxt(s, c.owner, c.reserve)}）`))) as HTMLSelectElement;
  const inp = (id: string, max: number) => h('input', { type: 'number', min: 0, max, value: 0, id, style: { width: '110px' }, oninput: () => update() }) as HTMLInputElement;
  const food = inp('tp-food', city.food);
  const reserve = inp('tp-reserve', city.reserve);
  const preview = h('div', { id: 'tp-preview', style: { lineHeight: '1.7' } });
  const update = () => {
    const to = Number(dest.value);
    const path = transportPath(s, s.player, city.id, to);
    preview.className = 'dim';
    preview.textContent = path ? `路线：${path.map((p) => CITIES[p]!.name).join(' → ')} ｜ 约 ${convoyDays(path)} 日${pathRisk(s, s.player, path) ? ' ｜ ⚠ 沿途靠近敌境：敌军在近旁时运输队可能被截获（粮草被夺、预备兵散失）' : ' ｜ 沿途安全'}` : '两城之间没有一条完全经过己方城池的道路，无法运输。';
  };
  dest.onchange = update;
  const quick = (el: HTMLInputElement, max: number) => h('span', { class: 'row', style: { gap: '3px' } }, ...([['¼', 0.25], ['½', 0.5], ['全部', 1]] as Array<[string, number]>).map(([l, k]) => h('button', { class: 'small', onclick: () => { el.value = String(Math.floor(max * k)); update(); } }, l)));
  const go = h('button', { class: 'primary', id: 'btn-transport-go', onclick: () => {
    const r = cmdTransport(s, city.id, Number(dest.value), { food: Number(food.value) || 0, reserve: Number(reserve.value) || 0 });
    app.toast(r.msg, !r.ok);
    app.sfx(r.ok ? 'move' : 'err');
    app.refresh();
    if (r.ok) render();
  } }, '启程');
  update();
  return h('div', { class: 'col' },
    h('div', { class: 'dim', style: { lineHeight: '1.7' } }, '运输只需选目的城和数量，不必派武将。金钱已是全国通用的国库，不用运；这里运的是粮草与预备兵。路上要走几日，敌军靠近时可能被截获。'),
    h('div', { class: 'row' }, h('span', {}, '目的城池：'), dest),
    h('div', { class: 'row' }, h('span', {}, '粮草'), food, quick(food, city.food), h('span', { class: 'dim' }, `（本城 ${resTxt(s, city.owner, city.food)}）`)),
    h('div', { class: 'row' }, h('span', {}, '预备兵'), reserve, quick(reserve, city.reserve), h('span', { class: 'dim' }, `（本城 ${resTxt(s, city.owner, city.reserve)}）`)),
    preview, h('div', { class: 'row' }, go), h('hr', { style: { width: '100%', borderColor: '#333' } }), list);
}

// ================= 委任（太守） =================
function delegateTab(app: AppApi, city: CityState, render: () => void): HTMLElement {
  const s = app.state;
  const fs = s.factions[s.player]!;
  const mine = ownerCities(s, s.player);
  const set = (id: number, m: CityMode) => res(app, cmdSetMode(s, id, m), render);
  const floorInp = h('input', { type: 'number', min: 0, step: 100, value: fs.floor, id: 'dg-floor', style: { width: '110px' } }) as HTMLInputElement;
  const allSel = h('select', { id: 'dg-all' }, ...CITY_MODES.map(([k, n]) => h('option', { value: k, selected: k === city.mode }, n))) as HTMLSelectElement;
  return h('div', { class: 'col' },
    h('div', { class: 'dim', style: { lineHeight: '1.7' } }, '委任后，这座城在每月末让当月仍空闲的武将自动做事（征兵、编成、开发、修城、建设施、学技能、安民等），用的是与敌方势力相同的决策逻辑。你亲自下的命令优先（先下的命令占用武将，余下的才会自动执行）。'),
    h('div', { class: 'col card', id: 'dg-modes' }, h('b', {}, `${cityDef(city.id).name} 的管理方式`),
      ...CITY_MODES.map(([k, n, d]) => h('label', { class: 'row', style: { cursor: 'pointer' } }, h('input', { type: 'radio', name: 'dg-mode', value: k, 'data-mode': k, checked: city.mode === k, onchange: () => set(city.id, k) }), h('b', { style: { width: '80px' } }, n), h('span', { class: 'dim' }, d)))),
    h('div', { class: 'row card' }, h('span', { style: { whiteSpace: 'nowrap' } }, '把全部城池（共 ' + mine.length + ' 座）都设为：'), allSel, h('button', { id: 'dg-all-go', onclick: () => { for (const c of mine) cmdSetMode(s, c.id, allSel.value as CityMode); app.toast(`已把 ${mine.length} 座城都设为“${CITY_MODES.find((m) => m[0] === allSel.value)![1]}”。`); app.refresh(); render(); } }, '应用')),
    h('div', { class: 'col card' }, h('div', { class: 'row' }, h('span', { style: { whiteSpace: 'nowrap' } }, '国库保底金额：'), floorInp, h('button', { id: 'dg-floor-go', style: { whiteSpace: 'nowrap', flex: 'none' }, onclick: () => res(app, cmdSetFloor(s, Number(floorInp.value)), render) }, '保存')),
      h('div', { class: 'dim', style: { fontSize: '13px', lineHeight: '1.6' } }, `委任的城不会把国库花到这个数以下；系统另外自动保留至少 ${PAYROLL_MONTHS} 个月军饷（现为 ${fmt(payrollFloor(s, s.player))} 金），征兵前还会核算新增兵力的长期军饷，月结余不够就不征。单座城每月至多动用可花国库的 ${Math.round(CITY_BUDGET_CAP * 100)}%。`)));
}

// ================= 出征 / 调动 =================
export function expeditionForm(app: AppApi, fromId: number, presetTarget: number | undefined, rerender: () => void, onDone: () => void): HTMLElement {
  const s = app.state;
  const city = s.cities[fromId]!;
  const gens = generalsInCity(s, fromId, city.owner);
  const picked = new Set<number>();
  const targets = CITIES.filter((c) => c.id !== fromId).map((c) => ({ c, d: Math.hypot(c.x - CITIES[fromId]!.x, c.y - CITIES[fromId]!.y) })).sort((a, b) => a.d - b.d);
  const targetSel = h('select', { id: 'exp-target', style: { minWidth: '220px' } },
    ...targets.map(({ c }) => {
      const o = s.cities[c.id]!;
      return h('option', { value: c.id, selected: c.id === presetTarget }, `${c.name} — ${FACTIONS[o.owner]!.name}${o.owner === s.player ? '（我方·调动）' : '（出征）'}`);
    })) as HTMLSelectElement;
  const preview = h('div', { class: 'dim', id: 'exp-preview' });
  const cargoBox = h('div', { class: 'row' });
  const inp = (id: string, max: number) => h('input', { type: 'number', min: 0, max, value: 0, id, style: { width: '90px' } }) as HTMLInputElement;
  const food = inp('exp-food', city.food);
  const reserve = inp('exp-reserve', city.reserve);
  const list = h('div', { class: 'col' });
  const update = () => {
    const t = Number(targetSel.value);
    const own = s.cities[t]!.owner === s.player;
    clear(cargoBox);
    if (own) cargoBox.append(h('span', { class: 'dim' }, '随军附带（金钱已是全国通用的国库；只运粮、兵可直接用“运输”，不占武将）：'), '粮', food, '预备兵', reserve);
    const ids = [...picked];
    const path = planPath(s, s.player, fromId, t);
    const troops = ids.reduce((a, id) => a + s.generals[id]!.troops, 0);
    let days = 0;
    if (path) for (let i = 0; i + 1 < path.length; i++) days += roadLength(path[i]!, path[i + 1]!);
    const spd = ids.length ? armySpeed(s, { generals: ids } as any) : 14;
    preview.textContent = path ? `路线：${path.map((p) => CITIES[p]!.name).join(' → ')} ｜ 约 ${Math.ceil(days / spd)} 日 ｜ 兵力 ${fmt(troops)} ｜ 需口粮 ${fmt(Math.round(troops * 0.2))}` : '无路可达';
  };
  const renderList = () => {
    clear(list);
    for (const g of gens) {
      const cb = h('input', { type: 'checkbox', 'data-gen': g.id, checked: picked.has(g.id), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) { if (picked.size >= 7) { (e.target as HTMLInputElement).checked = false; app.toast('每支部队最多 7 名武将', true); return; } picked.add(g.id); } else picked.delete(g.id); update(); } });
      list.appendChild(h('label', { class: 'row card', style: { cursor: 'pointer' } }, cb, genChip(app, g, `${UNITS[g.unit]!.name} ${fmt(g.troops)}/${fmt(troopCap(s, g))} · 武${effWu(s, g)} 智${effZhi(s, g)}`)));
    }
    if (!gens.length) list.appendChild(h('div', { class: 'dim' }, '城中没有可出动的武将。'));
  };
  targetSel.onchange = update;
  const go = h('button', { class: 'primary', id: 'btn-dispatch', onclick: () => {
    const t = Number(targetSel.value);
    const r = dispatchArmy(s, fromId, [...picked], t, { food: Number(food.value) || 0, reserve: Number(reserve.value) || 0 });
    app.toast(r.msg, !r.ok);
    app.sfx(r.ok ? 'move' : 'err');
    if (r.ok) { app.refresh(); onDone(); rerender(); }
  } }, '出发');
  renderList();
  update();
  return h('div', { class: 'col' },
    h('div', { class: 'row' }, h('span', {}, '目标城池：'), targetSel, go),
    cargoBox, preview,
    h('div', { class: 'dim' }, '选择出动的武将（带兵越多越能战，但行军速度取决于最慢的兵种）：'),
    list);
}

export function openExpedition(app: AppApi, fromId: number, target?: number): ModalHandle {
  const m: ModalHandle = modal(app.root, `出兵 · 自${cityDef(fromId).name}`, expeditionForm(app, fromId, target, () => {}, () => m.close()), { width: 760, id: 'expedition', buttons: h('button', { onclick: () => m.close() }, '取消') });
  return m;
}

// ================= 武将详情 =================
const REL_NAME: Record<RelKind, string> = { kin: '亲族', mentor: '师徒', comrade: '同袍', feud: '旧怨' };
const REL_EFFECT: Record<RelKind, string> = { kin: '同阵：攻防各 +3%', mentor: '同阵：攻防各 +3%', comrade: '同阵：攻防各 +3%', feud: '同城：双方忠诚每月下降' };

function loreSection(app: AppApi, id: number): HTMLElement {
  const s = app.state;
  const g = s.generals[id]!;
  const lore = loreOf(id);
  const sk = lore.exclusiveSkill !== undefined ? SKILLS[lore.exclusiveSkill]! : null;
  const pr = ambitionProgress(s, g);
  const known = lore.relations.filter((r) => s.generals[r.with]!.status !== 'unborn'); // 尚未登场的人不提前透露
  return h('div', { class: 'col', id: 'lore-section' },
    h('div', { class: 'card', style: { lineHeight: '1.8', fontFamily: 'var(--serif)', fontSize: '15px' } }, lore.bio),
    h('div', { class: 'card col' }, h('b', {}, '性格'), h('div', { class: 'row', style: { flexWrap: 'wrap' } }, ...lore.traits.map((t) => h('span', { class: 'tag', title: TRAIT_DESC[t], style: { color: '#f0d68a', borderColor: '#8a7236' } }, t))), ...lore.traits.map((t) => h('div', { class: 'dim', style: { fontSize: '12px' } }, `${t}：${TRAIT_DESC[t]}`))),
    h('div', { class: 'card col' }, h('b', {}, '志向'), h('div', {}, lore.ambition.text), g.ambitionDone ? h('div', { class: 'good' }, `已达成${sk ? `，领悟专属技「${sk.name}」` : ''}`) : h('div', { class: 'row' }, h('div', { class: 'grow' }, bar(Math.min(1, pr.cur / pr.need))), h('span', { class: 'dim' }, `${pr.cur}/${pr.need}`)), sk && !g.ambitionDone ? h('div', { class: 'dim', style: { fontSize: '12px' } }, `达成后：忠诚 +20，解锁专属武将技「${sk.name}」——${sk.desc}`) : null),
    h('div', { class: 'card col' }, h('b', {}, '关系'), ...(known.length ? known.map((r) => { const o = s.generals[r.with]!; return h('div', { class: 'row', style: { cursor: 'pointer' }, onclick: () => app.openGeneral(r.with) }, portrait(r.with, 36), h('div', { class: 'grow' }, h('div', {}, o.name, h('span', { class: 'tag', style: { marginLeft: '6px', color: r.kind === 'feud' ? '#f0a49c' : '#9ee0b0' } }, r.role), h('span', { class: 'dim', style: { fontSize: '12px', marginLeft: '6px' } }, REL_NAME[r.kind])), h('div', { class: 'dim', style: { fontSize: '12px' } }, `${r.note}（${REL_EFFECT[r.kind]}）`))); }) : [h('div', { class: 'dim' }, '暂无已知的亲族、师徒、同袍或旧怨。')])),
    h('div', { class: 'card col' }, h('b', {}, '台词'), ...(['enter', 'sortie', 'skill', 'captured', 'fall'] as const).map((k) => h('div', { class: 'row', style: { fontSize: '13px' } }, h('span', { class: 'dim', style: { width: '44px' } }, { enter: '登场', sortie: '出战', skill: '施技', captured: '被俘', fall: '败亡' }[k]), h('span', { style: { fontFamily: 'var(--serif)' } }, `「${lore.lines[k]}」`)))));
}

export function openGeneralPanel(app: AppApi, id: number): ModalHandle {
  const body = h('div', {});
  let tab: 'attr' | 'lore' = 'attr';
  const g0 = app.state.generals[id]!;
  const m = modal(app.root, g0.name, body, { width: 860, id: 'general', buttons: h('button', { onclick: () => m.close() }, '关闭') });
  const render = () => {
    const s = app.state;
    const g = s.generals[id]!;
    clear(body);
    const city = s.cities[g.loc];
    const mine = g.faction === s.player && g.status === 'active';
    const canEdit = mine && !!city && city.owner === s.player && g.armyId < 0;
    const fac = g.faction >= 0 ? FACTIONS[g.faction] : null;
    const b = itemBonus(s, g);
    const left = h('div', { class: 'col', style: { width: '260px' } },
      h('div', { class: 'row' }, portrait(g.id, 156, fac?.color, true), h('div', { class: 'col', style: { gap: '4px' } },
        h('h2', {}, g.name), h('div', { class: 'dim' }, fac ? fac.name : g.status === 'free' ? '在野' : g.status === 'captive' ? '俘虏' : g.status === 'dead' ? '已故' : '未知'),
        h('div', {}, `Lv ${g.lv}`), h('div', { class: 'dim' }, `年龄 ${g.age}`))),
      h('div', { class: 'dim', style: { fontSize: '12px' } }, `经验 ${g.exp} / ${expNeed(g.lv)}`), bar(g.exp / expNeed(g.lv)),
      statLine('武力', effWu(s, g), 130), statLine('智力', effZhi(s, g), 130), statLine('体力', effMaxHp(s, g), 250), statLine('技力', effMaxMp(s, g), 250), statLine('忠诚', g.loyalty),
      b.wu || b.zhi ? h('div', { class: 'dim', style: { fontSize: '12px' } }, `装备加成：武+${b.wu} 智+${b.zhi} 体+${b.hp} 技+${b.mp}`) : null,
      h('div', { class: 'dim', style: { fontSize: '12px' } }, `击破 ${g.kills} 兵`));
    // 装备
    const slots = [['weapon', '武器'], ['mount', '坐骑'], ['treasure', '宝物']] as const;
    const stash = g.faction >= 0 ? s.factions[g.faction]!.stash : [];
    const eq = h('div', { class: 'card col' }, h('b', {}, '装备'), ...slots.map(([slot, label], i) => {
      const cur = g.items[i]!;
      const cand = stash.filter((it) => ITEMS[it]!.slot === slot);
      const sel = h('select', { 'data-slot': slot, onchange: (e: Event) => { const v = Number((e.target as HTMLSelectElement).value); if (v >= 0) { equipItem(s, g, v); app.toast(`已装备「${ITEMS[v]!.name}」`); app.refresh(); render(); } } },
        h('option', { value: -1 }, '更换…'), ...cand.map((it) => h('option', { value: it }, `${ITEMS[it]!.name}（${ITEMS[it]!.desc.slice(0, 10)}…）`))) as HTMLSelectElement;
      return h('div', { class: 'row' }, h('span', { class: 'dim', style: { width: '36px' } }, label),
        h('span', { class: 'grow', title: cur >= 0 ? ITEMS[cur]!.desc : '' }, cur >= 0 ? `${ITEMS[cur]!.name}${' ★'.repeat(ITEMS[cur]!.rarity)}` : h('span', { class: 'dim' }, '无')),
        canEdit ? sel : null, canEdit && cur >= 0 ? h('button', { class: 'small', onclick: () => { unequipItem(s, g, i); app.refresh(); render(); } }, '卸下') : null);
    }));
    // 技能
    const free = instantBuild(s, g.faction);
    const learnable = SKILLS.filter((sk) => !g.skills.includes(sk.id) && (free || (g.lv >= sk.req.lv - 2 && (!sk.req.wu || g.wu >= sk.req.wu - 8) && (!sk.req.zhi || g.zhi >= sk.req.zhi - 8))));
    const sk = h('div', { class: 'card col' }, h('b', {}, `武将技（${g.skills.length}/${MAX_SKILLS}）`),
      ...g.skills.map((sid) => { const d = SKILLS[sid]!; return h('div', { class: 'row' }, h('span', { class: 'tag', style: { color: d.color, borderColor: d.color } }, d.name), h('span', { class: 'dim', style: { fontSize: '12px' } }, `技力${d.cost} 冷却${d.cd}s｜${d.desc}`)); }),
      g.skills.length === 0 ? h('div', { class: 'dim' }, '尚未学会任何武将技') : null,
      canEdit && g.skills.length < MAX_SKILLS ? h('details', {}, h('summary', { class: 'dim', style: { cursor: 'pointer' } }, '传授新技（耗金，需满足条件）'),
        ...learnable.slice(0, free ? 40 : 14).map((d) => { const c = canLearn(g, d.id, free); return h('div', { class: 'row', style: { marginTop: '3px' } }, h('span', { style: { width: '110px', color: d.color } }, d.name), h('span', { class: 'dim grow', style: { fontSize: '12px' } }, c.ok ? d.desc : c.why), h('button', { class: 'small', 'data-learn': d.id, disabled: !c.ok, onclick: () => res(app, cmdLearn(s, g.id, d.id), render) }, free ? '习得（免费）' : `习得 ${skillLearnCost(d.id)}金`)); })) : null);
    // 编成
    let unitSel: HTMLSelectElement | null = null;
    let formSel: HTMLSelectElement | null = null;
    let troopInp: HTMLInputElement | null = null;
    let army: HTMLElement | null = null;
    if (canEdit && city) {
      const cap = troopCap(s, g);
      unitSel = h('select', { id: 'asg-unit' }, ...UNITS.map((u) => h('option', { value: u.id, selected: u.id === g.unit, disabled: !unitAvailable(s, city, g, u.id) }, `${u.name}${unitAvailable(s, city, g, u.id) ? '' : '（未解锁）'}`))) as HTMLSelectElement;
      formSel = h('select', { id: 'asg-form' }, ...FORMATIONS.map((f) => h('option', { value: f.id, selected: f.id === g.formation, disabled: !formationAvailable(g, f.id) }, `${f.name}${formationAvailable(g, f.id) ? '' : '（未解锁）'}`))) as HTMLSelectElement;
      troopInp = h('input', { type: 'number', id: 'asg-troops', min: 0, max: cap, step: 50, value: g.troops, style: { width: '90px' } }) as HTMLInputElement;
      army = h('div', { class: 'card col' }, h('b', {}, '编成'),
        h('div', { class: 'row' }, '兵种', unitSel, '阵形', formSel),
        h('div', { class: 'row' }, '兵力（上限 ' + fmt(cap) + '）', troopInp, h('span', { class: 'dim' }, `城中预备 ${resTxt(app.state, city.owner, city.reserve)}`)),
        h('div', { class: 'row' }, h('button', { class: 'primary', id: 'btn-assign', onclick: () => res(app, cmdAssign(s, city.id, g.id, Number(unitSel!.value), Number(troopInp!.value), Number(formSel!.value)), render) }, '确定编成'),
          h('button', { onclick: () => { troopInp!.value = String(cap); } }, '填满')));
    }
    const u = UNITS[g.unit]!;
    const info = h('div', { class: 'card' }, h('div', { class: 'dim' }, `当前：${u.name} ${fmt(g.troops)} 人 · ${FORMATIONS[g.formation]!.name}`), h('div', { class: 'dim', style: { fontSize: '12px' } }, `克制：${u.counters.map((c) => UNITS[c]!.name).join('、')} 被克：${UNITS.filter((x) => x.counters.includes(u.id)).map((x) => x.name).join('、')}`));
    const maxBtn = sandboxOf(s) && mine ? h('button', { class: 'primary', id: 'btn-maxlv', disabled: g.lv >= MAX_LEVEL, title: g.lv >= MAX_LEVEL ? '已是满级' : '直接升到等级上限（体验模式）', onclick: () => res(app, cmdMaxLevel(s, g.id), render) }, g.lv >= MAX_LEVEL ? '已满级' : '一键满级') : null;
    const actions = (canEdit && city) || maxBtn ? h('div', { class: 'row' }, maxBtn,
      ...(canEdit && city ? [
      h('button', { onclick: () => res(app, cmdGovernor(s, city!.id, g.id), render) }, '任命为太守'),
      h('button', { onclick: () => res(app, cmdReward(s, city!.id, g.id, { gold: COST.reward }), render) }, `赏金 ${COST.reward}`)] : [])) : null;
    const tabBar = h('div', { class: 'tabs' }, h('button', { class: tab === 'attr' ? 'active' : '', 'data-gtab': 'attr', onclick: () => { tab = 'attr'; render(); } }, '属性与编成'), h('button', { class: tab === 'lore' ? 'active' : '', 'data-gtab': 'lore', onclick: () => { tab = 'lore'; render(); } }, '生平与关系'));
    body.appendChild(h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '16px' } }, left, h('div', { class: 'col grow' }, tabBar, tab === 'attr' ? [info, army, eq, sk, actions] : loreSection(app, id))));
  };
  render();
  return m;
}

// ================= 武将总览 / 势力一览 =================
export function openGeneralList(app: AppApi): ModalHandle {
  const s = app.state;
  let sortKey: 'lv' | 'wu' | 'zhi' | 'troops' | 'loyalty' = 'lv';
  const body = h('div', {});
  const m = modal(app.root, '武将总览', body, { width: 920, id: 'genlist', buttons: h('button', { onclick: () => m.close() }, '关闭') });
  const render = () => {
    clear(body);
    if (sandboxOf(s)) body.appendChild(h('div', { class: 'row card', id: 'sbx-list-row' }, h('b', {}, '体验模式：'), h('button', { id: 'btn-maxlv-all-list', disabled: !anyBelowMax(s), onclick: () => { const r = cmdMaxLevelAll(s); app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); render(); } }, anyBelowMax(s) ? '全国武将全部满级' : '全国武将已全部满级')));
    const gens = s.generals.filter((g) => g.status === 'active' && g.faction === s.player).sort((a, b) => (sortKey === 'wu' ? effWu(s, b) - effWu(s, a) : sortKey === 'zhi' ? effZhi(s, b) - effZhi(s, a) : (b as any)[sortKey] - (a as any)[sortKey]));
    const th = (k: typeof sortKey, label: string) => h('th', { style: { cursor: 'pointer', color: sortKey === k ? '#f0d68a' : '' }, onclick: () => { sortKey = k; render(); } }, label + (sortKey === k ? ' ▼' : ''));
    body.appendChild(h('table', { class: 't' },
      h('tr', {}, h('th', {}, '武将'), th('lv', '等级'), th('wu', '武力'), th('zhi', '智力'), th('loyalty', '忠诚'), th('troops', '兵力'), h('th', {}, '所在')),
      ...gens.map((g) => h('tr', { style: { cursor: 'pointer' }, onclick: () => app.openGeneral(g.id) },
        h('td', {}, genChip(app, g, `${UNITS[g.unit]!.name} · ${g.skills.length} 技`)), h('td', {}, String(g.lv)), h('td', {}, String(effWu(s, g))), h('td', {}, String(effZhi(s, g))), h('td', {}, String(Math.round(g.loyalty))), h('td', {}, fmt(g.troops)),
        h('td', {}, g.armyId >= 0 ? '行军中' : cityDef(g.loc).name)))));
  };
  render();
  return m;
}

export function openFactionList(app: AppApi): ModalHandle {
  const s = app.state;
  const rows = s.factions.map((f) => {
    const cs = s.cities.filter((c) => c.owner === f.id);
    const gs = s.generals.filter((g) => g.status === 'active' && g.faction === f.id);
    return { f, cities: cs.length, gens: gs.length, troops: gs.reduce((a, g) => a + g.troops, 0) + cs.reduce((a, c) => a + c.reserve, 0), gold: f.treasury };
  }).sort((a, b) => b.cities - a.cities);
  const body = h('table', { class: 't' }, h('tr', {}, h('th', {}, '势力'), h('th', {}, '君主'), h('th', {}, '城池'), h('th', {}, '武将'), h('th', {}, '兵力'), h('th', {}, '金钱'), h('th', {}, '状态')),
    ...rows.map((r) => h('tr', { style: { opacity: r.f.alive ? 1 : 0.45 } },
      h('td', {}, h('span', { class: 'fdot', style: { background: FACTIONS[r.f.id]!.color } }), FACTIONS[r.f.id]!.name, r.f.id === s.player ? ' ★' : ''),
      h('td', {}, s.generals[r.f.ruler]!.name), h('td', {}, String(r.cities)), h('td', {}, String(r.gens)), h('td', {}, r.f.id === s.player ? resTxt(s, s.player, r.troops) : fmt(r.troops)), h('td', {}, r.f.id === s.player ? resTxt(s, s.player, r.gold) : fmt(r.gold)),
      h('td', {}, r.f.alive ? (s.factions[s.player]!.truce[r.f.id] !== undefined && r.f.id !== s.player ? '停战中' : '') : '已灭亡'))));
  const m = modal(app.root, '势力一览', body, { width: 760, id: 'factions', buttons: h('button', { onclick: () => m.close() }, '关闭') });
  return m;
}
