import { expect, test } from '@playwright/test';
import { startGame, stageBattle, trackErrors } from './helpers';

test('新开局 → 内政 → 出征 → 打完一场战斗 → 存档 → 读档', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);

  // ---- 内政 ----
  await page.click('#btn-enter');
  await expect(page.locator('[data-modal-id="city"]')).toBeVisible();
  await page.click('[data-tab="内政"]');
  const goldBefore = await page.evaluate(() => { const R = (window as any).__rongce; return R.app.state.cities[R.app.mapView.selectedCity].gold; });
  await page.click('[data-cmd="commerce"]');
  await page.locator('[data-run]:not([disabled])').first().click();
  const goldAfter = await page.evaluate(() => { const R = (window as any).__rongce; return R.app.state.cities[R.app.mapView.selectedCity].gold; });
  expect(goldAfter).toBeLessThan(goldBefore);
  await page.click('[data-tab="武将"]');
  await page.click('#btn-fill');
  await page.click('[data-tab="设施"]');
  await expect(page.locator('[data-build]').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/city-facilities.png' });

  // ---- 通过界面选择目标并出征（先造出一座相邻敌城作为目标）----
  await page.click('[data-tab="出征/调动"]');
  const targetId = await page.evaluate(() => {
    const R = (window as any).__rongce; const s = R.app.state; const home = R.app.homeCity();
    for (const c of s.cities) if (c.owner !== s.player) { const p = R.campaign.planPath(s, s.player, home, c.id); if (p && p.length === 2) return c.id; }
    return -1;
  });
  expect(targetId).toBeGreaterThanOrEqual(0);
  await page.selectOption('#exp-target', String(targetId));
  await page.locator('[data-gen]').first().check();
  await page.click('#btn-dispatch');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-modal-id="city"]')).toHaveCount(0);
  const armies = await page.evaluate(() => (window as any).__rongce.app.state.armies.length);
  expect(armies).toBe(1);

  // ---- 夹具：令部队即将抵达，加快时间，进入战斗 ----
  await page.evaluate(() => { const a = (window as any).__rongce.app.state.armies[0]; a.seg = a.path.length - 2; a.t = 0.98; });
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  await expect(page.locator('#btn-command')).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: 'test-results/battle-prompt.png' });
  await page.click('#btn-command');
  await expect(page.locator('#battlecanvas')).toBeVisible();
  // 战斗中下达指令、释放技能，然后切换自动战斗打完
  await page.keyboard.press('r');
  await page.keyboard.press('z');
  await page.evaluate(() => (window as any).__rongce.app.battleView.setSpeed(4));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/battle-running.png' });
  await page.click('#btn-auto');
  await expect(page.locator('#btn-battle-done')).toBeVisible({ timeout: 120000 });
  await page.click('#btn-battle-done');
  await expect(page.locator('#btn-result-ok')).toBeVisible();
  await page.click('#btn-result-ok');
  const battles = await page.evaluate(() => (window as any).__rongce.app.state.stats.battles);
  expect(battles).toBeGreaterThanOrEqual(1);

  // ---- 存档 → 改变状态 → 读档 ----
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(0));
  const snapshot = await page.evaluate(() => { const s = (window as any).__rongce.app.state; return { y: s.year, m: s.month, d: s.day, gold: s.cities.filter((c: any) => c.owner === s.player).reduce((a: number, c: any) => a + c.gold, 0) }; });
  await page.click('#btn-save');
  await page.locator('[data-slot="1"] [data-act="save"]').click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const R = (window as any).__rongce; for (const c of R.app.state.cities) if (c.owner === R.app.state.player) c.gold += 12345; R.app.state.day = 17; });
  await page.reload();
  await page.click('#btn-load');
  await page.locator('[data-slot="1"] [data-act="load"]').click();
  await expect(page.locator('#dateEl')).toContainText('星历');
  const restored = await page.evaluate(() => { const s = (window as any).__rongce.app.state; return { y: s.year, m: s.month, d: s.day, gold: s.cities.filter((c: any) => c.owner === s.player).reduce((a: number, c: any) => a + c.gold, 0) }; });
  expect(restored).toEqual(snapshot);
  expect(errs).toEqual([]);
});

test('导出存档文件并导入；坏档给出提示而不崩溃', async ({ page }, info) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 1);
  await page.click('#btn-save');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]);
  const path = info.outputPath('export.json');
  await dl.saveAs(path);
  await page.keyboard.press('Escape');
  const before = await page.evaluate(() => (window as any).__rongce.app.state.player);
  // 回到标题后导入
  await page.click('#btn-menu');
  await page.click('#btn-confirm-title');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#btn-import');
  await (await chooser).setFiles(path);
  await expect(page.locator('#dateEl')).toContainText('星历');
  expect(await page.evaluate(() => (window as any).__rongce.app.state.player)).toBe(before);
  // 坏档
  await page.click('#btn-menu');
  await page.click('#btn-confirm-title');
  const bad = info.outputPath('bad.json');
  const fs = await import('node:fs');
  fs.writeFileSync(bad, '{"magic":"rongce-jiuchuan-save","version":1,"state":{');
  const chooser2 = page.waitForEvent('filechooser');
  await page.click('#btn-import');
  await (await chooser2).setFiles(bad);
  await expect(page.locator('.toast.err')).toContainText('导入失败');
  await expect(page.locator('#title')).toBeVisible();
  // 槽位里的坏档在列表中提示
  await page.evaluate(() => localStorage.setItem('rongce.save.4', '垃圾数据'));
  await page.click('#btn-load');
  await expect(page.locator('[data-slot="4"]')).toContainText('损坏');
  expect(errs.filter((e) => !/Failed to load resource/.test(e))).toEqual([]);
});

test('野战：相遇开战，快速结算后部队处理正常', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  await stageBattle(page, 'field');
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  await expect(page.locator('#btn-quickresolve')).toBeVisible({ timeout: 60000 });
  const title = await page.locator('[data-modal-id="battle-prompt"] h2').innerText();
  expect(title).toContain('野战');
  await page.click('#btn-quickresolve');
  await expect(page.locator('#btn-result-ok')).toBeVisible();
  await page.click('#btn-result-ok');
  expect(await page.evaluate(() => (window as any).__rongce.app.state.stats.battles)).toBeGreaterThanOrEqual(1);
  expect(errs).toEqual([]);
});
