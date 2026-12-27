import { expect, test } from '@playwright/test';
import { startGame, trackErrors } from './helpers';

const ev = <T>(page: import('@playwright/test').Page, fn: (R: any) => T) => page.evaluate(`(${fn.toString()})(window.__rongce)`) as Promise<T>;

/** 取己方两座有武将的城：[A, B] */
const twoCities = (page: import('@playwright/test').Page) => ev(page, (R) => {
  const s = R.app.state;
  const cs = s.cities.filter((c: any) => c.owner === s.player && R.core.generalsInCity(s, c.id, s.player).length >= 2).map((c: any) => c.id);
  return cs;
});

test('金钱全国通用：一座城赚的钱能在另一座城花', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  const [a, b] = await twoCities(page);
  expect(b).toBeDefined();
  // 国库清零，过一个月：各城收入进国库
  await ev(page, (R) => { const s = R.app.state; s.factions[s.player].treasury = 0; for (const c of s.cities) if (c.owner === s.player) { c.remit = []; } for (let i = 0; i < 30; i++) R.game.advanceDay(s); R.app.refresh(); });
  const t1 = await ev(page, (R) => R.app.state.factions[R.app.state.player].treasury);
  expect(t1).toBeGreaterThan(0);
  expect(await ev(page, (R) => R.app.state.cities.every((c: any) => c.gold === undefined))).toBe(true);
  await expect(page.locator('#treasury-val')).toContainText(String(Math.round(t1)).slice(0, 1));
  // 在 B 城开发商业：钱从国库出，B 城商业上升
  await ev(page, (R) => { R.app.mapView.selectedCity = R.core.ownerCities(R.app.state, R.app.state.player).find((c: any) => c.id !== -1).id; });
  await page.evaluate((id) => (window as any).__rongce.app.openCity(id, '内政'), b);
  await page.click('[data-cmd="commerce"]');
  const before = await ev(page, (R) => ({ t: R.app.state.factions[R.app.state.player].treasury }));
  const c0 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].commerce, b);
  await page.locator('[data-run]:not([disabled])').first().click();
  const after = await ev(page, (R) => R.app.state.factions[R.app.state.player].treasury);
  const c1 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].commerce, b);
  expect(c1).toBeGreaterThan(c0);
  expect(after).toBeLessThan(before.t);
  // 概览页显示的是国库
  await page.click('[data-tab="概览"]');
  await expect(page.locator('#ov-treasury')).toBeVisible();
  await expect(page.locator('#ov-share')).toContainText('若失守');
  // 批量按钮：本城空闲武将全部执行
  await page.click('[data-tab="内政"]');
  await page.locator('[data-batch="farm"]').click();
  expect(await page.evaluate((id) => { const R = (window as any).__rongce; return R.core.generalsInCity(R.app.state, id, R.app.state.player).every((g: any) => g.acted); }, b)).toBe(true);
  void a;
  expect(errs).toEqual([]);
});

