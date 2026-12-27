/** 小游戏截图：在浏览器里用 wx 模拟层 + 触摸事件走一遍，输出到 docs/shots/wechat/。
 *  先 npm run build:wechat && npm run build:wechat-web，并起 preview（npm run preview:wechat-web）。
 *  用法：npx tsx scripts/shots-wechat.ts [阶段：1|2|all]   BASE=http://localhost:4174 */
import { chromium, Page } from '@playwright/test';
import fs from 'node:fs';
import { DEVICES, DeviceName, layerIds, miniUrl, stageBattle, startMini, tapAt, tapLabel, tapMark, waitLayer, waitNoLayer, hasLabel } from '../e2e-wechat/helpers';

const BASE = process.env.BASE ?? 'http://localhost:4174';
const OUT = 'docs/shots/wechat';
fs.mkdirSync(OUT, { recursive: true });
const stage = process.argv[2] ?? 'all';
const only = (process.env.DEVS ?? 'iphone14,iphoneSE,android').split(',');

const KEEP_SMALL = /-(02-newgame|05-map|07-expedition|09-battle-early|11-battle-fight|10-city-overview|11-city-domestic|20-general)$/;
async function shot(page: Page, name: string): Promise<void> {
  if (!name.startsWith('iphone14') && !KEEP_SMALL.test(name)) return;
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
}

async function withDevice(dev: DeviceName, fn: (page: Page) => Promise<void>): Promise<void> {
  const d = DEVICES[dev];
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, baseURL: BASE });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
  try { await fn(page); } finally { await browser.close(); }
}

