/** 城池内政：概览、内政、武将、运输、出征/调动、设施、人才与外交、委任。
 *  逻辑全部沿用 core/economy.ts、campaign.ts；这里只负责手机横屏的排版与调用。 */
import type { MiniApp } from '../app';
import { CITY_MODES, CityMode, CityState, GeneralState } from '../../core/types';
import { captivesIn, cityCap, cityDistance, effWu, effZhi, freeGeneralsIn, generalsInCity, ownerCities, troopCap, unitAvailable, effMaxHp, effMaxMp } from '../../core/world';
import {
  cmdAssign, cmdBuild, cmdBatch, cmdCaptive, cmdDevelop, cmdGovernor, cmdHire, cmdRecruit, cmdRelief, cmdReward, cmdSearch, cmdSetFloor, cmdSetMode, cmdTax, cmdTrain, cmdTruce,
  cityBesieged, cityHarvest, cityIncome, cityUpkeep, COST, BATCH_LABELS, BatchKind, CmdResult,
} from '../../core/economy';
import { calcCityLoss, cityShare } from '../../core/treasury';
import { cmdTransport, convoyDays, pathRisk, remainingDays, transportPath } from '../../core/campaign';
import { CITY_BUDGET_CAP, PAYROLL_MONTHS, payrollFloor } from '../../core/ai';
import { infRes, instantBuild, sandboxOf } from '../../core/sandbox';
import { anyBelowMax, cmdMaxLevelAll } from '../../core/cheats';
import { UNITS } from '../../data/units';
import { FORMATIONS } from '../../data/formations';
import { ITEMS } from '../../data/items';
import { FACTIONS } from '../../data/factions';
import { CITIES, NEIGHBORS } from '../../data/map';
import { GENERALS } from '../../data/generals';
import { fmt } from '../../ui/dom';
import { resTxt } from '../../ui/sbx';
import { C } from '../theme';
import type { Flow, Ui } from '../ui';
import { dialogLayer, pickLayer, sheetLayer } from '../widgets';
import { ExpeditionForm } from './expedition';

const TABS = ['概览', '内政', '武将', '运输', '出征/调动', '设施', '人才与外交', '委任'] as const;
type Tab = (typeof TABS)[number];
const RAIL = ['概览', '内政', '武将', '运输', '出征', '设施', '人才', '委任'];

const facName = { barracks: '兵营', stable: '马厩', forge: '工坊', academy: '书院' } as const;
const facDesc = {
  barracks: '1级：枪/盾/弓；2级：斧卒；提升基础兵营规模。',
  stable: '1级：轻骑；2级：玄铠重骑（需将领Lv8）。',
  forge: '1级：穿云弩；2级：崩城器械（需将领Lv5）。',
  academy: '1级：焚天术士（需将领Lv6），并提升学宫事件收益。',
} as const;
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

/** 一行武将：头像、姓名等级、副标题；可点开详情 */
export function genRow(app: MiniApp, f: Flow, g: GeneralState, sub: string, right?: (r: { x: number; y: number; w: number; h: number }) => void, tap: (() => void) | null = () => app.openGeneral(g.id)): void {
  const ui = app.ui;
  f.row(58, (r) => {
    app.portraits.draw(ui.g, g.id, r.x + 8, r.y + 6, 46, { color: g.faction >= 0 ? FACTIONS[g.faction]!.color : '#666' });
    ui.text(`${g.name}  Lv${g.lv}`, r.x + 64, r.y + 19, { size: 16, bold: true });
    ui.text(ui.ellipsize(sub, r.w - 64 - 96, 13), r.x + 64, r.y + 41, { size: 13, color: C.dim });
    right?.(r);
  }, tap ?? undefined);
}

function applyRes(app: MiniApp, r: CmdResult): void {
  app.toast(r.msg, !r.ok);
  app.sfx(r.ok ? 'ok' : 'err');
  app.refresh();
}

