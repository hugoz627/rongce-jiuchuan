/** 标题、新游戏、存档、设置界面。 */
import { App } from './app';
import { clear, h, modal } from './dom';
import { SCENARIOS } from '../data/scenarios';
import { FACTIONS } from '../data/factions';
import { CITIES, ROADS, WORLD_H, WORLD_W } from '../data/map';
import { GENERALS } from '../data/generals';
import { DIFFICULTY_INFO } from '../core/world';
import { Difficulty } from '../core/types';
import { portrait } from './portrait';
import { loreOf } from '../data/lore';
import { SLOT_IDS, slotMeta, readSlot, writeSlot, deleteSlot, serialize, deserialize } from '../core/save';
import { audio } from './audio';
import { saveSettings } from './settings';
import { SHORTCUTS } from './help';
import { STORY_OF } from '../data/quests';
import { sandboxPicker } from './direct';
import { SANDBOX_SLOT_IDS } from '../core/save';

export function buildTitle(app: App): HTMLElement {
  const el = h('div', { class: 'screen', id: 'title' });
  const canvas = h('canvas');
  el.appendChild(canvas);
  const g = canvas.getContext('2d')!;
  let raf = 0;
  const stars = Array.from({ length: 90 }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 600) / 1000, r: 0.5 + ((i * 31) % 10) / 10 }));
  const draw = (t: number) => {
    if (!el.isConnected) { cancelAnimationFrame(raf); return; }
    const W = (canvas.width = el.clientWidth);
    const H = (canvas.height = el.clientHeight);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#080a12'); sky.addColorStop(0.55, '#1c2238'); sky.addColorStop(1, '#3a2a28');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (const s of stars) { g.fillStyle = `rgba(255,248,220,${0.4 + 0.4 * Math.sin(t / 700 + s.x * 20)})`; g.fillRect(s.x * W, s.y * H, s.r, s.r); }
    g.fillStyle = 'rgba(240,214,138,0.9)'; g.beginPath(); g.arc(W * 0.8, H * 0.2, 46, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,24,40,0.9)'; g.beginPath(); g.arc(W * 0.8 + 14, H * 0.2 - 8, 42, 0, 7); g.fill();
    for (let layer = 0; layer < 4; layer++) {
      g.fillStyle = ['#262c46', '#1d2338', '#151a2c', '#0e1220'][layer]!;
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) g.lineTo(x, H * (0.62 + layer * 0.07) - (Math.sin(x * 0.006 + layer * 1.7) * 60 + Math.sin(x * 0.017 + layer) * 24) * (1.1 - layer * 0.2));
      g.lineTo(W, H); g.closePath(); g.fill();
    }
    // 军旗
    for (let i = 0; i < 6; i++) {
      const bx = W * (0.12 + i * 0.15); const by = H * 0.82 + (i % 2) * 14;
      g.strokeStyle = '#0a0a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 90); g.stroke();
      g.fillStyle = FACTIONS[i]!.color;
      g.beginPath(); g.moveTo(bx, by - 90); g.lineTo(bx + 44 + Math.sin(t / 300 + i) * 6, by - 78 + Math.sin(t / 250 + i) * 3); g.lineTo(bx, by - 58); g.closePath(); g.fill();
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  const hasSave = SLOT_IDS.some((id) => slotMeta(localStorage, id)?.meta);
  const menu = h('div', { class: 'menu' },
    h('button', { class: 'primary', id: 'btn-new', onclick: () => { app.sfx('ok'); app.showNewGame(); } }, '新的征程'),
    h('button', { id: 'btn-load', onclick: () => { app.sfx('click'); openSaveDialog(app, 'load'); } }, hasSave ? '读取存档' : '读取存档'),
    h('button', { id: 'btn-import', onclick: () => { app.sfx('click'); importFile(app); } }, '导入存档'),
    h('button', { id: 'btn-direct', onclick: () => { app.sfx('click'); app.openDirect(); } }, '直接体验'),
    h('button', { id: 'btn-settings', onclick: () => { app.sfx('click'); openSettings(app); } }, '游戏设置'),
    h('button', { id: 'btn-help', onclick: () => { app.sfx('click'); app.openHelp(); } }, '帮助'));
  el.appendChild(h('div', { class: 'title-box' }, h('div', { class: 'title-logo' }, '戎策九川'), h('div', { class: 'title-sub' }, '九 川 逐 鹿 · 一 统 天 下'), menu));
  el.appendChild(h('div', { class: 'title-foot' }, '单机网页策略游戏 · 世界观、人物、美术与音乐均为原创 · 点击任意处启用音乐'));
  return el;
}

