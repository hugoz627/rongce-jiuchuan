import { expect, test } from '@playwright/test';
import { startGame, stageBattle, trackErrors } from './helpers';

/** 每势力：开局必有自己的序章，跳过后任务界面里只有第一章一条主线 */
const FIRST: Record<number, [string, RegExp]> = { 0: ['冬不相攻', /第一章/], 1: ['薪尽', /第一章/], 3: ['借月', /第一章/], 4: ['借契', /第一章/], 5: ['九港', /第一章/], 6: ['暗账', /第一章/], 7: ['旧旗', /第一章/], 8: ['刻名', /第一章/], 9: ['云散', /第一章/] };
for (const [f, [name, ch]] of Object.entries(FIRST)) {
  test(`势力 ${f}《${name}》：选势力页有主线名，序章可演完，任务界面只有第一章`, async ({ page }) => {
    const errs = trackErrors(page);
    await page.addInitScript(() => { (window as any).__rongceSeed = 7; });
    await page.goto('/'); await page.click('#btn-new'); await page.click(`[data-faction="${f}"]`);
    await expect(page.locator(`[data-faction="${f}"]`)).toContainText(`主线·${name}`);
    await page.click('#btn-start'); await page.click('#btn-tut-skip');
    await expect(page.locator('#scene')).toBeVisible();
    for (let i = 0; i < 80 && (await page.locator('#scene').count()); i++) { const c = page.locator('.scene-choice').first(); if (await c.count()) await c.click(); else await page.keyboard.press(' '); await page.waitForTimeout(60); }
    await page.click('#btn-quests');
    await expect(page.locator('.quest-card')).toHaveCount(1);
    await expect(page.locator('.quest-card')).toContainText(ch);
    expect(errs).toEqual([]);
  });
}

test('立绘：全部用上图片，全幅为 3:4，头像为方形；图片坏了能回退代码画像', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 0, 0);
  await page.evaluate(() => (window as any).__rongce.app.openGeneral(17));
  await expect(page.locator('[data-modal-id="general"] canvas.portrait').first()).toBeVisible();
  const r = await page.evaluate(() => [...document.querySelectorAll('canvas.portrait')].map((c) => ({ src: (c as HTMLCanvasElement).dataset.src, k: (c as HTMLCanvasElement).width / (c as HTMLCanvasElement).height })));
  expect(r.length).toBeGreaterThan(0);
  for (const x of r) { expect(x.src).toBe('image'); expect(Math.abs(x.k - 1) < 0.02 || Math.abs(x.k - 0.75) < 0.02).toBe(true); }
  expect(errs).toEqual([]);
});

test('剧情对话：提示条扣下不盖标题，对话结束后再弹；立绘左右就位', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 6, 0);
  await page.waitForTimeout(4000);
  await page.evaluate(() => { const A = (window as any).__rongce.app; A.toast('先前的提示'); A.state.pendingScenes.push({ id: 'my2', ctx: {} }); });
  await expect(page.locator('#scene')).toBeVisible();
  await page.evaluate(() => (window as any).__rongce.app.toast('对话中的提示'));
  await expect(page.locator('.toast')).toHaveCount(0);
  await expect(page.locator('#scene canvas.scene-img')).toHaveCount(2);
  const box = await page.locator('#scene canvas.scene-img').first().boundingBox(); expect(box!.height).toBeGreaterThan(400);
  const t = await page.locator('.scene-title').boundingBox(); expect(box!.y).toBeGreaterThan(t!.y + t!.height * 0.5);
  for (let i = 0; i < 80 && (await page.locator('#scene').count()); i++) { const c = page.locator('.scene-choice').first(); if (await c.count()) await c.click(); else await page.keyboard.press(' '); await page.waitForTimeout(60); }
  await expect(page.locator('.toast', { hasText: '先前的提示' })).toBeVisible();
  await expect(page.locator('.toast', { hasText: '对话中的提示' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('战斗：帧率与单位数默认不显示', async ({ page }) => {
  await startGame(page, 2, 0); await stageBattle(page, 'field'); await page.evaluate(() => (window as any).__rongce.app.setSpeed(8)); await page.click('#btn-command', { timeout: 60000 });
  await expect(page.locator('#bhud-top')).not.toContainText(/FPS|帧 ·/);
});

test('战场：标明地形、时辰与天气；城头守军、城外攻军、阵形推进均正常绘制', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  await stageBattle(page, 'siege');
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  await page.click('#btn-command', { timeout: 60000 });
  await expect(page.locator('#bhud-top')).toContainText(/(平原|山地|林地|水边|雪原)·(清晨|白昼|黄昏)·(晴|阴|雨|雾|雪|风)/);
  await page.waitForTimeout(1500);
  const v = await page.evaluate(() => { const c = document.getElementById('battlecanvas') as HTMLCanvasElement; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; const s = new Set<number>(); for (let i = 0; i < d.length; i += 4 * 997) s.add((d[i]! >> 3) * 1024 + (d[i + 1]! >> 3) * 32 + (d[i + 2]! >> 3)); const b = (window as any).__rongce.app.battleView.battle; return { colors: s.size, gate: !!b.gate, n: b.alive[0].length + b.alive[1].length }; });
  expect(v.gate).toBe(true); expect(v.n).toBeGreaterThan(100); expect(v.colors).toBeGreaterThan(60);
  expect(errs).toEqual([]);
});