export function openCityPanel(app: MiniApp, cityId: number, tab: string = '概览'): void {
  const ui = app.ui;
  let cur: Tab = (TABS as readonly string[]).includes(tab) ? (tab as Tab) : '概览';
  let cmd = 'farm';
  let msg = '';
  const exp = new ExpeditionForm(app, cityId);
  const id = 'city';
  if (ui.has(id)) ui.pop(id);
  const say = (r: CmdResult) => { msg = r.msg; applyRes(app, r); };
  const goTab = (t: Tab) => { cur = t; ui.scrollTo('city', 0); };
  ui.push(sheetLayer(id, () => {
    const s = app.state;
    const city = s.cities[cityId]!;
    const own = city.owner === s.player;
    return {
      title: `${CITIES[cityId]!.name} · 城池`, scrollId: 'city', onClose: () => ui.pop(id),
      tabs: { labels: RAIL, cur: TABS.indexOf(cur), set: (i) => { cur = TABS[i]!; ui.scrollTo('city', 0); }, badges: TABS.map((t) => (t === '内政' ? (generalsInCity(s, cityId, city.owner).filter((g) => !g.acted).length || undefined)?.toString() : undefined)) },
      right: (u, r) => { u.text(ui.ellipsize(msg, r.w - 10, 13), r.x + 4, r.y + 20, { size: 13, color: C.dim }); },
      footer: cur === '出征/调动' && own ? (u, r) => {
        u.text(exp.summary(), r.x + 8, r.y + r.h / 2, { size: 14, color: C.dim });
        u.button({ x: r.x + r.w - 170, y: r.y + 4, w: 170, h: r.h - 8 }, exp.own() ? '出发（调动）' : '出发（出征）', () => exp.go(() => { /* 留在本页 */ }), { primary: true, size: 18 });
      } : undefined,
      body: (f) => {
        f.gap = 8;
        if (!own) { f.text('这不是你的城池。', { color: C.bad }); return; }
        if (cur === '概览') overview(app, f, city, goTab, say);
        else if (cur === '内政') domestic(app, f, city, cmd, (c) => { cmd = c; }, say);
        else if (cur === '武将') generalsTab(app, f, city);
        else if (cur === '运输') transportTab(app, f, city);
        else if (cur === '出征/调动') exp.draw(f);
        else if (cur === '设施') facilitiesTab(app, f, city, say);
        else if (cur === '人才与外交') talentTab(app, f, city, say);
        else delegateTab(app, f, city, say);
      },
    };
  }));
}

// ---------------- 概览 ----------------
function nationLine(app: MiniApp, f: number): string {
  const s = app.state;
  const cs = s.cities.filter((c) => c.owner === f);
  const inc = cs.reduce((a, c) => a + (cityBesieged(s, c) ? 0 : cityIncome(s, c)), 0);
  const up = cs.reduce((a, c) => a + cityUpkeep(s, c).gold, 0);
  const free = infRes(s, f);
  return `全国 ${cs.length} 城  国库 ${resTxt(s, f, s.factions[f]!.treasury)}  月收入 +${fmt(inc)}  月军饷 ${free ? '免' : '-' + fmt(up)}  （${free ? '体验模式' : `每月约 ${inc - up >= 0 ? '+' : ''}${fmt(inc - up)}`}）`;
}