export function buildNewGame(app: App): HTMLElement {
  let scIdx = 0;
  let fac = SCENARIOS[0]!.factions[0]!;
  let diff: Difficulty = 'normal';
  const picker = sandboxPicker();
  const el = h('div', { class: 'screen', id: 'newgame', style: { background: 'radial-gradient(circle at 50% 30%, #1c2236, #090b10)', display: 'flex', flexDirection: 'column' } });
  const head = h('div', { class: 'row', style: { padding: '14px 24px', borderBottom: '1px solid #4b4130' } }, h('h1', { style: { fontSize: '30px' } }, '择剧本 · 选势力'), h('div', { class: 'grow' }),
    h('button', { id: 'btn-back', onclick: () => app.showTitle() }, '返回'));
  const body = h('div', { class: 'row', style: { flex: '1', alignItems: 'stretch', padding: '14px 24px', gap: '16px', minHeight: '0' } });
  el.append(head, body);
  const render = () => {
    clear(body);
    const sc = SCENARIOS[scIdx]!;
    if (!sc.factions.includes(fac)) fac = sc.factions[0]!;
    const owners = sc.owners.split('').map((c) => c.charCodeAt(0) - 65);
    // 剧本
    const left = h('div', { class: 'col', style: { width: '300px', overflowY: 'auto' } }, ...SCENARIOS.map((s, i) => h('div', { class: 'card' + (i === scIdx ? ' sel' : ''), 'data-scenario': s.id, style: { cursor: 'pointer' }, onclick: () => { scIdx = i; render(); } },
      h('h3', {}, s.name), h('div', { class: 'dim' }, `星历 ${s.year} 年 · ${s.factions.length} 势力`), h('div', {}, s.summary), h('div', { class: 'dim', style: { fontSize: '12px', marginTop: '4px' } }, s.hint))));
    // 势力
    const mid = h('div', { class: 'col grow', style: { overflowY: 'auto', minWidth: '0' } },
      h('div', { class: 'dim', style: { lineHeight: '1.6' } }, sc.lore),
      h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' } }, ...sc.factions.map((fid) => {
        const f = FACTIONS[fid]!;
        const n = owners.filter((o) => o === fid).length;
        const ruler = GENERALS[f.ruler]!;
        return h('div', { class: 'card row' + (fid === fac ? ' sel' : ''), 'data-faction': fid, style: { cursor: 'pointer', alignItems: 'flex-start' }, onclick: () => { fac = fid; render(); } },
          portrait(ruler.id, 72, f.color),
          h('div', {}, h('div', {}, h('span', { class: 'fdot', style: { background: f.color } }), h('b', {}, f.name), h('span', { class: 'dim' }, `  ${n} 城`), STORY_OF[fid] ? h('span', { class: 'tag', style: { marginLeft: '6px', color: '#f0d68a', borderColor: '#8a7236' } }, `主线·${STORY_OF[fid]!.name}`) : null), h('div', { class: 'dim', style: { fontSize: '12px' } }, `君主 ${ruler.name}（${ruler.age}岁）· ${loreOf(ruler.id).traits.join('、')}`),
            h('div', { style: { fontSize: '12px', marginTop: '3px' } }, STORY_OF[fid]?.theme ?? f.desc)));
      })));
    // 预览与难度
    const prev = h('canvas', { width: 300, height: 190, style: { border: '1px solid #5a4f38', borderRadius: '4px', background: '#0b0e14' } });
    const pg = prev.getContext('2d')!;
    const k = 300 / WORLD_W;
    pg.fillStyle = '#1d2a22'; pg.fillRect(0, 0, 300, 190);
    pg.strokeStyle = '#6b5a3a'; pg.lineWidth = 1;
    for (const [a, b] of ROADS) { pg.beginPath(); pg.moveTo(CITIES[a]!.x * k, CITIES[a]!.y * k * (190 / (WORLD_H * k))); pg.lineTo(CITIES[b]!.x * k, CITIES[b]!.y * k * (190 / (WORLD_H * k))); pg.stroke(); }
    for (const c of CITIES) { pg.fillStyle = FACTIONS[owners[c.id]!]!.color; pg.beginPath(); pg.arc(c.x * k, c.y * k * (190 / (WORLD_H * k)), c.id === 0 ? 4 : 4.5, 0, 7); pg.fill(); pg.strokeStyle = owners[c.id] === fac ? '#fff' : '#000'; pg.lineWidth = owners[c.id] === fac ? 2 : 1; pg.stroke(); }
    const rightScroll = h('div', { class: 'col', style: { overflowY: 'auto', minHeight: '0', flex: '1' } }, prev,
      h('div', { class: 'card col' }, h('b', {}, '难度'), ...(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => h('label', { class: 'row', style: { cursor: 'pointer' } },
        h('input', { type: 'radio', name: 'diff', value: d, checked: d === diff, onchange: () => { diff = d; render(); } }), h('b', { style: { whiteSpace: 'nowrap', flex: 'none' } }, DIFFICULTY_INFO[d]!.name), h('span', { class: 'dim', style: { fontSize: '12px' } }, DIFFICULTY_INFO[d]!.desc))),
        h('div', { class: 'dim', id: 'diff-bonus', style: { fontSize: '12px', lineHeight: '1.6' } }, h('div', {}, `「${DIFFICULTY_INFO[diff].name}」下敌方实际的加成与限制：`), ...DIFFICULTY_INFO[diff].bonus.map((x) => h('div', {}, '· ' + x)))),
      h('div', { class: 'card' }, h('div', { class: 'dim' }, '已选择'), h('div', {}, h('span', { class: 'fdot', style: { background: FACTIONS[fac]!.color } }), h('b', {}, FACTIONS[fac]!.name), `（${sc.name}）`), h('div', { class: 'dim', style: { fontSize: '12px' } }, `“${FACTIONS[fac]!.motto}”`)),
      picker.el);
    const right = h('div', { class: 'col', style: { width: '320px', minHeight: '0' } }, rightScroll,
      h('button', { class: 'primary', id: 'btn-start', style: { padding: '12px', fontSize: '18px', flex: 'none' }, onclick: () => app.startNewGame(sc.id, fac, diff, picker.get()) }, '踏上征程'));
    body.append(left, mid, right);
  };
  render();
  return el;
}

