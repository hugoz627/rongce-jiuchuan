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

test('体验模式一键满级：武将详情、本城、全国；全国补兵；正式局没有入口', async ({ page }) => {
  const errs = trackErrors(page);
  await page.addInitScript(() => { (window as any).__rongceSeed = 7; });
  await page.goto('/');
  await page.click('#btn-new');
  await page.click('[data-scenario="0"]');
  await page.click('[data-faction="2"]');
  await page.check('#new-sbx');
  await expect(page.locator('#new-sbx-autoMax')).toBeChecked();
  await page.click('#btn-start');
  await page.click('#btn-tut-skip');
  await page.waitForSelector('#scene', { timeout: 10000 });
  await skipScenes(page);
  const lv = () => page.evaluate(() => { const s = (window as any).__rongce.app.state; return s.generals.filter((g: any) => g.status === 'active' && g.faction === s.player).map((g: any) => g.lv); });
  const ids = await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; return s.cities.filter((c: any) => c.owner === s.player && R.core.generalsInCity(s, c.id, s.player).length >= 2).map((c: any) => c.id); });
  // 武将详情：一键满级
  const gid = await page.evaluate((c) => { const R = (window as any).__rongce; return R.core.generalsInCity(R.app.state, c, R.app.state.player)[0].id; }, ids[0]);
  await page.evaluate((g) => (window as any).__rongce.app.openGeneral(g), gid);
  await page.click('#btn-maxlv');
  expect(await page.evaluate((g) => (window as any).__rongce.app.state.generals[g].lv, gid)).toBe(30);
  await expect(page.locator('#btn-maxlv')).toBeDisabled();
  await page.keyboard.press('Escape');
  // 城池内政页：本城武将全部满级
  await page.evaluate((c) => (window as any).__rongce.app.openCity(c, '内政'), ids[1] ?? ids[0]);
  await page.click('#btn-maxlv-city');
  expect(await page.evaluate((c) => { const R = (window as any).__rongce; return R.core.generalsInCity(R.app.state, c, R.app.state.player).every((g: any) => g.lv === 30); }, ids[1] ?? ids[0])).toBe(true);
  await expect(page.locator('#btn-maxlv-city')).toBeDisabled();
  await page.keyboard.press('Escape');
  // 体验面板：全国满级、补兵、补忠诚
  await page.click('#sbx-badge');
  await page.click('#btn-maxlv-all');
  expect((await lv()).every((x: number) => x === 30)).toBe(true);
  await expect(page.locator('#btn-maxlv-all')).toBeDisabled();
  await page.click('#btn-fill-troops');
  expect(await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; return s.generals.filter((g: any) => g.status === 'active' && g.faction === s.player).every((g: any) => g.troops === R.core.troopCap(s, g)); })).toBe(true);
  await page.click('#btn-fill-loyalty');
  expect(await page.evaluate(() => { const s = (window as any).__rongce.app.state; return s.generals.filter((g: any) => g.status === 'active' && g.faction === s.player).every((g: any) => g.loyalty === 100); })).toBe(true);
  // 敌方不受影响
  expect(await page.evaluate(() => { const s = (window as any).__rongce.app.state; return s.generals.filter((g: any) => g.status === 'active' && g.faction >= 0 && g.faction !== s.player).every((g: any) => g.lv < 30); })).toBe(true);
  expect(errs).toEqual([]);
});

test('正式局：武将详情、内政页、体验面板都没有满级入口', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  const gid = await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; return s.generals.find((g: any) => g.status === 'active' && g.faction === s.player).id; });
  await page.evaluate((g) => (window as any).__rongce.app.openGeneral(g), gid);
  await expect(page.locator('#btn-maxlv')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const R = (window as any).__rongce; R.app.openCity(R.app.homeCity(), '内政'); });
  await expect(page.locator('#btn-maxlv-city')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.click('#btn-set');
  await page.click('#btn-set-sbx');
  await expect(page.locator('#btn-maxlv-all')).toHaveCount(0);
  await expect(page.locator('#btn-sbx-enable')).toBeVisible();
  expect(errs).toEqual([]);
});