function overview(app: MiniApp, f: Flow, city: CityState, goTab: (t: Tab) => void, say: (r: CmdResult) => void): void {
  const s = app.state; const ui = app.ui;
  const def = CITIES[city.id]!;
  const cap = cityCap(def.size);
  const gens = generalsInCity(s, city.id, city.owner);
  const income = cityIncome(s, city);
  const up = cityUpkeep(s, city);
  const harvest = cityHarvest(city, s.month);
  const gov = s.generals[city.governor];
  const total = gens.reduce((a, g) => a + g.troops, 0);
  f.card((c) => { c.text(nationLine(app, city.owner), { size: 13, color: C.dim }); c.btn('运输粮草与预备兵', () => goTab('运输'), { h: 40, size: 14 }); }, { pad: 8 });
  f.cols([1, 1], [
    (a) => {
      a.card((c) => {
        c.text(`${FACTIONS[city.owner]!.name} · ${def.region} · ${def.size === 'L' ? '大城' : def.size === 'M' ? '中城' : '小城'} · ${{ plain: '平原', forest: '林地', hill: '山地', river: '水畔' }[def.terrain]}`, { size: 13, color: C.dim });
        c.stat('农业', city.farm, cap, C.good); c.stat('商业', city.commerce, cap, C.gold); c.stat('城防', city.wall, cap, '#6aa8ff'); c.stat('民忠', city.loyalty, 100, '#e0a060');
      });
      a.card((c) => c.kv([
        ['国库（全国通用）', resTxt(s, city.owner, s.factions[city.owner]!.treasury), C.gold], ['粮草', resTxt(s, city.owner, city.food), C.gold], ['人口', fmt(city.pop)], ['预备兵', resTxt(s, city.owner, city.reserve)],
        ['驻军', `${gens.length} 将 / ${fmt(total)} 兵`],
        ['本城月上缴', cityBesieged(s, city) ? '0（围城中）' : `+${fmt(income)} 金`, C.good], ['本城月军饷', infRes(s, city.owner) ? '免（体验模式）' : `-${fmt(up.gold)} 金 / -${fmt(up.food)} 粮`, C.bad],
        ['下次收获', s.month <= 6 ? `6月：+${fmt(Math.round(city.farm * 4 * (0.6 + city.loyalty / 250)))} 粮` : `10月：+${fmt(Math.round(city.farm * 8 * (0.6 + city.loyalty / 250)))} 粮`], ['本月预估', harvest ? `收获 +${fmt(harvest)} 粮` : '—'],
      ]), { pad: 8 });
      a.card((c) => { const l = calcCityLoss(s, city.id); c.text(`国库份额 ${(cityShare(s, city.id) * 100).toFixed(1)}%　若失守约损失 ${fmt(l.loss)} 金${l.capital ? '（含首府加损）' : ''}`, { size: 13, color: C.dim }); }, { pad: 8 });
    },
    (b) => {
      b.card((c) => {
        c.text('太守', { size: 13, color: C.dim, gapAfter: 2 });
        c.row(58, (r) => {
          if (gov) app.portraits.draw(ui.g, gov.id, r.x + 8, r.y + 6, 46, { color: FACTIONS[city.owner]!.color });
          ui.text(gov ? gov.name : '（无）', r.x + 64, r.y + 20, { size: 17, bold: true });
          ui.text('更换 ›', r.x + r.w - 12, r.y + 29, { size: 15, color: C.gold, align: 'right' });
        }, () => ui.push(pickLayer('gov-pick', '任命太守', [{ label: '（无）', value: -1 }, ...gens.map((g) => ({ label: `${g.name}  Lv${g.lv}`, sub: `武${effWu(s, g)} 智${effZhi(s, g)}`, value: g.id }))], city.governor, (v) => { ui.pop('gov-pick'); say(cmdGovernor(s, city.id, v)); }, () => ui.pop('gov-pick'))));
        c.kv([['管理方式', CITY_MODES.find((m) => m[0] === city.mode)![1], C.gold]]);
        c.btn('更改管理方式', () => goTab('委任'), { h: 38, size: 14 });
      }, { pad: 8 });
      b.card((c) => {
        c.text('设施', { size: 13, color: C.dim, gapAfter: 2 });
        c.kv((['barracks', 'stable', 'forge', 'academy'] as const).map((k) => [facName[k], `Lv${city.fac[k]}`] as [string, string]), 2);
        if (city.building) c.text(`建设中：${facName[city.building.kind]}（剩 ${city.building.months} 月）`, { size: 13, color: C.gold });
      }, { pad: 8 });
      b.card((c) => {
        c.text('相邻城池', { size: 13, color: C.dim, gapAfter: 2 });
        for (const n of NEIGHBORS[city.id]!) {
          const o = s.cities[n]!;
          c.row(30, (r) => { ui.g.fillStyle = FACTIONS[o.owner]!.color; ui.g.beginPath(); ui.g.arc(r.x + 10, r.y + 15, 5, 0, 7); ui.g.fill(); ui.text(CITIES[n]!.name, r.x + 22, r.y + 15, { size: 15 }); ui.text(`${FACTIONS[o.owner]!.name}${o.owner === s.player ? '（我方）' : ''}`, r.x + r.w - 6, r.y + 15, { size: 13, color: C.dim, align: 'right' }); }, undefined, { fill: null });
        }
      }, { pad: 8 });
    },
  ]);
}