async function stage1(dev: DeviceName, tag: string): Promise<void> {
  await withDevice(dev, async (page) => {
    const q = '&overlay=1';
    await page.addInitScript(() => { (window as any).__rongceSeed = 7; });
    await page.goto(miniUrl(dev, q));
    await waitLayer(page, 'title'); await page.waitForTimeout(1200);
    await shot(page, `${tag}-01-title`);
    await tapLabel(page, '新的征程'); await waitLayer(page, 'newgame');
    await page.waitForFunction(() => (window as any).__mini.portraits.packReady, null, { timeout: 15000 }); await page.waitForTimeout(500);
    await tapMark(page, 'faction-1'); await shot(page, `${tag}-02-newgame`);
    await tapLabel(page, '踏上征程'); await waitLayer(page, 'coach'); await page.waitForTimeout(300);
    if (dev === 'iphone14') await shot(page, `${tag}-03-tutorial`);
    await tapLabel(page, '跳过'); await waitLayer(page, 'scene'); await page.waitForTimeout(1800);
    if (dev === 'iphone14') await shot(page, `${tag}-04-story`);
    // 把剧情点完（取第一项抉择）
    for (let i = 0; i < 60 && (await layerIds(page)).includes('scene'); i++) {
      const c = await page.evaluate(() => { for (const [k, r] of (window as any).__mini.ui.marks) if (k.startsWith('choice-')) return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; return null; });
      if (c) { await tapAt(page, c); continue; }
      await page.touchscreen.tap(420, 150); await page.waitForTimeout(90);
    }
    await page.waitForTimeout(600);
    await shot(page, `${tag}-05-map`);
    // 选一座敌城
    const enemy = await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; const h = R.app.homeCity(); let best = -1; let bd = 1e9; for (const c of s.cities) { if (c.owner === s.player) continue; const p = R.campaign.planPath(s, s.player, h, c.id); const d = p ? p.length : 99; if (d < bd) { bd = d; best = c.id; } } R.app.mapView.centerOn(best); R.app.mapView.cam.zoom = 0.9; R.app.mapView.clampCam(); const m = R.app.mapView; m.selectedCity = -1; return best; });
    await page.waitForTimeout(300);
    // 真实点按：城靠近画面下缘时，镜头应自动把它移到信息卡上方
    await page.evaluate((id) => { const R = (window as any).__rongce; const m = R.app.mapView; const c = R.app.state.cities[id]; void c; m.cam.y += 70; m.clampCam(); }, enemy);
    await page.waitForTimeout(250);
    await tapMark(page, `city-${enemy}`); await page.waitForTimeout(900);
    await shot(page, `${tag}-06-map-enemy-${enemy}`);
    if (dev === 'iphone14') {
      await tapLabel(page, '菜单'); await waitLayer(page, 'menu'); await shot(page, `${tag}-06b-menu`);
      await tapLabel(page, '设置'); await waitLayer(page, 'settings'); await shot(page, `${tag}-06c-settings`);
      await tapLabel(page, '‹ 返回'); await waitNoLayer(page, 'settings');
      await tapLabel(page, '菜单'); await tapLabel(page, '存档'); await waitLayer(page, 'saves'); await shot(page, `${tag}-06d-saves`);
      await tapLabel(page, '‹ 返回'); await waitNoLayer(page, 'saves');
      await tapLabel(page, '菜单'); await tapLabel(page, '帮助'); await waitLayer(page, 'help'); await shot(page, `${tag}-06e-help`);
      await tapLabel(page, '‹ 返回'); await waitNoLayer(page, 'help');
    }
    await page.evaluate(() => { const a = (window as any).__mini; a.mapView.selectedCity = a.homeCity(); a.mapView.centerOn(a.homeCity()); });
    await page.waitForTimeout(200);
    await tapLabel(page, '出征/调动'); await waitLayer(page, 'expedition'); await page.waitForTimeout(300);
    await shot(page, `${tag}-07-expedition`);
    await page.evaluate(() => (window as any).__mini.ui.pop('expedition'));
    await page.evaluate(() => { const s = (window as any).__rongce.app.state; for (const f of s.factions) { f.truce = {}; } });
    await stageBattle(page, 'field');
    await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; for (const a of s.armies) for (const id of a.generals) { const g = s.generals[id]; g.troops = a.faction === s.player ? 2600 : 800; } });
    await page.evaluate(() => (window as any).__mini.setSpeed(8));
    await waitLayer(page, 'battle-prompt', 40000); await page.waitForTimeout(300);
    await shot(page, `${tag}-08-battle-prompt`);
    await tapLabel(page, '亲自指挥'); await waitLayer(page, 'battle');
    await page.waitForTimeout(2500); await shot(page, `${tag}-09-battle-early`);
    // 放一个技能并长按看说明
    const sk = await page.evaluate(() => { const u = (window as any).__mini.ui; const hs = u.hits.filter((h: any) => h.long && h.r.x > u.W * 0.72 && h.r.y > u.H * 0.55); return hs[0] ? { x: hs[0].r.x + hs[0].r.w / 2, y: hs[0].r.y + hs[0].r.h / 2 } : null; });
    if (sk) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sk.x, y: sk.y, id: 1 }] });
      await page.waitForTimeout(700); await shot(page, `${tag}-10-battle-skill-hint`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(200);
      await page.touchscreen.tap(420, 60); // 点按空白处收起说明
      await page.waitForTimeout(150);
    }
    await tapLabel(page, '自动'); await page.waitForTimeout(4000); await shot(page, `${tag}-11-battle-fight`);
    await page.evaluate(() => { const b = (window as any).__mini.battle; b.speed = 4; });
    await waitLayer(page, 'battle-result-dlg', 120000).catch(() => {});
    if ((await layerIds(page)).includes('battle-result-dlg')) { await shot(page, `${tag}-12-battle-result`); await tapLabel(page, '继续'); await waitLayer(page, 'battle-result').catch(async () => { console.log('LAYERS', await layerIds(page)); throw new Error('no battle-result'); }); await shot(page, `${tag}-13-war-report`); await tapLabel(page, '确定'); await waitNoLayer(page, 'battle-result'); }
    // 可能还有后续的遭遇战：快速结算掉，直到回到大地图
    for (let i = 0; i < 6 && (await layerIds(page)).length > 1; i++) {
      if (await hasLabel(page, '快速结算')) await tapLabel(page, '快速结算'); else if (await hasLabel(page, '确定')) await tapLabel(page, '确定'); else if (await hasLabel(page, '跳过')) await tapLabel(page, '跳过'); else await page.touchscreen.tap(420, 150);
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(300); await shot(page, `${tag}-14-map-after`);
  });
}

if (stage === '1' || stage === 'all') {
  if (only.includes('iphone14')) await stage1('iphone14', 'iphone14-844x390');
  if (only.includes('iphoneSE')) await stage1('iphoneSE', 'small-667x375');
  if (only.includes('android')) await stage1('android', 'tall-932x430');
}
void hasLabel; void tapMark;

