/** 存档页：存/读/删，导入导出（文件传输助手 / 聊天文件 / 剪贴板）。 */
import type { MiniApp } from '../app';
import { SLOT_IDS, SANDBOX_SLOT_IDS, deleteSlot, deserialize, readSlot, serialize, slotMeta, writeSlot } from '../../core/save';
import { FACTIONS } from '../../data/factions';
import { SCENARIOS } from '../../data/scenarios';
import { C } from '../theme';
import { dialogLayer, sheetLayer } from '../widgets';

const labelOf = (id: string) => (id === 'auto' ? '自动存档 A' : id === 'auto2' ? '自动存档 B' : id === 'xauto' ? '体验自动存档' : id.startsWith('x') ? `体验存档位 ${id.slice(1)}` : `存档位 ${id}`);

/** 导出：先试分享文件，不行就复制到剪贴板 */
export async function exportText(app: MiniApp, name: string, text: string): Promise<void> {
  if (await app.env.shareTextFile(name, text)) { app.toast('已生成存档文件，请在弹出的页面里选择“文件传输助手”或好友保存。'); return; }
  if (await app.env.setClipboard(text)) { app.toast(`已复制存档文本到剪贴板（${Math.round(text.length / 1024)}KB）。粘贴到备忘录或网页版“导入”即可。`); return; }
  app.toast('导出失败：此环境不支持分享文件或写剪贴板。', true);
}

/** 导入：优先从聊天选 .json 文件，其次读剪贴板；都经过 deserialize 校验 */
export async function importSave(app: MiniApp): Promise<void> {
  let text = await app.env.chooseTextFile();
  let from = '聊天文件';
  if (text === null) { text = await app.env.getClipboard(); from = '剪贴板'; }
  if (text === null || !text.trim()) { app.toast('没有读到存档：请先把网页版导出的 .json 发到“文件传输助手”后选择，或把存档文本复制到剪贴板。', true); return; }
  const r = deserialize(text);
  if (!r.ok) { app.toast(`导入失败（来自${from}）：${r.error}`, true); app.sfx('err'); return; }
  app.ui.pop('saves');
  app.loadState(r.state);
  app.toast(`存档导入成功（来自${from}）。`);
}

export function openSaves(app: MiniApp, mode: 'save' | 'load'): void {
  const ui = app.ui; const kv = app.env.kv;
  const inSbx = !!app.state?.sandbox?.on;
  // 槽位概要要解析整份存档，绘制时不能每帧重算：缓存，写入/删除后清空
  const cache = new Map<string, ReturnType<typeof slotMeta>>();
  const infoOf = (id: string) => { if (!cache.has(id)) cache.set(id, slotMeta(kv, id)); return cache.get(id)!; };
  ui.push(sheetLayer('saves', () => ({
    title: mode === 'save' ? '存档' : '读取存档', scrollId: 'saves', onClose: () => ui.pop('saves'),
    right: (u, r) => {
      const w = Math.min(120, (r.w - 8) / (mode === 'save' && app.state ? 2 : 1));
      let x = r.x + r.w - w;
      u.button({ x, y: r.y, w, h: 40 }, '导入存档', () => void importSave(app), { size: 14 });
      if (mode === 'save' && app.state) { x -= w + 8; u.button({ x, y: r.y, w, h: 40 }, '导出当前', () => void exportText(app, `戎策九川-星历${app.state.year}年${app.state.month}月.json`, serialize(app.state, '导出')), { size: 14 }); }
    },
    body: (f) => {
      f.gap = 8;
      f.dim('存档保存在本机微信的本地存储里（单份上限 1MB，总量 10MB）；换手机或重装前请先“导出”。网页版导出的 .json 可直接导入。');
      const ids = [...SLOT_IDS, ...SANDBOX_SLOT_IDS] as string[];
      for (const id of ids) {
        const info = infoOf(id);
        const auto = id.endsWith('auto') || id === 'auto2';
        const sbxSlot = id.startsWith('x');
        const btns: Array<{ label: string; tap: () => void; o?: { primary?: boolean; danger?: boolean } }> = [];
        if (mode === 'save' && !auto && sbxSlot === inSbx && app.state) btns.push({ label: '保存', o: { primary: true }, tap: () => { const r = writeSlot(kv, id, app.state); if (r.ok) { cache.clear(); app.toast('存档成功。'); app.sfx('ok'); } else app.toast(r.error!, true); } });
        if (mode === 'load' && info?.meta) btns.push({ label: '读取', o: { primary: true }, tap: () => { const r = readSlot(kv, id); if (r && r.ok) { ui.pop('saves'); app.loadState(r.state); app.toast('读档成功。'); } else app.toast(r && !r.ok ? r.error : '读取失败', true); } });
        if (info && !info.error) btns.push({ label: '导出', tap: () => { const t = kv.getItem('rongce.save.' + id); if (t) void exportText(app, `戎策九川-${labelOf(id)}.json`, t); } });
        if (info) btns.push({ label: '删除', tap: () => ui.push(dialogLayer('del-slot', { title: '删除存档', width: 380, body: (b) => b.text(`确定删除“${labelOf(id)}”？此操作不可恢复。`), buttons: [{ label: '取消', tap: () => ui.pop('del-slot') }, { label: '删除', o: { danger: true }, tap: () => { deleteSlot(kv, id); cache.clear(); ui.pop('del-slot'); } }] })) });
        f.card((c) => {
          c.cols([5, 4], [
            (a) => {
              a.text(labelOf(id) + (sbxSlot ? '  · 体验' : ''), { size: 16, bold: true, color: sbxSlot ? C.blue : C.text, gapAfter: 2 });
              if (!info) a.dim('（空）');
              else if (info.error) a.text('存档已损坏：' + info.error, { size: 13, color: C.bad });
              else { a.text(`${FACTIONS[info.meta!.faction]!.name} · 星历${info.meta!.year}年${info.meta!.month}月`, { size: 14, gapAfter: 2 }); a.dim(`${SCENARIOS[info.meta!.scenarioId]?.name ?? ''} · ${info.meta!.cities} 城 · ${new Date(info.meta!.savedAt).toLocaleString('zh-CN')}`, 12); }
            },
            (a) => { if (btns.length) a.btns(btns, { h: 38, minW: 68, maxW: 96 }); },
          ]);
        });
      }
    },
  })));
}
