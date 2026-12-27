import { test, expect, Page } from '@playwright/test';
import { frame, layerIds, startMini, tapLabel, trackErrors, waitLayer, waitNoLayer, tapMark } from './helpers';

/** 逐个打开各面板并操作，断言没有脚本报错、版面没有越界 */
async function inside(page: Page, where: string): Promise<void> {
  await frame(page);
  const bad = await page.evaluate(() => {
    const u = (window as any).__mini.ui; const out: string[] = [];
    for (const h of u.hits) {
      const k = h.key as string; if (k.endsWith('|hot') || k.startsWith('scroll:') || h.quiet) continue;
      const r = h.clip ?? h.r;
      if (r.x < u.safe.l - 1 || r.x + r.w > u.W - u.safe.r + 1) out.push(`越出左右安全区：${k}`);
    }
    return out;
  });
  expect(bad, where).toEqual([]);
}

test.describe('各面板（844×390）', () => {
  test('内政八个标签、武将页、列表页', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2 });
    await page.evaluate(() => { const a = (window as any).__mini; a.openCurrentCity(); });
    await waitLayer(page, 'city');
    for (const tab of ['概览', '内政', '武将', '运输', '出征', '设施', '人才', '委任']) {
      await tapLabel(page, tab);
      await frame(page);
      await inside(page, `内政·${tab}`);
    }
    // 内政：选命令并派遣
    await tapLabel(page, '内政');
    await tapLabel(page, '开发农业');
    await tapLabel(page, '派遣');
    await expect.poll(() => page.evaluate(() => (window as any).__mini.ui.toasts.length)).toBeGreaterThan(0);
    // 武将详情
    await tapLabel(page, '武将');
    await page.evaluate(() => { const a = (window as any).__mini; a.openGeneral(a.state.factions[a.state.player].ruler); });
    await waitLayer(page, 'general:' + (await page.evaluate(() => (window as any).__mini.state.factions[(window as any).__mini.state.player].ruler)));
    await frame(page); await inside(page, '武将详情');
    await tapLabel(page, '生平关系'); await frame(page); await inside(page, '生平关系');
    expect(errs).toEqual([]);
  });

  test('菜单里的各页：武将总览、任务、势力、战报、体验模式、直接体验、存档、读档、设置、帮助', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 1 });
    const open = async (label: string, layer: string) => {
      await tapLabel(page, '菜单'); await tapLabel(page, label); await waitLayer(page, layer); await frame(page); await inside(page, label);
      await tapLabel(page, '‹ 返回'); await waitNoLayer(page, layer);
    };
    await open('武将', 'genlist');
    await open('任务', 'quests');
    await open('势力', 'factions');
    await open('战报', 'log');
    await open('体验模式', 'sandbox');
    await open('直接体验', 'direct');
    await open('存档', 'saves');
    await open('读档', 'saves');
    await open('设置', 'settings');
    await open('帮助', 'help');
    expect(await layerIds(page)).toEqual(['game']);
    expect(errs).toEqual([]);
    void tapMark;
  });
});
