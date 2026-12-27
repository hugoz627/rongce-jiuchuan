/** 武将详情（属性与编成 / 生平与关系）、武将总览。 */
import type { MiniApp } from '../app';
import { GeneralState } from '../../core/types';
import { effMaxHp, effMaxMp, effWu, effZhi, expNeed, itemBonus, troopCap, unitAvailable, equipItem, unequipItem, cityDef } from '../../core/world';
import { CmdResult, COST, cmdAssign, cmdGovernor, cmdLearn, cmdReward } from '../../core/economy';
import { canLearn, formationAvailable, MAX_LEVEL, MAX_SKILLS, skillLearnCost } from '../../core/generals';
import { ambitionProgress } from '../../core/lore';
import { cmdMaxLevel } from '../../core/cheats';
import { instantBuild, sandboxOf } from '../../core/sandbox';
import { UNITS } from '../../data/units';
import { FORMATIONS } from '../../data/formations';
import { SKILLS } from '../../data/skills';
import { ITEMS } from '../../data/items';
import { FACTIONS } from '../../data/factions';
import { TRAIT_DESC, RelKind, loreOf } from '../../data/lore';
import { resTxt } from '../../ui/sbx';
import { fmt } from '../../ui/dom';
import { C } from '../theme';
import type { Flow } from '../ui';
import { pickLayer, sheetLayer } from '../widgets';
import { genRow } from './city';

const REL_NAME: Record<RelKind, string> = { kin: '亲族', mentor: '师徒', comrade: '同袍', feud: '旧怨' };
const REL_EFFECT: Record<RelKind, string> = { kin: '同阵：攻防各 +3%', mentor: '同阵：攻防各 +3%', comrade: '同阵：攻防各 +3%', feud: '同城：双方忠诚每月下降' };

interface Draft { unit: number; formation: number; troops: number; id: number }
let draft: Draft = { unit: -1, formation: 0, troops: 0, id: -1 };

export function openGeneralPanel(app: MiniApp, gid: number): void {
  const ui = app.ui;
  let tab = 0;
  const id = 'general:' + gid;
  if (ui.has(id)) ui.pop(id);
  // 同一时刻只保留一个武将页（点关系里的人物时替换当前页）
  for (const l of [...ui.layers]) if (l.id.startsWith('general:')) ui.pop(l.id);
  const res = (r: CmdResult) => { app.toast(r.msg, !r.ok); app.sfx(r.ok ? 'ok' : 'err'); app.refresh(); };
  ui.push(sheetLayer(id, () => {
    const s = app.state;
    const g = s.generals[gid]!;
    if (draft.id !== gid) draft = { id: gid, unit: g.unit, formation: g.formation, troops: g.troops };
    return {
      title: g.name, scrollId: 'general', onClose: () => ui.pop(id),
      tabs: { labels: ['属性编成', '生平关系'], cur: tab, set: (i) => { tab = i; ui.scrollTo('general', 0); } },
      body: (f) => { f.gap = 8; if (tab === 0) attrTab(app, f, gid, res); else loreTab(app, f, gid); },
    };
  }));
}

