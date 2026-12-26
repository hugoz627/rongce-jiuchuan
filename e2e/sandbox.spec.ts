import { expect, test } from '@playwright/test';
import { skipScenes, startGame, trackErrors } from './helpers';

const state = <T>(page: import('@playwright/test').Page, fn: (s: any, R: any) => T) => page.evaluate(`(${fn.toString()})((window).__rongce.app.state, (window).__rongce)`) as Promise<T>;

test('开局勾选体验模式：顶栏有标记，资源显示为 ∞，同一武将可连续行动', async ({ page }) => {
  const errs = trackErrors(page);
  await page.addInitScript(() => { (window as any).__rongceSeed = 7; });
  await page.goto('/');
  await page.click('#btn-new');
  await page.click('[data-scenario="0"]');
  await page.click('[data-faction="2"]');
  await page.check('#new-sbx');
  // 默认七项：五项开、两项关
  await expect(page.locator('#new-sbx-infRes')).toBeChecked();
  await expect(page.locator('#new-sbx-noAttack')).not.toBeChecked();
  await expect(page.locator('#new-sbx-noLoss')).not.toBeChecked();
  await page.click('#btn-start');
  await page.click('#btn-tut-skip');
  await page.waitForSelector('#scene', { timeout: 10000 });
  await skipScenes(page);
  await expect(page.locator('#sbx-badge')).toBeVisible();
  await expect(page.locator('#resEl')).toContainText('∞');
  // 金钱清零后照样开发；同一名武将连做两次
  await page.click('#btn-enter');
  await state(page, (s) => { for (const c of s.cities) if (c.owner === s.player) c.gold = 0; });
  await page.click('[data-tab="概览"]');
  await expect(page.locator('[data-modal-id="city"]')).toContainText('∞');
  await page.click('[data-tab="内政"]');
  await page.click('[data-cmd="commerce"]');
  const before = await state(page, (s, R) => s.cities[R.app.mapView.selectedCity].commerce);
  const btn = page.locator('[data-run]:not([disabled])').first();
  await btn.click();
  await btn.click();
  const after = await state(page, (s, R) => s.cities[R.app.mapView.selectedCity].commerce);
  expect(after).toBeGreaterThan(before);
  expect(await state(page, (s, R) => s.cities[R.app.mapView.selectedCity].gold)).toBe(0);
  // 逐项关闭：关掉无限资源后显示回数字
  await page.keyboard.press('Escape');
  await page.click('#sbx-badge');
  await page.uncheck('#sbx-infRes');
  await page.click('[data-modal-id="sandbox"] .x');
  await expect(page.locator('#resEl')).not.toContainText('∞');
  // 只能存入体验存档位
  await page.click('#btn-save');
  await expect(page.locator('[data-slot="1"] [data-act="save"]')).toHaveCount(0);
  await page.click('[data-slot="x1"] [data-act="save"]');
  await page.keyboard.press('Escape');
  await page.click('#btn-loadg');
  await expect(page.locator('[data-slot="x1"] .sbx-tag')).toBeVisible();
  expect(errs).toEqual([]);
});

test('已有存档里开启体验模式：另存为新的体验存档，原存档不变', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  await page.click('#btn-save');
  await page.click('[data-slot="1"] [data-act="save"]');
  await page.keyboard.press('Escape');
  const orig = await page.evaluate(() => localStorage.getItem('rongce.save.1'));
  expect(orig).not.toBeNull();
  await page.click('#btn-set');
  await page.click('#btn-set-sbx');
  await page.click('#btn-sbx-enable');
  await expect(page.locator('#sbx-badge')).toBeVisible();
  expect(await state(page, (s) => !!s.sandbox?.on)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('rongce.save.1'))).toBe(orig);
  const x = await page.evaluate(() => JSON.parse(localStorage.getItem('rongce.save.x1') ?? 'null'));
  expect(x?.meta?.sandbox).toBe(true);
  // 体验局里不能写正式存档位
  await page.click('#btn-save');
  await expect(page.locator('[data-slot="1"] [data-act="save"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(errs).toEqual([]);
});

test('直接体验：任选武将直接开战，打完回到标题', async ({ page }) => {
  const errs = trackErrors(page);
  await page.goto('/');
  await page.click('#btn-direct');
  await page.selectOption('#d-kind', 'siege');
  await page.selectOption('#d-terrain', 'hill');
  await page.click('#d-go-battle');
  await expect(page.locator('#btn-quick')).toBeVisible();
  await page.click('#btn-quick');
  await page.click('#btn-battle-done', { timeout: 30000 });
  await expect(page.locator('#btn-direct-done')).toBeVisible();
  await page.click('#btn-direct-done');
  await expect(page.locator('#btn-new')).toBeVisible();
  expect(errs).toEqual([]);
});

test('直接体验：任选某势力主线的某一章直接进入剧情，不写入存档', async ({ page }) => {
  const errs = trackErrors(page);
  await page.goto('/');
  await page.click('#btn-direct');
  await page.click('[data-dtab="story"]');
  await page.selectOption('#d-sfac', '5');
  await page.selectOption('#d-chap', 'bc4');
  await page.click('#d-go-story');
  await page.waitForSelector('#scene', { timeout: 10000 });
  await expect(page.locator('#scene')).toContainText('援手');
  await skipScenes(page);
  await expect(page.locator('#sbx-badge')).toContainText('临时');
  expect(await state(page, (s) => ({ f: s.player, t: s.sandbox.temp, flag: s.story.bc2 }))).toEqual({ f: 5, t: true, flag: 1 });
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('rongce.save.')))).toEqual([]);
  expect(errs).toEqual([]);
});
