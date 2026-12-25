import { chromium } from '@playwright/test';
import { startGame, stageBattle } from '../e2e/helpers';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173' })).newPage();
const errs: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await startGame(page, 2, 0);
await stageBattle(page, 'field');
await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
await page.waitForSelector('#btn-command', { timeout: 60000 });
await page.click('#btn-command');
await page.evaluate(() => (window as any).__rongce.app.battleView.setSpeed(2));
await page.waitForTimeout(9000);
const show = [16, 18, 22, 25, 8, 33, 11, 0, 17, 12, 23, 34];
let n = 0;
const cast = async (id: number) => page.evaluate((id) => {
  const bv = (window as any).__rongce.app.battleView; const b = bv.battle;
  const g = b.groups.find((x: any) => x.side === 0 && x.status === 'active' && x.hero && !x.hero.dead);
  if (!g) return 'nogroup';
  g.gen.skills = [id]; g.cds = [0]; g.mp = g.maxMp = 999; g.hero.stun = 0;
  return b.castSkill(g.idx, 0) ? 'ok' : 'noplan';
}, id);
const results: Record<number, string> = {};
for (let id = 0; id < 36; id++) {
  results[id] = await cast(id);
  if (show.includes(id)) { await page.waitForTimeout(350); await page.screenshot({ path: `docs/shots/fx-${String(id).padStart(2, '0')}.png`, clip: { x: 200, y: 120, width: 900, height: 380 } }); n++; }
  else await page.waitForTimeout(120);
}
console.log(JSON.stringify(results));
console.log('errors', errs, n);
await browser.close();
