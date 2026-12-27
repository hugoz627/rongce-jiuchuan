/** 体验模式截图（docs/shots/sandbox）。先 npm run build 并启动 npm run preview。 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = 'docs/shots/sandbox'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(); const errs: string[] = [];
const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173' })).newPage(); p.setDefaultTimeout(60000);
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.addInitScript(() => { (window as any).__rongceSeed = 7; localStorage.setItem('rongce.settings', JSON.stringify({ tutorialDone: true })); });
await p.goto('/'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/title.png` });
await p.click('#btn-new'); await p.click('[data-faction="2"]'); await p.check('#new-sbx'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/new-game.png` });
await p.click('#btn-start'); await p.waitForSelector('#scene'); for (let i = 0; i < 40 && (await p.locator('#scene').count()); i++) { const c = p.locator('.scene-choice').first(); if (await c.count()) await c.click(); else await p.keyboard.press(' '); await p.waitForTimeout(80); }
await p.waitForTimeout(500); await p.screenshot({ path: `${out}/map-sandbox.png` });
await p.click('#btn-enter'); await p.click('[data-tab="概览"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/city-infinite.png` }); await p.click('[data-modal-id="city"] button:has-text("关闭")');
await p.click('#sbx-badge'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/switches.png` }); await p.click('#btn-sbx-direct'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/direct-battle.png` });
await p.click('[data-dtab="story"]'); await p.selectOption('#d-sfac', '5'); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/direct-story.png` });
console.log('errors', errs); await browser.close();