test('委任：设为均衡后过月自动执行；亲自管理的城会在月末提醒', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  const [a, b] = await twoCities(page);
  await ev(page, (R) => { const s = R.app.state; s.factions[s.player].treasury = 30000; });
  const idle0 = await page.locator('#btn-idle').textContent();
  expect(idle0).toMatch(/闲将 \d+/);
  await page.evaluate((id) => (window as any).__rongce.app.openCity(id, '委任'), a);
  await page.locator('[data-mode="balanced"]').check();
  await expect(page.locator('#dg-modes')).toBeVisible();
  const snap = (id: number) => page.evaluate((i) => { const R = (window as any).__rongce; const c = R.app.state.cities[i]; return { sum: c.farm + c.commerce + c.wall + c.reserve + c.fac.barracks + c.fac.stable, acted: R.core.generalsInCity(R.app.state, i, R.app.state.player).filter((g: any) => g.acted).length }; }, id);
  const sa0 = await snap(a);
  const sb0 = await snap(b);
  await page.keyboard.press('Escape');
  // 走到月末最后一天：提醒出现（B 城亲自管理，有空闲武将）
  await ev(page, (R) => { const s = R.app.state; while (s.day < 29) R.game.advanceDay(s); R.app.setSpeed(0); R.app.stepDay(); R.app.refresh(); });
  await expect(page.locator('#idle-banner')).toBeVisible();
  expect(await ev(page, (R) => R.app.state.day)).toBe(30);
  await page.click('#btn-idle-go');
  await expect(page.locator('[data-modal-id="city"]')).toBeVisible();
  await page.keyboard.press('Escape');
  // 过月：A 城自动处理，B 城不动
  await ev(page, (R) => { R.app.stepDay(); R.app.refresh(); });
  const sa1 = await snap(a);
  const sb1 = await snap(b);
  expect(sa1.sum).toBeGreaterThan(sa0.sum);
  expect(sb1.sum).toBe(sb0.sum);
  expect(await ev(page, (R) => R.app.state.month)).toBeGreaterThan(1);
  // 设置里可以关闭提醒
  await page.click('#btn-set');
  await page.uncheck('#set-idle');
  await page.keyboard.press('Escape');
  expect(await ev(page, (R) => R.app.settings.idleRemind)).toBe(false);
  expect(errs).toEqual([]);
});

test('运输：选目的城和数量即可发运，不占武将；运输队抵达后入账', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  const [a, b] = await twoCities(page);
  await ev(page, (R) => { const s = R.app.state; for (const c of s.cities) if (c.owner === s.player) { c.food = 30000; c.reserve = 4000; } });
  await page.evaluate((id) => (window as any).__rongce.app.openCity(id, '概览'), a);
  await expect(page.locator('#btn-open-transport')).toBeVisible();
  await page.click('#btn-open-transport');
  await page.selectOption('#tp-dest', String(b));
  await page.fill('#tp-food', '5000');
  await page.fill('#tp-reserve', '800');
  await expect(page.locator('#tp-preview')).toContainText('约');
  const gens0 = await page.evaluate((id) => { const R = (window as any).__rongce; return R.core.generalsInCity(R.app.state, id, R.app.state.player).length; }, a);
  const f0 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].food, b);
  const r0 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].reserve, b);
  await page.click('#btn-transport-go');
  await expect(page.locator('#convoy-list')).toContainText('粮 5,000');
  expect(await page.evaluate((id) => { const R = (window as any).__rongce; return R.core.generalsInCity(R.app.state, id, R.app.state.player).length; }, a)).toBe(gens0);
  const convoy = await ev(page, (R) => R.app.state.armies.filter((x: any) => x.kind === 'transport').length);
  expect(convoy).toBe(1);
  // 到达
  await ev(page, (R) => { const s = R.app.state; for (let i = 0; i < 80 && s.armies.some((x: any) => x.kind === 'transport'); i++) R.game.advanceDay(s); R.app.refresh(); });
  expect(await ev(page, (R) => R.app.state.armies.filter((x: any) => x.kind === 'transport').length)).toBe(0);
  const f1 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].food, b);
  const r1 = await page.evaluate((id) => (window as any).__rongce.app.state.cities[id].reserve, b);
  expect(f1).toBeGreaterThan(f0 + 3000);
  expect(r1).toBeGreaterThan(r0 + 500);
  expect(errs).toEqual([]);
});

test('选中敌城时显示其兵力与城防的近月变化', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  await ev(page, (R) => { const s = R.app.state; for (let i = 0; i < 90; i++) { const r = R.game.advanceDay(s); if (r.pending.length) R.game.resolveAllAuto(s, r.pending); } const foe = s.cities.find((c: any) => c.owner !== s.player && c.hist.length >= 2); R.app.mapView.selectedCity = foe.id; R.app.mapView.selectedArmy = -1; R.app.sideKey = ''; R.app.refresh(); });
  await expect(page.locator('#foe-trend')).toBeVisible();
  await expect(page.locator('#foe-trend')).toContainText('近');
  expect(errs).toEqual([]);
});
