import { test, expect, Page } from '@playwright/test';
import { DEVICES, DeviceName, chooseAndStart, frame, layerIds, skipScenes, miniUrl, stageBattle, startMini, tapLabel, trackErrors, waitLayer, waitNoLayer } from './helpers';

/** 版面不变量：按钮不越过安全区、不压到胶囊按钮，触控目标不小于 34 像素 */
async function checkLayout(page: Page, where: string): Promise<void> {
  await frame(page);
  const bad = await page.evaluate(() => {
    const a = (window as any).__mini; const u = a.ui;
    const cap = u.capsule; const out: string[] = [];
    for (const h of u.hits) {
      const k = h.key as string;
      if (k.endsWith('|hot') || k.startsWith('scroll:') || k.endsWith('|card') || k.endsWith('|row') || k.endsWith('|gtile') || k.endsWith('|gcard') || h.quiet) continue;
      const r = h.clip ?? h.r;
      const label = k.split('|').slice(4).join('|');
      if (r.x < u.safe.l - 1 || r.x + r.w > u.W - u.safe.r + 1) out.push(`越出左右安全区：${label} x=${r.x.toFixed(0)}..${(r.x + r.w).toFixed(0)}`);
      if (r.y + r.h > u.H - u.safe.b + 1 && r.h > 40) out.push(`越出底部安全区：${label}`);
      if (cap && r.x + r.w > cap.x - 2 && r.x < cap.x + cap.w + 2 && r.y < cap.y + cap.h + 2 && r.y + r.h > cap.y - 2) out.push(`压到胶囊按钮：${label}`);
      if (Math.min(r.w, r.h) < 34) out.push(`触控目标过小：${label} ${r.w.toFixed(0)}×${r.h.toFixed(0)}`);
    }
    return out;
  });
  expect(bad, `${where} 版面问题`).toEqual([]);
}

for (const dev of Object.keys(DEVICES) as DeviceName[]) {
  test.describe(`手机尺寸 ${dev}`, () => {
    test.use({ viewport: DEVICES[dev].viewport });

    test('标题 → 选势力 → 大地图：触控平移与双指缩放', async ({ page, context }) => {
      const errs = trackErrors(page);
      await page.addInitScript(() => localStorage.setItem('wx:rongce.settings', JSON.stringify({ tutorialDone: true })));
      await page.goto(miniUrl(dev));
      await waitLayer(page, 'title');
      await checkLayout(page, '标题');
      await tapLabel(page, '新的征程'); await waitLayer(page, 'newgame');
      await checkLayout(page, '选势力');
      await chooseAndStart(page, { faction: 2 });
      await checkLayout(page, '大地图');
      const cam = () => page.evaluate(() => { const c = (window as any).__mini.mapView.cam; return { x: c.x, y: c.y, z: c.zoom }; });
      const cdp = await context.newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Array<[number, number]>) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
      const c0 = await cam();
      await touch('touchStart', [[400, 200]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[400 - i * 30, 200 + i * 10]]);
      await touch('touchEnd', []);
      await frame(page);
      const c1 = await cam();
      expect(c1.x).toBeGreaterThan(c0.x + 100); expect(c1.y).toBeLessThanOrEqual(c0.y); // 向左下拖，镜头向右上（纵向可能已到地图边缘）
      await touch('touchStart', [[360, 200], [440, 200]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[360 - i * 12, 200], [440 + i * 12, 200]]);
      await touch('touchEnd', []);
      await frame(page);
      expect((await cam()).z).toBeGreaterThan(c1.z * 1.3);
      expect(errs).toEqual([]);
    });

    test('一场完整战斗：点按选将、下令、放技能、自动、结算，回到大地图', async ({ page }) => {
      const errs = trackErrors(page);
      await startMini(page, dev, { faction: 2 });
      await page.evaluate(() => { const s = (window as any).__rongce.app.state; for (const f of s.factions) f.truce = {}; });
      await stageBattle(page, 'field');
      await page.evaluate(() => (window as any).__mini.setSpeed(8));
      await waitLayer(page, 'battle-prompt', 60000);
      await checkLayout(page, '战前提示');
      await tapLabel(page, '亲自指挥');
      await waitLayer(page, 'battle');
      await page.waitForTimeout(1500);
      await checkLayout(page, '战斗');
      await tapLabel(page, '突击');
      await expect.poll(() => page.evaluate(() => { const b = (window as any).__mini.battle; return b.battle.groups[b.selected].order; })).toBe('charge');
      await tapLabel(page, '寻敌将');
      await tapLabel(page, '更多'); await waitLayer(page, 'battle-more'); await checkLayout(page, '战斗菜单');
      await tapLabel(page, '继续战斗'); await waitNoLayer(page, 'battle-more');
      await tapLabel(page, '自动');
      await page.evaluate(() => { (window as any).__mini.battle.speed = 4; });
      await waitLayer(page, 'battle-result-dlg', 150000);
      await tapLabel(page, '继续');
      await waitLayer(page, 'battle-result');
      await tapLabel(page, '确定');
      await waitNoLayer(page, 'battle-result');
      // 战后可能还有排队的遭遇战与剧情：快速结算掉直到回到大地图
      for (let i = 0; i < 8 && (await layerIds(page)).length > 1; i++) {
        if ((await layerIds(page)).includes('battle-prompt')) { await tapLabel(page, '快速结算'); await waitLayer(page, 'battle-result'); await tapLabel(page, '确定'); await waitNoLayer(page, 'battle-result'); } else await skipScenes(page);
      }
      expect(await layerIds(page)).toEqual(['game']);
      expect(await page.evaluate(() => (window as any).__mini.battleStats)).toMatchObject({ units: expect.any(Number) });
      expect(errs).toEqual([]);
    });
  });
}