// ---------------- 存档对话框 ----------------
export function downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function importFile(app: App): void {
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, id: 'import-file' }) as HTMLInputElement;
  inp.onchange = async () => {
    const f = inp.files?.[0];
    inp.remove();
    if (!f) return;
    const text = await f.text();
    const r = deserialize(text);
    if (!r.ok) { app.toast('导入失败：' + r.error, true); app.sfx('err'); return; }
    app.loadState(r.state);
    app.toast('存档导入成功。');
  };
  document.body.appendChild(inp);
  inp.click();
}

export function openSaveDialog(app: App, mode: 'save' | 'load'): void {
  const body = h('div', { class: 'col' });
  const m = modal(app.root, mode === 'save' ? '存档' : '读取存档', body, { width: 800, id: 'saves', buttons: h('div', { class: 'row' },
    h('button', { id: 'btn-import2', onclick: () => importFile(app) }, '导入存档文件…'),
    mode === 'save' && app.state ? h('button', { id: 'btn-export', onclick: () => { downloadText(`戎策九川-星历${app.state.year}年${app.state.month}月.json`, serialize(app.state, '导出')); app.toast('已导出存档文件。'); } }, '导出当前存档') : null,
    h('button', { onclick: () => m.close() }, '关闭')) });
  const render = () => {
    clear(body);
    const grid = h('div', { class: 'savegrid' });
    const inSbx = !!app.state?.sandbox?.on;
    for (const id of [...SLOT_IDS, ...SANDBOX_SLOT_IDS] as string[]) {
      const info = slotMeta(localStorage, id);
      const label = id === 'auto' ? '自动存档 A' : id === 'auto2' ? '自动存档 B' : id === 'xauto' ? '体验自动存档' : id.startsWith('x') ? `体验存档位 ${id.slice(1)}` : `存档位 ${id}`;
      const auto = id.endsWith('auto') || id === 'auto2';
      const sbxSlot = id.startsWith('x');
      const desc = !info ? h('span', { class: 'dim' }, '（空）') : info.error ? h('span', { class: 'bad', title: info.error }, '存档已损坏：' + info.error) :
        h('div', {}, h('div', {}, `${FACTIONS[info.meta!.faction]!.name} · 星历${info.meta!.year}年${info.meta!.month}月`), h('div', { class: 'dim', style: { fontSize: '12px' } }, `${SCENARIOS[info.meta!.scenarioId]?.name ?? ''} · ${info.meta!.cities} 城 · ${new Date(info.meta!.savedAt).toLocaleString('zh-CN')}`));
      grid.appendChild(h('div', { class: 'card col', 'data-slot': id },
        h('div', { class: 'row' }, h('b', {}, label), info?.meta?.sandbox || sbxSlot ? h('span', { class: 'tag sbx-tag', style: { color: '#9fd6ff', borderColor: '#9fd6ff' } }, '体验') : null, h('div', { class: 'grow' }), info ? h('button', { class: 'small', title: '删除', onclick: () => { deleteSlot(localStorage, id); render(); } }, '删除') : null),
        desc,
        h('div', { class: 'row' },
          mode === 'save' && !auto && sbxSlot === inSbx ? h('button', { class: 'primary small', 'data-act': 'save', onclick: () => { const r = writeSlot(localStorage, id, app.state); if (r.ok) { app.toast('存档成功。'); render(); } else app.toast(r.error!, true); } }, '保存到此') : null,
          mode === 'load' && info?.meta ? h('button', { class: 'primary small', 'data-act': 'load', onclick: () => { const r = readSlot(localStorage, id); if (r && r.ok) { m.close(); app.loadState(r.state); app.toast('读档成功。'); } else app.toast(r && !r.ok ? r.error : '读取失败', true); } }, '读取') : null,
          info && !info.error ? h('button', { class: 'small', onclick: () => { const t = localStorage.getItem('rongce.save.' + id); if (t) downloadText(`戎策九川-${label}.json`, t); } }, '导出') : null)));
    }
    body.appendChild(grid);
  };
  render();
}

