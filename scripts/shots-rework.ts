/** 返工第一轮截图：docs/shots/rework1。先 npm run build && npm run preview。 */
import { chromium } from '@playwright/test';
const out = 'docs/shots/rework1';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173' })).newPage();
const errs: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await page.addInitScript(() => { (window as any).__rongceSeed = 7; localStorage.setItem('rongce.settings', JSON.stringify({ tutorialDone: true })); });
await page.goto('/');
await page.click('#btn-new');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/select-faction.png` });
await page.click('[data-faction="2"]');
await page.click('#btn-start');
// 序章对话
await page.waitForSelector('#scene');
await page.waitForTimeout(1600);
await page.screenshot({ path: `${out}/scene-prologue.png` });
for (let i = 0; i < 8; i++) { await page.keyboard.press(' '); await page.waitForTimeout(150); await page.keyboard.press(' '); await page.waitForTimeout(150); }
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/map-after-prologue.png` });
// 抉择对话
await page.evaluate(() => { const R = (window as any).__rongce; R.app.state.pendingScenes.push({ id: 'm2', ctx: {} }); });
await page.waitForSelector('#scene', { timeout: 5000 });
for (let i = 0; i < 6; i++) { await page.keyboard.press(' '); await page.waitForTimeout(220); await page.keyboard.press(' '); await page.waitForTimeout(220); }
await page.waitForSelector('.scene-choice');
await page.screenshot({ path: `${out}/scene-choice.png` });
await page.click('[data-choice="refuse"]');
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/map-war-marker.png` });
// 任务界面
await page.click('#btn-quests');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/quest-panel-main.png` });
await page.click('[data-qtab="personal"]');
await page.screenshot({ path: `${out}/quest-panel-personal.png` });
await page.keyboard.press('Escape');
// 武将详情
await page.evaluate(() => (window as any).__rongce.app.openGeneral(11));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/general-attr.png` });
await page.click('[data-gtab="lore"]');
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/general-lore.png` });
await page.keyboard.press('Escape');
await page.evaluate(() => (window as any).__rongce.app.openGeneral(2));
await page.click('[data-gtab="lore"]');
await page.screenshot({ path: `${out}/ruler-lore.png` });
await page.keyboard.press('Escape');
console.log('errors', errs);
await browser.close();
