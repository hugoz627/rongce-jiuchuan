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
await page.click('[data-faction="1"]');
await page.click('#btn-start');
await page.click('#btn-tut-skip');
const kind = process.env.KIND ?? 'siege';
await page.evaluate((kind) => {
  const R = (window as any).__rongce;
  const s = R.app.state;
  const my = s.player;
  // 补强兵力便于出现 400+ 士兵
  const gens = s.generals.filter((g: any) => g.status === 'active' && g.faction === my);
  for (const g of gens) { g.troops = Math.min(1400, 400 + g.lv * 100); }
  const home = R.app.homeCity();
  const { NEIGHBORS } = (window as any).__rongce.core;
  void NEIGHBORS;
  const nb = (window as any).__nb as number[] | undefined;
  void nb;
  // 找相邻敌城
  const roads = (R.app.mapView as any);
  void roads;
  const cities = s.cities;
  let target = -1;
  for (const c of cities) if (c.owner !== my) { const pa = R.campaign.planPath(s, my, home, c.id); if (pa && pa.length === 2) { target = c.id; break; } }
  if (target < 0) for (const c of cities) if (c.owner !== my) { const pa = R.campaign.planPath(s, my, home, c.id); if (pa && pa.length <= 3) { target = c.id; break; } }
  const mine = R.core.generalsInCity(s, home, my).slice(0, 5).map((g: any) => g.id);
  // 给敌城加强守军
  const eo = s.cities[target].owner;
  const egs = R.core.generalsInCity(s, target, eo);
  for (const g of egs) g.troops = Math.min(1400, 500 + g.lv * 90);
  const r = R.campaign.dispatchArmy(s, home, mine, target);
  if (kind === 'field') {
    // 野战：让一支敌军与我军相遇
    const a = r.army;
    const efac = eo;
    const eg = egs.slice(0, 3).map((g: any) => g.id);
    const er = R.campaign.dispatchArmy(s, target, eg, home);
    const ea = er.army;
    a.seg = 0; a.t = 0.5; ea.seg = 0; ea.t = 0.5; a.noBattleUntil = 0; ea.noBattleUntil = 0;
    void efac;
  } else {
    r.army.seg = r.army.path.length - 2; r.army.t = 0.98;
  }
  R.app.refresh();
}, kind);
await page.screenshot({ path: `${out}/12-map-army.png` });
await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
await page.waitForSelector('#btn-command', { timeout: 60000 });
await page.screenshot({ path: `${out}/13-battle-prompt.png` });
await page.click('#btn-command');
await page.waitForTimeout(500);
await page.evaluate(() => { const b = (window as any).__rongce.app.battleView; b.setSpeed(2); });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/14-battle-${kind}-a.png` });
// 放技能
await page.keyboard.press('z'); await page.keyboard.press('x'); await page.keyboard.press('c');
await page.keyboard.press('2'); await page.keyboard.press('z'); await page.keyboard.press('x');
await page.keyboard.press('3'); await page.keyboard.press('z'); await page.keyboard.press('x');
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/15-battle-${kind}-b.png` });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/16-battle-${kind}-c.png` });
const stat = await page.evaluate(() => { const b = (window as any).__rongce.app.battleView.battle; return { sprites: b.alive[0].length + b.alive[1].length, fps: (window as any).__battleFps, time: b.time }; });
console.log(stat);
console.log('errors', errs);
await browser.close();
