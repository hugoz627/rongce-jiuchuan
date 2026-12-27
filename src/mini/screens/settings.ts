/** 设置页：音量、画质档位、默认速度、自动存档与提醒。 */
import type { MiniApp } from '../app';
import { audio } from '../../ui/audio';
import { C } from '../theme';
import { sheetLayer } from '../widgets';

export function openSettings(app: MiniApp): void {
  const ui = app.ui; const st = app.settings;
  ui.push(sheetLayer('settings', () => ({
    title: '游戏设置', scrollId: 'settings', onClose: () => ui.pop('settings'),
    body: (f) => {
      f.gap = 8;
      f.section('声音');
      f.stepper('音乐音量', Math.round(st.musicVol * 100), 0, 100, 5, (v) => { st.musicVol = v / 100; app.saveSettings(); }, { quick: false, fmt: (v) => `${v}%` });
      f.stepper('音效音量', Math.round(st.sfxVol * 100), 0, 100, 5, (v) => { st.sfxVol = v / 100; app.saveSettings(); audio.sfx('hit'); }, { quick: false, fmt: (v) => `${v}%` });
      f.section('画质与性能');
      f.segment('画质档位（影响像素倍率与战斗特效）', ['低', '中', '高'], ['low', 'medium', 'high'].indexOf(st.quality), (i) => { st.quality = (['low', 'medium', 'high'] as const)[i]!; app.saveSettings(); app.toast(`画质：${['低（特效精简）', '中', '高（完整特效）'][i]}`); });
      f.dim('战斗中若持续掉帧会自动再降一级像素倍率。同屏单位很多或手机发热时请选“低”。');
      f.toggle('显示帧率与单位数', st.showFps, (v) => { st.showFps = v; app.saveSettings(); });
      f.section('游戏');
      f.segment('默认游戏速度', ['1x', '2x', '4x', '8x'], [1, 2, 4, 8].indexOf(st.speed), (i) => { st.speed = ([1, 2, 4, 8] as const)[i]!; app.saveSettings(); });
      f.toggle('每季度自动存档', st.autoSave, (v) => { st.autoSave = v; app.saveSettings(); });
      f.toggle('月末提醒空闲武将', st.idleRemind, (v) => { st.idleRemind = v; app.saveSettings(); }, '亲自管理的城里还有人没行动时提示');
      f.toggle('提醒时自动暂停', st.idleAutoPause, (v) => { st.idleAutoPause = v; app.saveSettings(); });
      if (app.state) f.btn(app.state.sandbox?.on ? '体验模式：调整开关…' : '体验模式：开启…', () => { ui.pop('settings'); app.openSandbox(); });
      f.section('设备');
      const i = app.env.info;
      f.dim(`${i.model || '（未知机型）'} · ${i.system} · 基础库 ${i.sdk} · 窗口 ${Math.round(app.env.W)}×${Math.round(app.env.H)} @${app.env.pixelRatio}x · 实际像素倍率 ${app.ui.dpr}`);
      void C;
    },
  })));
}
