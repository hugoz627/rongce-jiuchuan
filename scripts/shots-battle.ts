import { chromium } from '@playwright/test';
import { startGame, stageBattle } from '../e2e/helpers';
const out = 'docs/shots/rework1';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173', deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await startGame(page, 2, 0, '/', 7).catch(() => {});
// 序章场景会盖住地图：跳过
for (let i = 0; i < 40 && (await page.locator('#scene').count()); i++) { await page.keyboard.press(' '); await page.waitForTimeout(120); const ch = page.locator('.scene-choice').first(); if (await ch.count()) await ch.click(); }
await stageBattle(page, 'field');
await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
await page.waitForSelector('#btn-command', { timeout: 60000 });
await page.click('#btn-command');
await page.evaluate(() => (window as any).__rongce.app.battleView.setSpeed(2));
await page.waitForTimeout(7000);
await page.keyboard.press('z'); await page.keyboard.press('x'); await page.keyboard.press('2'); await page.keyboard.press('z'); await page.keyboard.press('3'); await page.keyboard.press('z');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/battle-field.png` });
await page.screenshot({ path: `${out}/battle-field-closeup.png`, clip: { x: 360, y: 120, width: 560, height: 330 } });
console.log(await page.evaluate(() => { const b = (window as any).__rongce.app.battleView.battle; return { units: b.alive[0].length + b.alive[1].length, fps: (window as any).__battleFps, cost: (window as any).__battleCost }; }));
console.log('errors', errs);
await browser.close();
