/** 返工第三轮截图（docs/shots/rework3）。先 npm run build && npm run preview；战场图由 battle-lab.ts 拍，头像合集由本脚本拼。 */
import { chromium, Page } from '@playwright/test';
import fs from 'node:fs';
import { avatarRect, cropOf, IMG_H, IMG_W } from '../src/ui/portrait-assets';
import { GENERALS } from '../src/data/generals';
const out = 'docs/shots/rework3'; fs.mkdirSync(out, { recursive: true }); const browser = await chromium.launch(); const errs: string[] = [];
const SC: Array<[number, string, string]> = [[6, 'my2', 'scene-moyuan'], [1, 'cs2', 'scene-chisui'], [3, 'sy3', 'scene-suyue'], [7, 'xz2', 'scene-xiazhao'], [8, 'yg3', 'scene-yangu']];
const skip = async (p: Page, stop = false) => { for (let i = 0; i < 90 && (await p.locator('#scene').count()); i++) { const c = p.locator('.scene-choice').first(); if (await c.count()) { if (stop) return; await c.click(); } else await p.keyboard.press(' '); await p.waitForTimeout(80); } };
for (const [k, [f, id, name]] of SC.entries()) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173', deviceScaleFactor: 1.5 })).newPage(); p.setDefaultTimeout(120000);
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.addInitScript(() => { (window as any).__rongceSeed = 7; localStorage.setItem('rongce.settings', JSON.stringify({ tutorialDone: true })); });
  await p.goto('/'); await p.click('#btn-new'); await p.waitForTimeout(800); if (!k) await p.screenshot({ path: `${out}/select-faction.png` });
  await p.click(`[data-faction="${f}"]`); await p.click('#btn-start'); await p.waitForSelector('#scene');
  if (!k) { for (let i = 0; i < 4; i++) { await p.keyboard.press(' '); await p.waitForTimeout(250); } await p.waitForTimeout(600); await p.screenshot({ path: `${out}/scene-prologue.png` }); }
  await skip(p); await p.evaluate((x) => (window as any).__rongce.app.state.pendingScenes.push({ id: x, ctx: {} }), id); await p.waitForSelector('#scene'); await skip(p, true); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${name}.png` });
  if (k < 2) {
    await skip(p); await p.waitForTimeout(4200); await p.click('#btn-enter'); await p.click('[data-tab="武将"]'); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/city-generals-${k ? 'chisui' : 'moyuan'}.png` }); await p.keyboard.press('Escape');
    for (const g of k ? [27, 103] : [106, 159]) { await p.evaluate((x) => (window as any).__rongce.app.openGeneral(x), g); await p.waitForTimeout(500); if (g === 106) await p.screenshot({ path: `${out}/general-attr.png` }); await p.click('[data-gtab="lore"]'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/general-${g}.png` }); await p.keyboard.press('Escape'); await p.waitForTimeout(150); }
  }
  await p.context().close();
}
const page = await browser.newPage(); await page.evaluate('window.__name = (f) => f'); const COLS = 17;
const items = GENERALS.map((g) => ({ n: g.name, r: avatarRect(IMG_W, IMG_H, cropOf(g.id)), u: 'data:image/webp;base64,' + fs.readFileSync(`src/assets/portraits/${g.id}.webp`).toString('base64') }));
const b64 = await page.evaluate(async ([l, cols]) => { const S = 112; const H = 132; const c = document.createElement('canvas'); c.width = cols * S; c.height = Math.ceil(l.length / cols) * H; const g = c.getContext('2d')!; g.fillStyle = '#15161b'; g.fillRect(0, 0, c.width, c.height); g.font = '13px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.textAlign = 'center'; for (const [i, it] of l.entries()) { const im = new Image(); im.src = it.u; await im.decode(); const x = (i % cols) * S; const y = Math.floor(i / cols) * H; g.drawImage(im, it.r.x, it.r.y, it.r.s, it.r.s, x + 3, y + 3, S - 6, S - 6); g.fillStyle = '#d9cfb4'; g.fillText(it.n, x + S / 2, y + H - 5); } return c.toDataURL('image/jpeg', 0.88).split(',')[1]!; }, [items, COLS] as const);
fs.writeFileSync(`${out}/avatars-all.jpg`, Buffer.from(b64, 'base64')); console.log('errors', errs); await browser.close();
