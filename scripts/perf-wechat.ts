/** 小游戏战斗性能采样：三档画质 × CPU 降速（1x / 4x），同屏 400+ 单位。
 *  只能在桌面 Chromium（软件光栅）里跑，数字用来比较档位之间的相对成本，不代表手机真机。
 *  先 npm run build:wechat-web 并起 preview。用法：npx tsx scripts/perf-wechat.ts > docs/wechat-perf.json */
import { chromium } from '@playwright/test';
import { stageBattle, startMini, tapLabel, waitLayer } from '../e2e-wechat/helpers';

const BASE = process.env.BASE ?? 'http://localhost:4174';
const rows: Array<Record<string, unknown>> = [];
for (const quality of ['low', 'medium', 'high'] as const) {
  for (const throttle of [1, 4]) {
    const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, baseURL: BASE });
    const page = await ctx.newPage();
    await page.addInitScript(() => { (window as any).__name = (f: unknown) => f; });
    await page.addInitScript((q) => localStorage.setItem('wx:rongce.settings', JSON.stringify({ tutorialDone: true, quality: q })), quality);
    await startMini(page, 'iphone14', { faction: 2, query: '&dpr=3' });
    await page.evaluate(() => { const s = (window as any).__rongce.app.state; for (const f of s.factions) f.truce = {}; });
    await stageBattle(page, 'field');
    await page.evaluate(() => { const R = (window as any).__rongce; const s = R.app.state; for (const a of s.armies) for (const id of a.generals) s.generals[id].troops = 2400; R.app.setSpeed(8); });
    await waitLayer(page, 'battle-prompt', 60000);
    await tapLabel(page, '亲自指挥'); await waitLayer(page, 'battle');
    await page.evaluate(() => { (window as any).__mini.battle.toggleAuto(); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.waitForTimeout(6000); // 两军接战后再采样
    const r = await page.evaluate(() => new Promise<{ fps: number; p95: number; max: number; units: number; costMs: number; dpr: number }>((resolve) => {
      const ts: number[] = []; const t0 = performance.now();
      const tick = (t: number) => { ts.push(t); if (t - t0 < 8000) requestAnimationFrame(tick); else {
        const d = ts.slice(1).map((x, i) => x - ts[i]!).sort((a, b) => a - b);
        const st = (window as any).__mini.battle.stats();
        resolve({ fps: Math.round((ts.length - 1) / ((ts[ts.length - 1]! - ts[0]!) / 1000) * 10) / 10, p95: Math.round(d[Math.floor(d.length * 0.95)]!), max: Math.round(d[d.length - 1]!), units: st.units, costMs: st.costMs, dpr: st.dpr });
      } };
      requestAnimationFrame(tick);
    }));
    rows.push({ quality, cpuThrottle: `${throttle}x`, ...r });
    console.error(quality, throttle, JSON.stringify(r));
    await browser.close();
  }
}
console.log(JSON.stringify({ env: { browser: 'Chromium headless (swiftshader 软件光栅)', viewport: '844×390', note: '桌面 CPU，非真机' }, rows }, null, 2));
