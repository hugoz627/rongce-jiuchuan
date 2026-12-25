import { chromium } from '@playwright/test';
const base = process.env.BASE ?? 'http://localhost:4173';
const out = 'docs/shots';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await page.goto(base);
await page.click('#btn-new');
await page.click('#btn-start');
await page.click('#btn-tut-skip');
await page.waitForTimeout(500);
await page.click('#btn-enter');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/05-city-overview.png` });
for (const [tab, name] of [['内政', '06-city-domestic'], ['武将', '07-city-generals'], ['出征/调动', '08-city-expedition'], ['设施', '09-city-facilities'], ['人才与外交', '10-city-talent']]) {
  await page.click(`[data-tab="${tab}"]`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png` });
}
await page.click('[data-tab="武将"]');
await page.click('table.t tr:nth-child(2) button');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/11-general.png` });
console.log('errors', errs);
await browser.close();