function attrTab(app: MiniApp, f: Flow, gid: number, res: (r: CmdResult) => void): void {
  const s = app.state; const ui = app.ui;
  const g = s.generals[gid]!;
  const city = s.cities[g.loc];
  const mine = g.faction === s.player && g.status === 'active';
  const canEdit = mine && !!city && city.owner === s.player && g.armyId < 0;
  const fac = g.faction >= 0 ? FACTIONS[g.faction] : null;
  const b = itemBonus(s, g);
  const u = UNITS[g.unit]!;
  f.cols([5, 6], [
    (a) => {
      a.row(136, (r) => {
        app.portraits.draw(ui.g, g.id, r.x + 2, r.y + 2, 96, { full: true, color: fac?.color ?? '#666', round: 8 });
        ui.text(g.name, r.x + 108, r.y + 22, { size: 20, bold: true, color: C.gold });
        ui.text(`Lv ${g.lv}`, r.x + 108, r.y + 50, { size: 16, bold: true });
        ui.text(fac ? fac.name : g.status === 'free' ? '在野' : g.status === 'captive' ? '俘虏' : g.status === 'dead' ? '已故' : '未知', r.x + 108, r.y + 76, { size: 14, color: fac?.color ?? C.dim });
        ui.text(`年龄 ${g.age}`, r.x + 108, r.y + 100, { size: 13, color: C.dim });
      }, undefined, { fill: null });
      a.card((c) => {
        c.text(`经验 ${g.exp} / ${expNeed(g.lv)}`, { size: 12, color: C.dim, gapAfter: 2 });
        c.bar(g.exp / expNeed(g.lv), '#c9a54a', 6);
        c.stat('武力', effWu(s, g), 130, '#e0705a'); c.stat('智力', effZhi(s, g), 130, '#6aa8ff'); c.stat('体力', effMaxHp(s, g), 250, C.good); c.stat('技力', effMaxMp(s, g), 250, '#8a7aff'); c.stat('忠诚', g.loyalty, 100, '#e0a060');
        if (b.wu || b.zhi) c.text(`装备加成：武+${b.wu} 智+${b.zhi} 体+${b.hp} 技+${b.mp}`, { size: 12, color: C.dim });
        c.text(`击破 ${g.kills} 兵`, { size: 12, color: C.dim });
      }, { pad: 8 });
    },
    (c) => {
      c.card((k) => {
        k.text(`当前：${u.name} ${fmt(g.troops)} 人 · ${FORMATIONS[g.formation]!.name}`, { size: 14 });
        k.text(`克制：${u.counters.map((x) => UNITS[x]!.name).join('、')}　被克：${UNITS.filter((x) => x.counters.includes(u.id)).map((x) => x.name).join('、')}`, { size: 12, color: C.dim });
      }, { pad: 8 });
      if (canEdit && city) {
        const cap = troopCap(s, g);
        c.card((k) => {
          k.text('编成', { size: 15, bold: true, color: C.gold, gapAfter: 4 });
          k.cols([1, 1], [
            (x) => x.row(46, (r) => { ui.text('兵种', r.x + 10, r.y + 14, { size: 12, color: C.dim }); ui.text(UNITS[draft.unit]!.name + ' ›', r.x + 10, r.y + 33, { size: 16, bold: true, color: C.gold }); },
              () => ui.push(pickLayer('unit-pick', '选择兵种', UNITS.map((x) => ({ label: x.name, sub: unitAvailable(s, city, g, x.id) ? x.desc : '（未解锁）' + x.desc, value: x.id, disabled: !unitAvailable(s, city, g, x.id) })), draft.unit, (v) => { draft.unit = v; ui.pop('unit-pick'); }, () => ui.pop('unit-pick')))),
            (x) => x.row(46, (r) => { ui.text('阵形', r.x + 10, r.y + 14, { size: 12, color: C.dim }); ui.text(FORMATIONS[draft.formation]!.name + ' ›', r.x + 10, r.y + 33, { size: 16, bold: true, color: C.gold }); },
              () => ui.push(pickLayer('form-pick', '选择阵形', FORMATIONS.map((x) => ({ label: x.name, sub: formationAvailable(g, x.id) ? x.desc : '（未解锁）' + x.desc, value: x.id, disabled: !formationAvailable(g, x.id) })), draft.formation, (v) => { draft.formation = v; ui.pop('form-pick'); }, () => ui.pop('form-pick')))),
          ]);
          k.stepper(`兵力（上限 ${fmt(cap)}，城中预备 ${resTxt(s, city.owner, city.reserve)}）`, Math.min(draft.troops, cap), 0, cap, 50, (v) => { draft.troops = v; }, { fmt: (v) => fmt(v) });
          k.btns([
            { label: '确定编成', o: { primary: true }, tap: () => { res(cmdAssign(s, city.id, g.id, draft.unit, draft.troops, draft.formation)); draft = { id: -1, unit: -1, formation: 0, troops: 0 }; } },
            { label: '填满', tap: () => { draft.troops = cap; } },
          ], { h: 42 });
        }, { pad: 8 });
      }
      // 装备
      const slots = [['weapon', '武器'], ['mount', '坐骑'], ['treasure', '宝物']] as const;
      const stash = g.faction >= 0 ? s.factions[g.faction]!.stash : [];
      c.card((k) => {
        k.text('装备', { size: 15, bold: true, color: C.gold, gapAfter: 4 });
        slots.forEach(([slot, label], i) => {
          const cur = g.items[i]!;
          const cand = stash.filter((it) => ITEMS[it]!.slot === slot);
          k.row(44, (r) => {
            ui.text(label, r.x + 10, r.y + 22, { size: 13, color: C.dim });
            ui.text(cur >= 0 ? `${ITEMS[cur]!.name}${' ★'.repeat(ITEMS[cur]!.rarity)}` : '无', r.x + 56, r.y + 22, { size: 15, bold: true, color: cur >= 0 ? C.text : C.dim });
            if (canEdit) ui.text(cur >= 0 ? '更换/卸下 ›' : (cand.length ? '装备 ›' : ''), r.x + r.w - 10, r.y + 22, { size: 13, color: C.gold, align: 'right' });
          }, canEdit ? () => {
            const items = [...(cur >= 0 ? [{ label: '卸下', sub: ITEMS[cur]!.desc, value: -2 }] : []), ...cand.map((it) => ({ label: `${ITEMS[it]!.name}${' ★'.repeat(ITEMS[it]!.rarity)}`, sub: ITEMS[it]!.desc, value: it }))];
            if (!items.length) { app.toast('宝物库里没有适合此栏位的宝物。'); return; }
            ui.push(pickLayer('item-pick', `更换${label}`, items, undefined, (v) => { ui.pop('item-pick'); if (v === -2) unequipItem(s, g, i); else { equipItem(s, g, v); app.toast(`已装备「${ITEMS[v]!.name}」`); } app.refresh(); }, () => ui.pop('item-pick')));
          } : undefined, { long: cur >= 0 ? () => { ui.popup = { title: ITEMS[cur]!.name, lines: [ITEMS[cur]!.desc], x: 200, y: 200 }; } : undefined });
        });
      }, { pad: 8 });
      // 武将技
      const free = instantBuild(s, g.faction);
      const learnable = SKILLS.filter((sk) => !g.skills.includes(sk.id) && (free || (g.lv >= sk.req.lv - 2 && (!sk.req.wu || g.wu >= sk.req.wu - 8) && (!sk.req.zhi || g.zhi >= sk.req.zhi - 8))));
      c.card((k) => {
        k.text(`武将技（${g.skills.length}/${MAX_SKILLS}）`, { size: 15, bold: true, color: C.gold, gapAfter: 4 });
        if (!g.skills.length) k.dim('尚未学会任何武将技');
        for (const sid of g.skills) { const d = SKILLS[sid]!; k.text(d.name, { size: 15, bold: true, color: d.color, gapAfter: 0 }); k.text(`技力${d.cost} 冷却${d.cd}s｜${d.desc}`, { size: 12, color: C.dim, lh: 17 }); }
        if (canEdit && g.skills.length < MAX_SKILLS) {
          k.btn('传授新技…', () => ui.push(pickLayer('skill-pick', '传授新技（耗金，需满足条件）', learnable.slice(0, free ? 60 : 24).map((d) => { const cl = canLearn(g, d.id, free); return { label: `${d.name}　${free ? '免费' : skillLearnCost(d.id) + '金'}`, sub: cl.ok ? d.desc : cl.why, value: d.id, disabled: !cl.ok, color: d.color }; }), undefined, (v) => { ui.pop('skill-pick'); res(cmdLearn(s, g.id, v)); }, () => ui.pop('skill-pick'))), { h: 42, size: 14 });
        }
      }, { pad: 8 });
      if ((canEdit && city) || (sandboxOf(s) && mine)) {
        c.btns([
          ...(sandboxOf(s) && mine ? [{ label: g.lv >= MAX_LEVEL ? '已满级' : '一键满级', tap: () => res(cmdMaxLevel(s, g.id)), o: { primary: true, disabled: g.lv >= MAX_LEVEL } }] : []),
          ...(canEdit && city ? [{ label: '任命为太守', tap: () => res(cmdGovernor(s, city.id, g.id)) }, { label: `赏金 ${COST.reward}`, tap: () => res(cmdReward(s, city.id, g.id, { gold: COST.reward })) }] : []),
        ], { h: 42 });
      }
    },
  ]);
  void cityDef;
}