// ---------------- 第二段：内政、武将、任务、势力等 ----------------
async function stage2(dev: DeviceName, tag: string): Promise<void> {
  await withDevice(dev, async (page) => {
    await startMini(page, dev, { faction: 2, query: '&overlay=1' });
    await page.waitForFunction(() => (window as any).__mini.portraits.packReady, null, { timeout: 15000 });
    await page.evaluate(() => (window as any).__mini.openCurrentCity());
    await waitLayer(page, 'city'); await page.waitForTimeout(500);
    const tabs: Array<[string, string]> = [['概览', '10-city-overview'], ['内政', '11-city-domestic'], ['武将', '12-city-generals'], ['运输', '13-city-transport'], ['出征', '14-city-expedition'], ['设施', '15-city-facilities'], ['人才', '16-city-talent'], ['委任', '17-city-delegate']];
    for (const [label, name] of tabs) {
      if (dev !== 'iphone14' && label !== '概览' && label !== '内政') continue;
      await tapLabel(page, label); await page.waitForTimeout(350); await shot(page, `${tag}-${name}`);
    }
    if (dev === 'iphone14') {
      await tapLabel(page, '内政'); await tapLabel(page, '开发农业'); await tapLabel(page, '派遣'); await page.waitForTimeout(400); await shot(page, `${tag}-11b-city-domestic-after`);
    }
    await page.evaluate(() => { const a = (window as any).__mini; a.openGeneral(a.state.factions[a.state.player].ruler); });
    await page.waitForTimeout(700); await page.evaluate(() => { (window as any).__mini.ui.toasts = []; (window as any).__mini.ui.invalidate(); }); await shot(page, `${tag}-20-general`);
    if (dev === 'iphone14') { await tapLabel(page, '生平关系'); await page.waitForTimeout(400); await shot(page, `${tag}-21-general-lore`); }
    await page.evaluate(() => { const a = (window as any).__mini; a.ui.layers.length = 1; a.ui.invalidate(); });
    if (dev !== 'iphone14') return;
    const pages: Array<[string, string, string]> = [['武将', 'genlist', '22-generals'], ['任务', 'quests', '23-quests'], ['势力', 'factions', '24-factions'], ['战报', 'log', '25-log'], ['体验模式', 'sandbox', '26-sandbox'], ['直接体验', 'direct', '27-direct']];
    for (const [label, layer, name] of pages) {
      await tapLabel(page, '菜单'); await tapLabel(page, label); await waitLayer(page, layer); await page.waitForTimeout(400); await shot(page, `${tag}-${name}`);
      if (layer === 'direct') { await tapLabel(page, '直接进剧情'); await page.waitForTimeout(400); await shot(page, `${tag}-27b-direct-story`); }
      await tapLabel(page, '‹ 返回'); await waitNoLayer(page, layer);
    }
    // 敌城情报
    const enemy = await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; for (const c of s.cities) if (c.owner !== s.player) return c.id; return -1; });
    await page.evaluate((id) => (window as any).__mini.openCityInfo(id), enemy); await waitLayer(page, 'cityinfo'); await page.waitForTimeout(400); await shot(page, `${tag}-28-city-info`);
    await page.evaluate(() => { (window as any).__mini.ui.layers.length = 1; (window as any).__mini.ui.invalidate(); });
    // 存档页（有存档时）
    await tapLabel(page, '菜单'); await tapLabel(page, '存档'); await waitLayer(page, 'saves'); await tapLabel(page, '保存'); await page.waitForTimeout(400); await shot(page, `${tag}-29-saves-with-data`);
    await page.evaluate(() => { (window as any).__mini.ui.layers.length = 1; (window as any).__mini.ui.invalidate(); });
    // 提醒与结局：结局页
    await page.evaluate(() => { (window as any).__mini.ui.toasts = []; });
    await page.evaluate(() => { const a = (window as any).__mini; a.state.ending = { kind: 'victory', text: '九川归一，诸侯俯首。史官提笔，写下这一年的末尾。' }; a.ended = true; a.showEnding(); });
    await page.waitForTimeout(400); await shot(page, `${tag}-30-ending`);
  });
}
if (stage === '2' || stage === 'all') {
  if (only.includes('iphone14')) await stage2('iphone14', 'iphone14-844x390');
  if (only.includes('iphoneSE')) await stage2('iphoneSE', 'small-667x375');
  if (only.includes('android')) await stage2('android', 'tall-932x430');
}