// ---------------- 内政 ----------------
function domestic(app: MiniApp, f: Flow, city: CityState, cmd: string, setCmd: (c: string) => void, say: (r: CmdResult) => void): void {
  const s = app.state; const ui = app.ui;
  const gens = generalsInCity(s, city.id, city.owner);
  const run = (g: GeneralState) => {
    let r: CmdResult;
    if (cmd === 'farm' || cmd === 'commerce' || cmd === 'wall') r = cmdDevelop(s, city.id, g.id, cmd);
    else if (cmd === 'recruit') r = cmdRecruit(s, city.id, g.id);
    else if (cmd === 'relief') r = cmdRelief(s, city.id, g.id);
    else if (cmd === 'tax') r = cmdTax(s, city.id, g.id);
    else if (cmd === 'search') r = cmdSearch(s, city.id, g.id);
    else r = cmdTrain(s, city.id, g.id);
    say(r);
  };
  const idleN = gens.filter((g) => !g.acted).length;
  if (sandboxOf(s)) f.btn(anyBelowMax(s, city.id) ? '体验模式：本城武将全部满级' : '体验模式：本城武将已全部满级', () => say(cmdMaxLevelAll(s, city.id)), { h: 40, size: 14, disabled: !anyBelowMax(s, city.id) });
  // 横屏两栏：左边选命令，右边点武将“派遣”，不必来回滚动
  f.cols([5, 6], [
    (l) => {
      l.text('① 选择命令', { size: 13, color: C.dim, gapAfter: 2 });
      l.btns(COMMANDS.map(([k, name]) => ({ label: name, tap: () => setCmd(k), o: { active: cmd === k } })), { h: 42, minW: 96 });
      l.text(COMMANDS.find((c) => c[0] === cmd)![2], { size: 12, color: C.goldDim, lh: 18 });
      l.card((c) => {
        c.text(`本城空闲武将（${idleN}）全部执行：`, { size: 13, bold: true, gapAfter: 3 });
        c.btns((['farm', 'commerce', 'wall', 'recruit', 'train', 'relief'] as BatchKind[]).map((k) => ({ label: BATCH_LABELS[k], tap: () => say(cmdBatch(s, city.id, k)), o: { disabled: idleN === 0 } })), { h: 38, minW: 96 });
      }, { pad: 6 });
    },
    (r) => {
      r.text('② 点武将右侧“派遣”', { size: 13, color: C.dim, gapAfter: 2 });
      if (!gens.length) r.dim('城中没有武将。');
      for (const g of gens) {
        genRow(app, r, g, `${UNITS[g.unit]!.name} ${g.troops} · 武${effWu(s, g)} 智${effZhi(s, g)} · ${g.acted ? '已行动' : '待命'}`, (rc) => {
          ui.button({ x: rc.x + rc.w - 84, y: rc.y + 9, w: 76, h: 40 }, '派遣', () => run(g), { primary: true, disabled: g.acted, size: 15 });
        }, null);
      }
    },
  ]);
}