export function openSettings(app: App): void {
  const st = app.settings;
  const mus = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: st.musicVol, id: 'set-music', oninput: (e: Event) => { st.musicVol = Number((e.target as HTMLInputElement).value); audio.setVolumes(st.musicVol, st.sfxVol); saveSettings(st); } });
  const sfx = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: st.sfxVol, id: 'set-sfx', oninput: (e: Event) => { st.sfxVol = Number((e.target as HTMLInputElement).value); audio.setVolumes(st.musicVol, st.sfxVol); saveSettings(st); }, onchange: () => audio.sfx('hit') });
  const spd = h('select', { id: 'set-speed', onchange: (e: Event) => { st.speed = Number((e.target as HTMLSelectElement).value) as any; saveSettings(st); } }, ...[1, 2, 4, 8].map((v) => h('option', { value: v, selected: st.speed === v }, `${v}x`)));
  const q = h('select', { id: 'set-quality', onchange: (e: Event) => { st.quality = (e.target as HTMLSelectElement).value as any; if (app.mapView) app.mapView.quality = st.quality; saveSettings(st); } },
    ...[['low', '低（特效精简）'], ['medium', '中'], ['high', '高（完整特效）']].map(([v, l]) => h('option', { value: v, selected: st.quality === v }, l)));
  const fps = h('input', { type: 'checkbox', id: 'set-fps', checked: st.showFps, onchange: (e: Event) => { st.showFps = (e.target as HTMLInputElement).checked; saveSettings(st); } });
  const as = h('input', { type: 'checkbox', id: 'set-autosave', checked: st.autoSave, onchange: (e: Event) => { st.autoSave = (e.target as HTMLInputElement).checked; saveSettings(st); } });
  const ir = h('input', { type: 'checkbox', id: 'set-idle', checked: st.idleRemind, onchange: (e: Event) => { st.idleRemind = (e.target as HTMLInputElement).checked; saveSettings(st); } });
  const ip = h('input', { type: 'checkbox', id: 'set-idlepause', checked: st.idleAutoPause, onchange: (e: Event) => { st.idleAutoPause = (e.target as HTMLInputElement).checked; saveSettings(st); } });
  const m = modal(app.root, '游戏设置', h('div', { class: 'col' },
    h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '音乐音量'), mus),
    h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '音效音量'), sfx),
    h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '默认游戏速度'), spd),
    h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '画质'), q),
    h('div', { class: 'row' }, h('span', { style: { width: '130px' } }, '显示帧率与单位数'), fps),
    h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '每季度自动存档'), as),
    h('div', { class: 'row' }, h('span', { style: { width: '160px' } }, '月末提醒空闲武将'), ir, h('span', { class: 'dim', style: { fontSize: '12px' } }, '亲自管理的城里还有人没行动时提示')),
    h('div', { class: 'row' }, h('span', { style: { width: '160px' } }, '提醒时自动暂停'), ip),
    app.state ? h('div', { class: 'row' }, h('span', { style: { width: '120px' } }, '体验模式'), h('button', { id: 'btn-set-sbx', onclick: () => { m.close(); app.openSandbox(); } }, app.state.sandbox?.on ? '调整开关…' : '开启…')) : null,
    h('hr', { style: { width: '100%', borderColor: '#333' } }),
    h('div', { class: 'dim' }, '快捷键：' + SHORTCUTS.slice(0, 6).map(([k, v]) => `${k} ${v.split('（')[0]}`).join('；') + '……（完整列表见“帮助”）')), { width: 520, id: 'settings', buttons: h('button', { class: 'primary', onclick: () => m.close() }, '完成') });
}
