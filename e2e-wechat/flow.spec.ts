import { test, expect, Page } from '@playwright/test';
import { DEVICES, DeviceName, chooseAndStart, frame, layerIds, skipScenes, miniUrl, stageBattle, startMini, tapLabel, tapMark, trackErrors, waitLayer, waitNoLayer } from './helpers';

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

/** 选中的城（图标+城名+势力名）完整露在顶栏与情报卡之间，与卡片不相交 */
async function expectCityClear(page: Page, where: string): Promise<void> {
  await expect.poll(async () => page.evaluate(() => {
    const a = (window as any).__mini; const u = a.ui; const mv = a.mapView;
    const id = mv.selectedCity; const card = u.marks.get('infocard');
    if (id < 0 || !card) return 'no-selection';
    const r = mv.labelRect(id);
    const bar = u.area.y + 40;
    const inter = r.x < card.x + card.w && r.x + r.w > card.x && r.y < card.y + card.h && r.y + r.h > card.y;
    if (inter) return `城名与情报卡相交 city=${JSON.stringify(r)} card=${JSON.stringify(card)}`;
    if (r.y < bar) return `城被顶栏盖住 y=${r.y}`;
    if (r.x < u.safe.l || r.x + r.w > u.W - u.safe.r) return `城名越出安全区 x=${r.x}`;
    return 'ok';
  }), { message: where, timeout: 8000 }).toBe('ok');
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

    test('选中城池后，城与城名完整露在情报卡上方（开局首府与点按的敌城）', async ({ page }) => {
      await startMini(page, dev, { faction: 2 });
      await page.evaluate(() => { const a = (window as any).__mini; a.mapView.selectedArmy = -1; a.mapView.selectedCity = a.homeCity(); });
      await expectCityClear(page, `${dev} 首府`);
      // 把最近的敌城摆到屏幕下缘再点按，镜头应自动把它挪到卡片上方
      const id = await page.evaluate(() => {
        const R = (window as any).__rongce; const s = R.app.state; const mv = R.app.mapView; const h = R.app.homeCity();
        let best = -1; let bd = 1e9;
        for (const c of s.cities) { if (c.owner === s.player) continue; const p = R.campaign.planPath(s, s.player, h, c.id); const d = p ? p.length : 99; if (d < bd) { bd = d; best = c.id; } }
        mv.selectedCity = -1;
        return best;
      });
      await page.evaluate((cid) => {
        const R = (window as any).__rongce; const mv = R.app.mapView; const ui = R.app.ui;
        mv.cam.zoom = 0.9; mv.centerOn(cid);
        mv.cam.y -= (ui.H - 70 - ui.H / 2) / mv.cam.zoom; // 城落在屏幕下缘附近
        mv.clampCam();
      }, id);
      await tapMark(page, 'city-' + id);
      await expectCityClear(page, `${dev} 点按敌城 ${id}`);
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
      // 名牌互不重叠、全在顶栏之下；气泡一次最多一个（连续采样 8 秒）
      for (let i = 0; i < 16; i++) {
        const r = await page.evaluate(() => { const b = (window as any).__mini.battle; const u = (window as any).__mini.ui; const L = b.labelRects as Array<{ x: number; y: number; w: number; h: number }>; const bad: string[] = []; for (let a = 0; a < L.length; a++) { if (L[a]!.y < u.area.y + 40) bad.push('名牌被顶栏盖住'); if (L[a]!.x < 0 || L[a]!.x + L[a]!.w > u.W) bad.push('名牌越出屏幕'); for (let c = a + 1; c < L.length; c++) if (L[a]!.x < L[c]!.x + L[c]!.w && L[a]!.x + L[a]!.w > L[c]!.x && L[a]!.y < L[c]!.y + L[c]!.h && L[a]!.y + L[a]!.h > L[c]!.y) bad.push('名牌重叠'); } return { bad, bubbles: b.bubbles.length }; });
        expect(r.bad).toEqual([]); expect(r.bubbles).toBeLessThanOrEqual(1);
        await page.waitForTimeout(500);
      }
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