// ---------------- 武将 ----------------
function generalsTab(app: MiniApp, f: Flow, city: CityState): void {
  const s = app.state;
  const gens = generalsInCity(s, city.id, city.owner);
  const fillAll = () => {
    let n = 0;
    for (const g of gens) {
      const cap = troopCap(s, g);
      if (g.troops < cap && (city.reserve > 0 || infRes(s, city.owner))) {
        const unit = g.troops === 0 ? (unitAvailable(s, city, g, GENERALS[g.id]!.unit) ? GENERALS[g.id]!.unit : 0) : g.unit;
        if (cmdAssign(s, city.id, g.id, unit, cap, g.formation).ok) n++;
      }
    }
    app.toast(n ? `已为 ${n} 名武将补兵。` : '无需补兵或预备兵不足。'); app.refresh();
  };
  f.card((c) => { c.text(`预备兵：${resTxt(s, city.owner, city.reserve)}　点武将可查看详情、更换兵种/阵形/装备、学习武将技。`, { size: 14 }); c.btn('一键补满兵力', fillAll, { h: 40, size: 14 }); }, { pad: 8 });
  for (const g of gens) {
    genRow(app, f, g, `${UNITS[g.unit]!.name} ${fmt(g.troops)}/${fmt(troopCap(s, g))} · ${FORMATIONS[g.formation]!.name} · 武${effWu(s, g)} 智${effZhi(s, g)} · 忠${Math.round(g.loyalty)}${city.governor === g.id ? ' · 太守' : ''}`, (r) => { app.ui.text('详情 ›', r.x + r.w - 12, r.y + 29, { size: 14, color: C.gold, align: 'right' }); });
  }
}

// ---------------- 运输 ----------------
const transportState = { dest: -1, food: 0, reserve: 0 };
function transportTab(app: MiniApp, f: Flow, city: CityState): void {
  const s = app.state; const ui = app.ui;
  const others = ownerCities(s, s.player).filter((c) => c.id !== city.id).sort((a, b) => cityDistance(a.id, city.id) - cityDistance(b.id, city.id));
  const inTransit = s.armies.filter((a) => a.kind === 'transport' && a.faction === s.player);
  const list = () => {
    f.section(`在途的运输队（${inTransit.length}）`);
    if (!inTransit.length) f.dim('暂无。');
    for (const a of inTransit) f.text(`${CITIES[a.origin]!.name} → ${CITIES[a.path[a.path.length - 1]!]!.name}：粮 ${fmt(a.cargo.food)} · 兵 ${fmt(a.cargo.reserve)} · 约 ${remainingDays(a)} 日`, { size: 13, color: C.dim });
  };
  if (!others.length) { f.text('你只有这一座城，没有可运输的目的地。'); list(); return; }
  if (!others.some((c) => c.id === transportState.dest)) { transportState.dest = others[0]!.id; transportState.food = 0; transportState.reserve = 0; }
  const t = transportState;
  f.dim('运输只需选目的城和数量，不必派武将。金钱已是全国通用的国库，不用运；这里运的是粮草与预备兵。路上要走几日，敌军靠近时可能被截获。');
  f.row(54, (r) => {
    const d = s.cities[t.dest]!;
    ui.text('目的城池', r.x + 12, r.y + 17, { size: 13, color: C.dim });
    ui.text(`${CITIES[t.dest]!.name}（粮 ${resTxt(s, d.owner, d.food)} · 预备兵 ${resTxt(s, d.owner, d.reserve)}）`, r.x + 12, r.y + 38, { size: 16, bold: true, color: C.gold });
    ui.text('更换 ›', r.x + r.w - 14, r.y + 27, { size: 15, color: C.gold, align: 'right' });
  }, () => ui.push(pickLayer('tp-pick', '选择运输目的城', others.map((c) => ({ label: CITIES[c.id]!.name, sub: `粮 ${resTxt(s, c.owner, c.food)} · 预备兵 ${resTxt(s, c.owner, c.reserve)}`, value: c.id })), t.dest, (v) => { t.dest = v; ui.pop('tp-pick'); }, () => ui.pop('tp-pick'))));
  f.cols([1, 1], [
    (a) => a.stepper(`粮草（本城 ${resTxt(s, city.owner, city.food)}）`, t.food, 0, Math.floor(city.food), 50, (v) => { t.food = v; }, { fmt: (v) => fmt(v) }),
    (b) => b.stepper(`预备兵（本城 ${resTxt(s, city.owner, city.reserve)}）`, t.reserve, 0, Math.floor(city.reserve), 10, (v) => { t.reserve = v; }, { fmt: (v) => fmt(v) }),
  ]);
  const path = transportPath(s, s.player, city.id, t.dest);
  f.text(path ? `路线：${path.map((p) => CITIES[p]!.name).join(' → ')} ｜ 约 ${convoyDays(path)} 日${pathRisk(s, s.player, path) ? ' ｜ ⚠ 沿途靠近敌境：敌军在近旁时运输队可能被截获（粮草被夺、预备兵散失）' : ' ｜ 沿途安全'}` : '两城之间没有一条完全经过己方城池的道路，无法运输。', { size: 13, color: path && pathRisk(s, s.player, path) ? C.bad : C.dim });
  f.btn('启程', () => {
    const r = cmdTransport(s, city.id, t.dest, { food: t.food, reserve: t.reserve });
    app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'move' : 'err'); app.refresh();
    if (r.ok) { t.food = 0; t.reserve = 0; }
  }, { primary: true });
  list();
}

