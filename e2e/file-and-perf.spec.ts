import { expect, test } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { startGame, stageBattle, trackErrors } from './helpers';

test('单文件 HTML 用 file:// 打开可正常进入游戏，控制台无报错', async ({ page }) => {
  const errs = trackErrors(page);
  const url = pathToFileURL(path.resolve('dist-single/index.html')).href;
  await startGame(page, 1, 0, url);
  expect(page.url().startsWith('file://')).toBe(true);
  await page.waitForTimeout(800);
  await page.click('#btn-enter');
  await expect(page.locator('[data-modal-id="city"]')).toBeVisible();
  expect(errs).toEqual([]);
});

test('400+ 士兵同屏战斗的帧率', async ({ page }, info) => {
  await startGame(page, 2, 0);
  await stageBattle(page, 'siege');
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  await expect(page.locator('#btn-command')).toBeVisible({ timeout: 60000 });
  await page.click('#btn-command');
  await page.evaluate(() => (window as any).__rongce.app.battleView.setSpeed(1));
  await page.waitForTimeout(1500);
  const samples: number[] = [];
  const costs: number[] = [];
  let maxUnits = 0;
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const b = (window as any).__rongce.app.battleView?.battle; return b ? { fps: (window as any).__battleFps as number, n: b.alive[0].length + b.alive[1].length, cost: (window as any).__battleCost as number } : null; });
    if (r) { samples.push(r.fps); costs.push(r.cost); maxUnits = Math.max(maxUnits, r.n); }
  }
  const avg = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
  const ua = await page.evaluate(() => navigator.userAgent);
  const cost = costs.reduce((a, b) => a + b, 0) / Math.max(1, costs.length);
  const line = `士兵数=${maxUnits} 平均FPS=${avg.toFixed(1)} 最低=${Math.min(...samples)} 每帧逻辑+绘制耗时=${cost.toFixed(2)}ms UA=${ua}`;
  console.log('PERF ' + line);
  info.annotations.push({ type: 'perf', description: line });
  expect(maxUnits).toBeGreaterThanOrEqual(400);
  expect(avg).toBeGreaterThan(25); // 无头/软件渲染环境下的保守下限；真机目标 60fps
});
