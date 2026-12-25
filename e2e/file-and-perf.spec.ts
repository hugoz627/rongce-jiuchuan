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
  // 夹具：双方各三将、每将 2000 兵，全部同时在场
  await page.evaluate(() => { const s = (window as any).__rongce.app.state; const a = s.armies.find((x: any) => x.faction === s.player); const t = a.path[a.path.length - 1]; const eo = s.cities[t].owner; for (const id of a.generals.splice(3)) { s.generals[id].armyId = -1; s.generals[id].loc = a.origin; } const d = s.generals.filter((g: any) => g.status === 'active' && g.faction === eo && g.loc === t); const away = s.cities.find((c: any) => c.owner === eo && c.id !== t); d.slice(3).forEach((g: any) => { if (away) g.loc = away.id; else g.troops = 0; }); for (const id of a.generals) s.generals[id].troops = 2000; for (const g of d.slice(0, 3)) g.troops = 2000; s.cities[t].reserve = 0; });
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

test('音频：WebAudio 合成音乐与音效可启动且不报错；设置可调节音量与画质', async ({ page }) => {
  const errs = trackErrors(page);
  await page.goto('/');
  await page.click('#btn-settings');
  await page.locator('#set-music').fill('0.3');
  await page.locator('#set-sfx').fill('0.4');
  await page.selectOption('#set-quality', 'low');
  await page.selectOption('#set-speed', '4');
  await page.keyboard.press('Escape');
  const info = await page.evaluate(async () => {
    const R = (window as any).__rongce;
    const a = R.audio;
    a.ensure();
    const tracks = ['title', 'map', 'battle', 'victory', 'defeat'];
    const seen: string[] = [];
    for (const t of tracks) { a.music(t); await new Promise((r) => setTimeout(r, 400)); seen.push(String(a.current)); }
    for (const n of ['click', 'ok', 'err', 'coin', 'hit', 'shoot', 'die', 'herodown', 'skill', 'horn', 'rout', 'gatehit', 'gatebreak', 'win', 'lose', 'move', 'page']) a.sfx(n);
    return { state: a.ctx?.state, seen, musicVol: a.musicVol, sfxVol: a.sfxVol, settings: JSON.parse(localStorage.getItem('rongce.settings') || '{}') };
  });
  expect(info.state).not.toBeUndefined();
  expect(info.seen).toEqual(['title', 'map', 'battle', 'victory', 'defeat']);
  expect(info.musicVol).toBeCloseTo(0.3);
  expect(info.sfxVol).toBeCloseTo(0.4);
  expect(info.settings.quality).toBe('low');
  expect(info.settings.speed).toBe(4);
  expect(errs).toEqual([]);
});