// ---------------- 设施 ----------------
function facilitiesTab(app: MiniApp, f: Flow, city: CityState, say: (r: CmdResult) => void): void {
  const s = app.state;
  const size = CITIES[city.id]!.size;
  if (city.building) f.text(`正在建设：${facName[city.building.kind]}，还需 ${city.building.months} 个月。`, { color: C.gold });
  for (const k of ['barracks', 'stable', 'forge', 'academy'] as const) {
    const lv = city.fac[k];
    const max = size === 'S' ? 2 : 3;
    const cost = COST.buildBase * (lv + 1);
    f.card((c) => {
      c.cols([3, 2], [
        (a) => { a.text(`${facName[k]}　${'★'.repeat(lv)}${'☆'.repeat(3 - lv)}`, { size: 16, bold: true, gapAfter: 2 }); a.text(facDesc[k], { size: 13, color: C.dim }); },
        (b) => b.btn(lv >= max ? (lv >= 3 ? '已满级' : '小城上限') : instantBuild(s, city.owner) ? '升级（立即）' : `升级 ${cost}金·3月`, () => say(cmdBuild(s, city.id, k)), { h: 42, size: 14, disabled: lv >= max || !!city.building, primary: lv < max && !city.building }),
      ]);
    }, { pad: 8 });
  }
  f.section('本城可编成兵种');
  f.card((c) => {
    for (const u of UNITS) {
      const ok = city.fac.barracks >= (u.req.barracks ?? 0) && city.fac.stable >= (u.req.stable ?? 0) && city.fac.forge >= (u.req.forge ?? 0) && city.fac.academy >= (u.req.academy ?? 0);
      c.text(`${u.glyph} ${u.name}${u.req.lv ? `（将领Lv${u.req.lv}）` : ''}${ok ? '' : '  🔒 设施未达'}　${u.desc}`, { size: 13, color: ok ? '#9ee0b0' : '#7a7a80', gapAfter: 3 });
    }
  }, { pad: 8 });
}

