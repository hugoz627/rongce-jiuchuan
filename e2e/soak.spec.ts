import { expect, test } from '@playwright/test';
import { startGame, trackErrors } from './helpers';

// 浸泡测试：以 8 倍速连续推进数年，自动处理弹出的战斗提示、选择事件，期间反复打开各类对话框。
test('连续推进 3 年：事件、AI 战争、对话框切换均无报错', async ({ page }) => {
  test.setTimeout(360000);
  const errs = trackErrors(page);
  await startGame(page, 4, 2);
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  const startYear = await page.evaluate(() => (window as any).__rongce.app.state.year);
  const deadline = Date.now() + 240000;
  let handled = 0;
  while (Date.now() < deadline) {
    const year = await page.evaluate(() => (window as any).__rongce.app.state.year);
    if (year - startYear >= 3) break;
    if (await page.evaluate(() => !!(window as any).__rongce.app.state.ending)) break; // 不操作的玩家可能被灭：败亡也是合法结局，此时不再往下推进
    const acted = await page.evaluate(() => {
      const q = (s: string) => document.querySelector(s) as HTMLElement | null;
      const b = q('#btn-quickresolve') ?? q('#btn-result-ok') ?? q('[data-modal-id="choice"] button') ?? q('#btn-battle-done') ?? q('.scene-choice');
      if (b) { b.click(); return true; }
      if (q('#scene')) { window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); return true; }
      if (q('#endscreen')) return false;
      return false;
    });
    if (acted) handled++;
    await page.waitForTimeout(acted ? 50 : 250);
  }
  const state = await page.evaluate(() => { const s = (window as any).__rongce.app.state; return { y: s.year, battles: s.stats.battles, log: s.log.length, ending: s.ending?.kind ?? null, bad: s.factions.some((f: any) => !Number.isFinite(f.treasury) || f.treasury < 0) || s.cities.some((c: any) => c.food < 0 || c.reserve < 0) }; });
  // 目的是界面长期运行不报错、对话框切换正常；玩家若在 3 年内败亡（结局出现），同样算走完
  if (!state.ending) expect(state.y - startYear).toBeGreaterThanOrEqual(3);
  expect(state.bad).toBe(false);
  // 逐个打开主要对话框
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(0));
  await page.keyboard.press('g'); await expect(page.locator('[data-modal-id="genlist"]')).toBeVisible(); await page.keyboard.press('Escape');
  await page.keyboard.press('f'); await expect(page.locator('[data-modal-id="factions"]')).toBeVisible(); await page.keyboard.press('Escape');
  await page.keyboard.press('F1'); await expect(page.locator('[data-modal-id="help"]')).toBeVisible(); await page.keyboard.press('Escape');
  await page.keyboard.press('c'); await expect(page.locator('[data-modal-id="city"]')).toBeVisible();
  for (const tab of ['概览', '内政', '武将', '出征/调动', '设施', '人才与外交']) await page.click(`[data-tab="${tab}"]`);
  await page.click('[data-tab="武将"]');
  await page.locator('table.t button', { hasText: '详情' }).first().click();
  await expect(page.locator('[data-modal-id="general"]')).toBeVisible();
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await page.keyboard.press('m');
  console.log('SOAK', JSON.stringify({ ...state, handled }));
  expect(errs).toEqual([]);
});