function loreTab(app: MiniApp, f: Flow, gid: number): void {
  const s = app.state;
  const g = s.generals[gid]!;
  const lore = loreOf(gid);
  const sk = lore.exclusiveSkill !== undefined ? SKILLS[lore.exclusiveSkill]! : null;
  const pr = ambitionProgress(s, g);
  const known = lore.relations.filter((r) => s.generals[r.with]!.status !== 'unborn');
  f.card((c) => c.text(lore.bio, { size: 15, lh: 25, serif: true }), { pad: 10 });
  f.card((c) => {
    c.text('性格', { size: 15, bold: true, color: C.gold, gapAfter: 2 });
    for (const t of lore.traits) c.text(`${t}：${TRAIT_DESC[t]}`, { size: 13, color: C.text, lh: 19 });
  }, { pad: 8 });
  f.card((c) => {
    c.text('志向', { size: 15, bold: true, color: C.gold, gapAfter: 2 });
    c.text(lore.ambition.text, { size: 14 });
    if (g.ambitionDone) c.text(`已达成${sk ? `，领悟专属技「${sk.name}」` : ''}`, { size: 14, color: C.good });
    else { c.bar(Math.min(1, pr.cur / pr.need), C.gold, 8); c.text(`${pr.cur}/${pr.need}`, { size: 12, color: C.dim }); if (sk) c.text(`达成后：忠诚 +20，解锁专属武将技「${sk.name}」——${sk.desc}`, { size: 12, color: C.dim, lh: 18 }); }
  }, { pad: 8 });
  f.section('关系');
  if (!known.length) f.dim('暂无已知的亲族、师徒、同袍或旧怨。');
  for (const r of known) {
    const o = s.generals[r.with]!;
    genRow(app, f, o, `${r.role} · ${REL_NAME[r.kind]}　${r.note}（${REL_EFFECT[r.kind]}）`, undefined, () => app.openGeneral(r.with));
  }
  f.section('台词');
  f.card((c) => {
    for (const k of ['enter', 'sortie', 'skill', 'captured', 'fall'] as const) c.text(`${{ enter: '登场', sortie: '出战', skill: '施技', captured: '被俘', fall: '败亡' }[k]}　「${lore.lines[k]}」`, { size: 13, serif: true, lh: 19 });
  }, { pad: 8 });
}