// ---------------- 人才与外交 ----------------
const talent = { exec: -1, reward: -1, dip: -1 };
function talentTab(app: MiniApp, f: Flow, city: CityState, say: (r: CmdResult) => void): void {
  const s = app.state; const ui = app.ui;
  const gens = generalsInCity(s, city.id, city.owner);
  const idle = gens.filter((g) => !g.acted);
  const caps = captivesIn(s, city.id).filter((c) => c.captor === city.owner);
  const free = freeGeneralsIn(s, city.id);
  const stash = s.factions[city.owner]!.stash;
  const others = s.factions.filter((x) => x.alive && x.id !== s.player);
  if (!idle.some((g) => g.id === talent.exec)) talent.exec = idle[0]?.id ?? -1;
  if (!gens.some((g) => g.id === talent.reward)) talent.reward = gens[0]?.id ?? -1;
  if (!others.some((o) => o.id === talent.dip)) talent.dip = others[0]?.id ?? -1;
  const pickRow = (label: string, valueText: string, open: () => void) => f.row(48, (r) => { ui.text(label, r.x + 12, r.y + 24, { size: 14, color: C.dim }); ui.text(valueText, r.x + 12 + ui.measure(label, 14, false) + 10, r.y + 24, { size: 16, bold: true, color: C.gold }); ui.text('更换 ›', r.x + r.w - 12, r.y + 24, { size: 14, color: C.gold, align: 'right' }); }, open);

  f.section(`俘虏（${caps.length}）`);
  if (!caps.length) f.dim('暂无俘虏。');
  for (const cp of caps) {
    genRow(app, f, cp, `原属${cp.faction >= 0 ? FACTIONS[cp.faction]!.name : '在野'} · 忠${Math.round(cp.loyalty)}`, undefined, () => app.openGeneral(cp.id));
    f.btns([
      { label: '招降', tap: () => say(cmdCaptive(s, city.id, cp.id, 'recruit')), o: { primary: true } },
      { label: '释放', tap: () => say(cmdCaptive(s, city.id, cp.id, 'release')) },
      { label: '处决', tap: () => ui.push(dialogLayer('exec-confirm', { title: '处决俘虏', width: 400, body: (b) => b.text(`确定处决 ${cp.name}？此操作不可撤销。`), buttons: [{ label: '取消', tap: () => ui.pop('exec-confirm') }, { label: '处决', o: { danger: true }, tap: () => { ui.pop('exec-confirm'); say(cmdCaptive(s, city.id, cp.id, 'execute')); } }] })), o: { danger: true } },
    ], { h: 40 });
  }
  f.section(`在野人才（${free.length}）`);
  if (!free.length) f.dim('本城暂无已发现的在野人才。可用“内政→搜索人才”寻找。');
  else {
    pickRow('执行武将', s.generals[talent.exec]?.name ?? '（无空闲武将）', () => ui.push(pickLayer('exec-pick', `选择执行登用的武将（耗金 ${COST.recruitGeneral}）`, idle.map((g) => ({ label: g.name, sub: `智${effZhi(s, g)}`, value: g.id })), talent.exec, (v) => { talent.exec = v; ui.pop('exec-pick'); }, () => ui.pop('exec-pick'))));
    for (const fg of free) genRow(app, f, fg, `武${fg.wu} 智${fg.zhi}`, (r) => { ui.button({ x: r.x + r.w - 104, y: r.y + 9, w: 94, h: 40 }, '登用', () => say(cmdHire(s, city.id, talent.exec, fg.id)), { primary: true, disabled: idle.length === 0, size: 15 }); }, null);
  }
  f.section('赏赐');
  pickRow('赏赐对象', s.generals[talent.reward]?.name ?? '（无）', () => ui.push(pickLayer('rw-pick', '选择赏赐对象', gens.map((g) => ({ label: g.name, sub: `忠${Math.round(g.loyalty)}`, value: g.id })), talent.reward, (v) => { talent.reward = v; ui.pop('rw-pick'); }, () => ui.pop('rw-pick'))));
  f.btns([{ label: `赏金 ${COST.reward}`, tap: () => say(cmdReward(s, city.id, talent.reward, { gold: COST.reward })), o: { disabled: talent.reward < 0 } }, ...stash.map((it) => ({ label: ITEMS[it]!.name, tap: () => say(cmdReward(s, city.id, talent.reward, { item: it })), o: { disabled: talent.reward < 0 } }))], { h: 40, minW: 110 });
  if (!stash.length) f.dim('（宝物库为空）');
  f.section('外交');
  pickRow('对象', others.find((o) => o.id === talent.dip) ? FACTIONS[talent.dip]!.name : '（无）', () => ui.push(pickLayer('dip-pick', '选择求和对象', others.map((o) => ({ label: FACTIONS[o.id]!.name, value: o.id, color: FACTIONS[o.id]!.color })), talent.dip, (v) => { talent.dip = v; ui.pop('dip-pick'); }, () => ui.pop('dip-pick'))));
  f.btn(`赠礼求和（${COST.truce}金）`, () => say(cmdTruce(s, s.player, talent.dip, city.id)), { disabled: others.length === 0, h: 42 });
  f.dim('成功则一年内互不攻伐。');
}

