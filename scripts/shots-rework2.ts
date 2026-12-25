/** 返工第二轮截图（docs/shots/rework2）。先 npm run build && npm run preview，再运行本脚本；战场图由 scripts/battle-lab.ts 拍。
 *  任务界面取自真实流程：由任务托管推进若干月后打开，不手工塞入章节。 */
import { chromium, Page } from '@playwright/test';
import fs from 'node:fs';
const out = 'docs/shots/rework2'; fs.mkdirSync(out, { recursive: true });
const NAME = ['xuanshuang', 'chisui', 'canglan', 'suyue', 'jinyao', 'bichao', 'moyuan', 'xiazhao', 'yangu', 'qiyun']; const SCENE = ['xs3', 'cs2', 'm4', 'sy3', 'jy2', 'bc4', 'my2', 'xz2', 'yg3', 'qy2'];
const browser = await chromium.launch(); const errs: string[] = [];
const open = async (f: number): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:4173', deviceScaleFactor: 1.5 })).newPage(); page.setDefaultTimeout(120000);
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await page.addInitScript(() => { (window as any).__rongceSeed = 7; localStorage.setItem('rongce.settings', JSON.stringify({ tutorialDone: true })); });
  await page.goto('/'); await page.click('#btn-new'); if (f === 0) await page.screenshot({ path: `${out}/select-faction.png` });
  await page.click(`[data-faction="${f}"]`); await page.click('#btn-start'); await page.waitForSelector('#scene'); return page;
};
const skip = async (page: Page, stopAtChoice = false) => { for (let i = 0; i < 90 && (await page.locator('#scene').count()); i++) { const c = page.locator('.scene-choice').first(); if (await c.count()) { if (stopAtChoice) return; await c.click(); } else await page.keyboard.press(' '); await page.waitForTimeout(70); } };
const work = async (list: number[]) => { for (const f of list) {
  const page = await open(f); await skip(page);
  await page.evaluate((id) => (window as any).__rongce.app.state.pendingScenes.push({ id, ctx: { city: 11, foe: 1 } }), SCENE[f]!); await page.waitForSelector('#scene');
  if (f === 5) for (let i = 0; i < 7; i++) { await page.keyboard.press(' '); await page.waitForTimeout(250); } else await skip(page, true);
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove())); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/scene-${NAME[f]}.png` });
  await page.context().close();
} };
// 任务与武将界面：另开干净的对局，不塞任何剧情
const panels = async (f: number) => {
  const page = await open(f); await skip(page); const calm = async () => { await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove())); await page.waitForTimeout(150); };
  if (f === 0) for (const [id, n] of [[17, 'luochengjun'], [106, 'ningyanling']] as const) { await page.evaluate((x) => (window as any).__rongce.app.openGeneral(x), id); await calm(); if (id === 17) await page.screenshot({ path: `${out}/general-attr.png` }); await page.click('[data-gtab="lore"]'); await calm(); await page.screenshot({ path: `${out}/general-lore-${n}.png` }); await page.keyboard.press('Escape'); }
  else {
    await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; for (let d = 0; d < 330 && !s.ending; d++) { const r = R.game.advanceDay(s, 'quest'); if (r.pending.length) R.game.resolveAllAuto(s, r.pending); } R.app.refresh(); });
    await skip(page); await page.waitForTimeout(600); await skip(page); await page.click('#btn-quests'); await page.waitForTimeout(300);
    for (const [tab, nm] of [['main', 'main'], ['personal', 'personal'], ['dispatch', 'dispatch'], ['history', 'history']] as const) { await page.click(`[data-qtab="${tab}"]`); await calm(); await page.screenshot({ path: `${out}/quest-${nm}-${NAME[f]}.png` }); }
  }
  await page.context().close();
};
if (process.env.ONLY !== 'panels') await Promise.all([work([0, 1, 2, 3, 4]), work([5, 6, 7, 8, 9])]);
for (const f of [0, 2, 6]) await panels(f); // 页内快进会占满渲染进程，逐个来
// 拼图：七阵对比、与上一版战场并排
const b64 = (f: string) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'); const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
const forms = ['方圆阵', '锋矢阵', '鱼鳞阵', '鹤翼阵', '长蛇阵', '偃月阵', '散星阵'];
const css = '<style>body{margin:0;background:#15161a;color:#eee;font:18px "Microsoft YaHei","Noto Sans CJK SC",sans-serif}div.g{display:grid;gap:8px;padding:8px}img{width:100%;display:block}p{margin:4px 0}</style>';
if (fs.existsSync(`${out}/form-0.png`)) { await page.setContent(`${css}<div class="g" style="grid-template-columns:1fr 1fr 1fr">${forms.map((n, i) => `<div><p>${n}</p><img src="${b64(`${out}/form-${i}.png`)}"></div>`).join('')}</div>`); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/formations.png`, fullPage: true, timeout: 120000 }); for (let i = 0; i < 7; i++) fs.rmSync(`${out}/form-${i}.png`); }
if (fs.existsSync(`${out}/battle-plain.png`)) { const pair = [['野战', 'battle-field.png', 'battle-plain.png'], ['攻城', 'battle-siege.png', 'siege-assault.png']] as const; await page.setContent(`${css}<div class="g" style="grid-template-columns:1fr 1fr">${pair.map(([n, a, b]) => `<div><p>${n} · 第一轮</p><img src="${b64(`docs/shots/rework1/${a}`)}"></div><div><p>${n} · 本轮</p><img src="${b64(`${out}/${b}`)}"></div>`).join('')}</div>`); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/compare-old-new.png`, fullPage: true, timeout: 120000 }); }
console.log('errors', errs); await browser.close();
