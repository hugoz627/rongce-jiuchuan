/** 出征 / 调动：选目标、挑武将、随军粮兵（调动时）。既用于独立页面，也嵌在城池页的“出征/调动”标签里。 */
import type { MiniApp } from '../app';
import { effWu, effZhi, generalsInCity, troopCap } from '../../core/world';
import { armySpeed, dispatchArmy, planPath } from '../../core/campaign';
import { CITIES, roadLength } from '../../data/map';
import { FACTIONS } from '../../data/factions';
import { UNITS } from '../../data/units';
import { fmt } from '../../ui/dom';
import { C } from '../theme';
import type { Flow } from '../ui';
import { pickLayer, sheetLayer } from '../widgets';

export class ExpeditionForm {
  picked = new Set<number>();
  target: number;
  food = 0;
  reserve = 0;
  constructor(private app: MiniApp, public fromId: number, preset?: number) {
    const s = app.state;
    const targets = this.targets();
    this.target = preset ?? targets.find(({ c }) => s.cities[c.id]!.owner !== s.player)?.c.id ?? targets[0]!.c.id;
  }
  private targets() { return CITIES.filter((c) => c.id !== this.fromId).map((c) => ({ c, d: Math.hypot(c.x - CITIES[this.fromId]!.x, c.y - CITIES[this.fromId]!.y) })).sort((a, b) => a.d - b.d); }
  own(): boolean { return this.app.state.cities[this.target]!.owner === this.app.state.player; }

  chooseTarget(): void {
    const { app } = this; const s = app.state; const ui = app.ui;
    ui.push(pickLayer('exp-pick', '选择目标城池', this.targets().map(({ c }) => {
      const o = s.cities[c.id]!;
      return { label: `${c.name} — ${FACTIONS[o.owner]!.name}${o.owner === s.player ? '（我方·调动）' : '（出征）'}`, sub: c.region, value: c.id, color: o.owner === s.player ? C.good : C.text };
    }), this.target, (v) => { this.target = v; ui.pop('exp-pick'); }, () => ui.pop('exp-pick')));
  }

  summary(): string {
    const s = this.app.state;
    const ids = [...this.picked];
    return ids.length ? `已选 ${ids.length} 将 · ${fmt(ids.reduce((a, g) => a + s.generals[g]!.troops, 0))} 兵` : '请选择出动的武将（至多 7 名）';
  }

  go(onDone: () => void): void {
    const { app } = this; const s = app.state;
    const own = this.own();
    const rr = dispatchArmy(s, this.fromId, [...this.picked], this.target, { food: own ? this.food : 0, reserve: own ? this.reserve : 0 });
    app.toast(rr.msg, !rr.ok); app.sfx(rr.ok ? 'move' : 'err');
    if (rr.ok) { this.picked.clear(); this.food = 0; this.reserve = 0; app.refresh(); onDone(); }
  }

  draw(f: Flow): void {
    const { app } = this; const s = app.state; const ui = app.ui;
    const city = s.cities[this.fromId]!;
    const gens = generalsInCity(s, this.fromId, city.owner);
    const own = this.own();
    f.row(54, (r) => {
      ui.text('目标城池', r.x + 12, r.y + 17, { size: 13, color: C.dim });
      const o = s.cities[this.target]!;
      ui.text(`${CITIES[this.target]!.name} — ${FACTIONS[o.owner]!.name}${own ? '（我方·调动）' : '（出征）'}`, r.x + 12, r.y + 38, { size: 17, bold: true, color: own ? C.good : C.gold });
      ui.text('更换 ›', r.x + r.w - 14, r.y + 27, { size: 15, color: C.gold, align: 'right' });
    }, () => this.chooseTarget());
    const ids = [...this.picked];
    const path = planPath(s, s.player, this.fromId, this.target);
    const troops = ids.reduce((a, g) => a + s.generals[g]!.troops, 0);
    let days = 0;
    if (path) for (let i = 0; i + 1 < path.length; i++) days += roadLength(path[i]!, path[i + 1]!);
    const spd = ids.length ? armySpeed(s, { generals: ids } as never) : 14;
    f.text(path ? `路线：${path.map((p) => CITIES[p]!.name).join(' → ')}\n约 ${Math.ceil(days / spd)} 日 ｜ 兵力 ${fmt(troops)} ｜ 需口粮 ${fmt(Math.round(troops * 0.2))}` : '无路可达', { size: 13, color: C.dim });
    if (own) {
      f.dim('随军附带（金钱已是全国通用的国库；只运粮、兵可直接用“运输”，不占武将）：');
      f.stepper('粮草', this.food, 0, Math.floor(city.food), 50, (v) => { this.food = v; }, { fmt: (v) => fmt(v) });
      f.stepper('预备兵', this.reserve, 0, Math.floor(city.reserve), 50, (v) => { this.reserve = v; }, { fmt: (v) => fmt(v) });
    }
    f.section(`城中武将（${gens.length}）`);
    if (!gens.length) f.dim('城中没有可出动的武将。');
    // 横屏两列：一屏能看到更多武将
    const cell = (g: (typeof gens)[number]) => (c: Flow) => {
      const on = this.picked.has(g.id);
      c.row(58, (r) => {
        app.portraits.draw(ui.g, g.id, r.x + 6, r.y + 6, 46, { color: FACTIONS[g.faction]?.color });
        ui.text(`${g.name}  Lv${g.lv}`, r.x + 60, r.y + 18, { size: 15, bold: true });
        ui.text(`${UNITS[g.unit]!.name} ${fmt(g.troops)}/${fmt(troopCap(s, g))}`, r.x + 60, r.y + 37, { size: 12, color: C.dim });
        ui.text(`武${effWu(s, g)} 智${effZhi(s, g)}`, r.x + 60, r.y + 51, { size: 11, color: C.dim });
        ui.box({ x: r.x + r.w - 34, y: r.y + 15, w: 26, h: 26 }, on ? C.primary : '#1b2030', on ? C.gold : C.btnLine, 6);
        if (on) ui.check(r.x + r.w - 21, r.y + 28, 9, C.gold);
      }, () => { if (on) this.picked.delete(g.id); else if (this.picked.size >= 7) app.toast('每支部队最多 7 名武将', true); else this.picked.add(g.id); }, { sel: on });
    };
    for (let i = 0; i < gens.length; i += 2) {
      const pair = gens.slice(i, i + 2);
      f.cols([1, 1], pair.length === 2 ? [cell(pair[0]!), cell(pair[1]!)] : [cell(pair[0]!), () => {}], 8);
    }
  }
}

export function openExpedition(app: MiniApp, fromId: number, presetTarget?: number): void {
  const ui = app.ui;
  const form = new ExpeditionForm(app, fromId, presetTarget);
  const id = 'expedition';
  const close = () => ui.pop(id);
  ui.push(sheetLayer(id, () => ({
    title: `出兵 · 自${CITIES[fromId]!.name}`, scrollId: 'exp', onClose: close,
    footer: (u, r) => {
      u.text(form.summary(), r.x + 8, r.y + r.h / 2, { size: 14, color: C.dim });
      u.button({ x: r.x + r.w - 170, y: r.y + 4, w: 170, h: r.h - 8 }, form.own() ? '出发（调动）' : '出发（出征）', () => form.go(close), { primary: true, size: 18 });
    },
    body: (f) => { f.gap = 8; form.draw(f); },
  })));
}