// ---------------- 委任 ----------------
let floorDraft = -1;
let allMode: CityMode = 'balanced';
function delegateTab(app: MiniApp, f: Flow, city: CityState, say: (r: CmdResult) => void): void {
  const s = app.state; const ui: Ui = app.ui;
  const fs = s.factions[s.player]!;
  const mine = ownerCities(s, s.player);
  if (floorDraft < 0) floorDraft = fs.floor;
  f.dim('委任后，这座城在每月末让当月仍空闲的武将自动做事（征兵、编成、开发、修城、建设施、学技能、安民等），用的是与敌方势力相同的决策逻辑。你亲自下的命令优先（先下的命令占用武将，余下的才会自动执行）。');
  f.section(`${CITIES[city.id]!.name} 的管理方式`);
  for (const [k, n, d] of CITY_MODES) {
    f.row(58, (r) => {
      ui.text(n, r.x + 14, r.y + 20, { size: 17, bold: true, color: city.mode === k ? C.gold : C.text });
      ui.text(ui.ellipsize(d, r.w - 40, 13), r.x + 14, r.y + 42, { size: 13, color: C.dim });
      if (city.mode === k) ui.text('✔', r.x + r.w - 20, r.y + 29, { size: 20, color: C.gold, align: 'center' });
    }, () => say(cmdSetMode(s, city.id, k)), { sel: city.mode === k });
  }
  f.section('批量与国库保底');
  f.card((c) => {
    c.row(46, (r) => { ui.text(`把全部城池（共 ${mine.length} 座）都设为：`, r.x + 12, r.y + 23, { size: 14 }); ui.text(CITY_MODES.find((m) => m[0] === allMode)![1] + ' ›', r.x + r.w - 12, r.y + 23, { size: 16, bold: true, color: C.gold, align: 'right' }); },
      () => ui.push(pickLayer('mode-pick', '选择管理方式', CITY_MODES.map(([k, n, d]) => ({ label: n, sub: d, value: k as CityMode })), allMode, (v) => { allMode = v; ui.pop('mode-pick'); }, () => ui.pop('mode-pick'))));
    c.btn('应用到全部城池', () => { for (const x of mine) cmdSetMode(s, x.id, allMode); app.toast(`已把 ${mine.length} 座城都设为“${CITY_MODES.find((m) => m[0] === allMode)![1]}”。`); app.refresh(); }, { h: 42 });
  }, { pad: 8 });
  f.card((c) => {
    c.stepper('国库保底金额', floorDraft, 0, Math.max(5000, Math.ceil((fs.treasury * 1.2) / 100) * 100), 100, (v) => { floorDraft = v; }, { quick: false, fmt: (v) => fmt(v) });
    c.btn('保存保底金额', () => say(cmdSetFloor(s, floorDraft)), { h: 42 });
    c.text(`委任的城不会把国库花到这个数以下；系统另外自动保留至少 ${PAYROLL_MONTHS} 个月军饷（现为 ${fmt(payrollFloor(s, s.player))} 金），征兵前还会核算新增兵力的长期军饷，月结余不够就不征。单座城每月至多动用可花国库的 ${Math.round(CITY_BUDGET_CAP * 100)}%。`, { size: 12, color: C.dim, lh: 18 });
  }, { pad: 8 });
  void effMaxHp; void effMaxMp;
}
