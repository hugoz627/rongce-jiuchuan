/** 国库 / 委任 / 运输 截图（docs/shots/economy）。先 npm run build 并启动 npm run preview。 */
import { chromium, Page } from '@playwright/test';
import fs from 'node:fs';
const out = 'docs/shots/economy'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(); const errs: string[] = [];
const p: Page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173' })).newPage(); p.setDefaultTimeout(60000);
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.addInitScript(() => { (window as any).__rongceSeed = 7; localStorage.setItem('rongce.settings', JSON.stringify({ tutorialDone: true })); });
const clearToasts = () => p.evaluate(() => { document.querySelectorAll('.toast').forEach((e) => e.remove()); });
const ev = (f: string) => p.evaluate(`(${f})(window.__rongce)`);
await p.goto('/'); await p.click('#btn-new'); await p.waitForTimeout(500);
await p.click('[data-faction="2"]'); await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/new-game-difficulty.png` });
await p.click('#btn-start'); await p.waitForSelector('#scene');
for (let i = 0; i < 60 && (await p.locator('#scene').count()); i++) { const c = p.locator('.scene-choice').first(); if (await c.count()) await c.click(); else await p.keyboard.press(' '); await p.waitForTimeout(70); }
await p.waitForTimeout(400);
// 过半年，让收入、历史记录与委任生效
await ev(`(R) => { const s = R.app.state; for (let i = 0; i < 150; i++) { const r = R.game.advanceDay(s); if (r.pending.length) R.game.resolveAllAuto(s, r.pending); } s.pendingScenes.length = 0; R.app.refresh(); }`);
await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/map-topbar.png` });
const ids = (await ev(`(R) => { const s = R.app.state; return s.cities.filter((c) => c.owner === s.player && R.core.generalsInCity(s, c.id, s.player).length >= 2).map((c) => c.id); }`)) as number[];
await p.evaluate((id) => (window as any).__rongce.app.openCity(id, '概览'), ids[0]); await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/city-overview.png` });
await p.click('[data-tab="内政"]'); await p.waitForTimeout(200); await clearToasts(); await p.screenshot({ path: `${out}/city-domestic-batch.png` });
await ev(`(R) => { const s = R.app.state; for (const c of s.cities) if (c.owner === s.player) c.reserve = Math.max(c.reserve, 2500); }`);
await p.evaluate((id) => (window as any).__rongce.app.openCity(id, '运输'), ids[0]); await p.selectOption('#tp-dest', String(ids[1] ?? ids[0])); await p.fill('#tp-food', '3000'); await p.fill('#tp-reserve', '600'); await p.waitForTimeout(200); await clearToasts(); await p.screenshot({ path: `${out}/city-transport.png` });
await p.click('#btn-transport-go'); await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/city-transport-sent.png` });
await p.click('[data-tab="委任"]'); await p.locator('[data-mode="balanced"]').check(); await p.waitForTimeout(200); await clearToasts(); await p.screenshot({ path: `${out}/city-delegate.png` });
await p.click('[data-modal-id="city"] .x');
await ev(`(R) => { const s = R.app.state; while (s.day < 29) R.game.advanceDay(s); R.app.setSpeed(0); R.app.stepDay(); R.app.refresh(); }`);
await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/idle-reminder.png` });
await p.click('#btn-idle-go'); await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/idle-jump.png` });
await p.click('[data-modal-id="city"] .x');
await ev(`(R) => { const s = R.app.state; const foe = s.cities.find((c) => c.owner !== s.player && c.hist.length >= 3 && R.core.cityDistance(c.id, R.app.homeCity()) < 600) ?? s.cities.find((c) => c.owner !== s.player && c.hist.length >= 3); R.app.mapView.selectedCity = foe.id; R.app.mapView.selectedArmy = -1; R.app.mapView.centerOn(foe.id); R.app.sideKey = ''; R.app.refresh(); }`);
await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/foe-trend.png` });
await p.click('#btn-set'); await p.waitForTimeout(300); await clearToasts(); await p.screenshot({ path: `${out}/settings-idle.png` }); await p.keyboard.press('Escape');
console.log('errors', errs); await browser.close();
