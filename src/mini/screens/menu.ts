/** 大地图右上角“菜单”，以及“出兵攻打”的出发城选择。 */
import type { MiniApp } from '../app';
import { generalsInCity, isHostile, ownerCities } from '../../core/world';
import { CITIES } from '../../data/map';
import { fmt } from '../../ui/dom';
import { dialogLayer, pickLayer } from '../widgets';

export function openMenu(app: MiniApp): void {
  const ui = app.ui;
  if (ui.has('menu')) { ui.pop('menu'); return; }
  app.setSpeed(0);
  const go = (fn: () => void) => () => { ui.pop('menu'); fn(); };
  ui.push(dialogLayer('menu', {
    title: '菜单', width: 560, closable: true,
    body: (f) => {
      f.btns([
        { label: '内政', tap: go(() => app.openCurrentCity()), o: { primary: true } },
        { label: '武将', tap: go(() => app.openGeneralList()) },
        { label: '任务', tap: go(() => app.openQuests()) },
        { label: '势力', tap: go(() => app.openFactions()) },
        { label: '存档', tap: go(() => app.openSaves('save')) },
        { label: '读档', tap: go(() => app.openSaves('load')) },
        { label: '设置', tap: go(() => app.openSettings()) },
        { label: '帮助', tap: go(() => app.openHelp()) },
        { label: '战报', tap: go(() => app.openLog()) },
        { label: '直接体验', tap: go(() => app.openDirect()) },
        { label: '体验模式', tap: go(() => app.openSandbox()) },
        { label: '返回标题', tap: go(() => confirmTitle(app)), o: { danger: true } },
      ], { minW: 120, h: 46 });
    },
    buttons: [],
  }));
}

function confirmTitle(app: MiniApp): void {
  const ui = app.ui;
  ui.push(dialogLayer('confirm-title', {
    title: '返回标题？', width: 420, closable: false,
    body: (f) => f.text('未存档的进度将会丢失。建议先存档。'),
    buttons: [
      { label: '先去存档', tap: () => { ui.pop('confirm-title'); app.openSaves('save'); } },
      { label: '返回标题', o: { danger: true }, tap: () => { ui.pop('confirm-title'); app.showTitle(); } },
      { label: '取消', tap: () => ui.pop('confirm-title') },
    ],
  }));
}

/** 出兵攻打：选择出发城池 */
export function attackFlow(app: MiniApp, target: number): void {
  const s = app.state; const ui = app.ui;
  const tc = s.cities[target]!;
  if (!isHostile(s, s.player, tc.owner)) { app.toast('与该势力处于停战状态，无法攻打。', true); return; }
  const mine = ownerCities(s, s.player).filter((c) => generalsInCity(s, c.id, s.player).length > 0)
    .sort((a, b) => Math.hypot(CITIES[a.id]!.x - CITIES[target]!.x, CITIES[a.id]!.y - CITIES[target]!.y) - Math.hypot(CITIES[b.id]!.x - CITIES[target]!.x, CITIES[b.id]!.y - CITIES[target]!.y));
  if (!mine.length) { app.toast('没有可出征的城池。', true); return; }
  ui.push(pickLayer('attack-from', `攻打${CITIES[target]!.name}：选择出发城池`, mine.slice(0, 8).map((c) => ({
    label: CITIES[c.id]!.name, sub: `驻将 ${generalsInCity(s, c.id, s.player).length}，兵 ${fmt(generalsInCity(s, c.id, s.player).reduce((a, g) => a + g.troops, 0))}`, value: c.id,
  })), undefined, (v) => { ui.pop('attack-from'); app.openExpedition(v, target); }, () => ui.pop('attack-from')));
}