// ---------------- 武将总览 ----------------
type SortKey = 'lv' | 'wu' | 'zhi' | 'troops' | 'loyalty';
export function openGeneralList(app: MiniApp): void {
  const ui = app.ui;
  let sortKey: SortKey = 'lv';
  ui.push(sheetLayer('genlist', () => {
    const s = app.state;
    return {
      title: '武将总览', scrollId: 'genlist', onClose: () => ui.pop('genlist'),
      body: (f) => {
        f.gap = 6;
        f.btns(([['lv', '按等级'], ['wu', '按武力'], ['zhi', '按智力'], ['loyalty', '按忠诚'], ['troops', '按兵力']] as Array<[SortKey, string]>).map(([k, l]) => ({ label: l, tap: () => { sortKey = k; }, o: { active: sortKey === k } })), { h: 40, minW: 90 });
        if (sandboxOf(s)) f.btn('体验模式：全国武将全部满级', () => { const r = cmdMaxLevelAllLocal(app); app.toast(r.msg, !r.ok); }, { h: 40, size: 14 });
        const gens = s.generals.filter((g) => g.status === 'active' && g.faction === s.player).sort((a, b) => (sortKey === 'wu' ? effWu(s, b) - effWu(s, a) : sortKey === 'zhi' ? effZhi(s, b) - effZhi(s, a) : (b as unknown as Record<string, number>)[sortKey]! - (a as unknown as Record<string, number>)[sortKey]!));
        for (const g of gens) genRow(app, f, g, `${UNITS[g.unit]!.name} ${fmt(g.troops)} · 武${effWu(s, g)} 智${effZhi(s, g)} · 忠${Math.round(g.loyalty)} · ${g.skills.length}技 · ${g.armyId >= 0 ? '行军中' : cityDef(g.loc).name}`);
      },
    };
  }));
}

import { cmdMaxLevelAll } from '../../core/cheats';
function cmdMaxLevelAllLocal(app: MiniApp): CmdResult { const r = cmdMaxLevelAll(app.state); app.refresh(); return r; }
export type { GeneralState };
