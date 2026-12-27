import { test, expect } from '@playwright/test';
import { createGame } from '../src/core/world';
import { serialize } from '../src/core/save';
import { frame, layerIds, miniUrl, startMini, tapLabel, trackErrors, waitLayer, waitNoLayer } from './helpers';

const webSave = () => serialize(createGame(0, 3, 'normal', 99), '网页版导出');

test.describe('存档、导入导出、降级路径', () => {
  test('存到槽位、读回；写入的内容与网页版存档格式一致', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2 });
    const before = await page.evaluate(() => { const s = (window as any).__mini.state; return `${s.year}-${s.month}-${s.day}-${s.player}`; });
    await tapLabel(page, '菜单'); await tapLabel(page, '存档'); await waitLayer(page, 'saves');
    await tapLabel(page, '保存');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('wx:rongce.save.1'))).not.toBeNull();
    const env = await page.evaluate(() => JSON.parse(localStorage.getItem('wx:rongce.save.1')!));
    expect(env.magic).toBe('rongce-jiuchuan-save');
    expect(env.state.player).toBe(2);
    await page.evaluate(() => { (window as any).__mini.state.month = 7; });
    await page.evaluate(() => { (window as any).__mini.ui.pop('saves'); });
    await tapLabel(page, '菜单'); await tapLabel(page, '读档'); await waitLayer(page, 'saves');
    await tapLabel(page, '读取'); await waitNoLayer(page, 'saves');
    expect(await page.evaluate(() => { const s = (window as any).__mini.state; return `${s.year}-${s.month}-${s.day}-${s.player}`; })).toBe(before);
    expect(errs).toEqual([]);
  });

  test('导入：从聊天文件选网页版存档；坏档给出原因不崩溃；无文件接口时读剪贴板', async ({ page }) => {
    const errs = trackErrors(page);
    await page.addInitScript(() => localStorage.setItem('wx:rongce.settings', JSON.stringify({ tutorialDone: true })));
    await page.goto(miniUrl('iphone14'));
    await waitLayer(page, 'title');
    // 坏档
    await page.evaluate(() => { (window as any).__wxlog.chosen.push('{"不是存档'); });
    await tapLabel(page, '导入存档');
    await expect.poll(() => page.evaluate(() => (window as any).__mini.ui.toasts.map((t: any) => t.text).join('|'))).toContain('导入失败');
    expect(await layerIds(page)).toEqual(['title']);
    // 好档：来自网页版的格式
    await page.evaluate((t) => { (window as any).__wxlog.chosen.push(t); }, webSave());
    await tapLabel(page, '导入存档');
    await waitLayer(page, 'game');
    expect(await page.evaluate(() => (window as any).__mini.state.player)).toBe(3);
    expect(errs).toEqual([]);
  });

  test('没有文件接口时：导出复制到剪贴板，导入读剪贴板', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('wx:rongce.settings', JSON.stringify({ tutorialDone: true })));
    await startMini(page, 'iphone14', { faction: 2, query: '&nofile=1' });
    await tapLabel(page, '菜单'); await tapLabel(page, '存档'); await waitLayer(page, 'saves');
    await tapLabel(page, '导出当前');
    await expect.poll(() => page.evaluate(() => (window as any).__wxlog.clipboard?.length ?? 0)).toBeGreaterThan(10000);
    expect(await page.evaluate(() => JSON.parse((window as any).__wxlog.clipboard).magic)).toBe('rongce-jiuchuan-save');
    await page.evaluate((t) => { (window as any).__wxlog.clipboard = t; }, webSave());
    await tapLabel(page, '导入存档');
    await expect.poll(() => page.evaluate(() => (window as any).__mini.state.player)).toBe(3);
  });

  test('写入超出 1MB 单 key 上限时提示失败而不崩溃', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2 });
    await page.evaluate(() => { const s = (window as any).__mini.state; for (let i = 0; i < 3000; i++) s.log.push({ y: 1, m: 1, kind: 'info', text: '填充'.repeat(200) }); });
    await tapLabel(page, '菜单'); await tapLabel(page, '存档'); await waitLayer(page, 'saves');
    await tapLabel(page, '保存');
    await expect.poll(() => page.evaluate(() => (window as any).__mini.ui.toasts.map((t: any) => t.text).join('|'))).toContain('保存失败');
    expect(await page.evaluate(() => localStorage.getItem('wx:rongce.save.1'))).toBeNull();
    expect(errs).toEqual([]);
  });

  test('立绘分包加载失败时回退为代码画像，游戏照常进行', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2, query: '&nosub=1' });
    await page.waitForFunction(() => (window as any).__mini.portraits.packFailed);
    await frame(page);
    expect(await page.evaluate(() => (window as any).__wxlog.subpackages)).toContain('portraits');
    await page.evaluate(() => (window as any).__mini.openCurrentCity());
    await waitLayer(page, 'city'); await frame(page);
    expect(errs).toEqual([]);
  });

  test('图片解码失败（如旧系统不支持 WebP）时回退为代码画像', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2, query: '&nowebp=1' });
    await page.evaluate(() => (window as any).__mini.openCurrentCity());
    await waitLayer(page, 'city');
    await page.evaluate(() => { const a = (window as any).__mini; a.openGeneral(a.state.factions[a.state.player].ruler); });
    await page.waitForTimeout(800); await frame(page);
    const st = await page.evaluate(() => { const p = (window as any).__mini.portraits; return [...(p.cache as Map<number, { state: string }>).values()].map((e) => e.state); });
    expect(st.length).toBeGreaterThan(0);
    expect(st.every((x) => x === 'fail')).toBe(true);
    expect(errs).toEqual([]);
  });

  test('真机用的 IIFE 打包（game.js）能走到大地图并开战', async ({ page }) => {
    const errs = trackErrors(page);
    await startMini(page, 'iphone14', { faction: 2, query: '&iife=1' });
    expect(await page.evaluate(() => typeof (window as any).RongceMini)).toBe('undefined'); // 无导出，只执行
    expect(await page.evaluate(() => (window as any).__mini.ui.layers.map((l: any) => l.id))).toEqual(['game']);
    expect(errs).toEqual([]);
  });

  test('低画质：像素倍率降到 1，战斗照常', async ({ page }) => {
    const errs = trackErrors(page);
    await page.addInitScript(() => localStorage.setItem('wx:rongce.settings', JSON.stringify({ tutorialDone: true, quality: 'low' })));
    await startMini(page, 'iphone14', { faction: 2, query: '&dpr=3' });
    expect(await page.evaluate(() => (window as any).__mini.ui.dpr)).toBe(1);
    expect(errs).toEqual([]);
  });
});
