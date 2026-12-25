/** 实测各分辨率、各像素倍率下的真实帧率：npx tsx scripts/fps-lab.ts [auto]
 *  auto 为开启自动降画质（玩家实际所见）；否则锁定倍率，测原始能力。每组跑 6 秒，双方共约 500 个单位。 */
import { buildSync } from 'esbuild';
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const auto = process.argv.includes('auto'); const res = buildSync({ entryPoints: ['scripts/battle-entry.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', outdir: 'x' });
const js = res.outputFiles.find((f) => f.path.endsWith('.js'))!.text; const css = res.outputFiles.find((f) => f.path.endsWith('.css'))!.text;
const G = { a: [[2, 0, 1800, 0], [14, 5, 1500, 1], [12, 3, 1500, 3]], b: [[0, 1, 1800, 2], [100, 6, 1500, 1], [45, 4, 1500, 6]], fa: 2, fb: 0 }; const look = { scenery: 'plain', weather: 'clear', light: 'day' };
const CASES: Array<[string, number, number, number]> = [['1280×720', 1280, 720, 1], ['1280×720', 1280, 720, 2], ['1920×1080', 1920, 1080, 1], ['1920×1080', 1920, 1080, 1.5], ['1920×1080', 1920, 1080, 2]];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'] }); const rows: string[] = [];
for (const [name, w, h, d] of CASES.filter((c) => !auto || c[3] > 1)) for (const siege of [false, true]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d })).newPage(); await page.setContent(`<html><head><style>${css}</style></head><body></body></html>`); await page.addScriptTag({ content: js });
  await page.evaluate('window.__name = (f) => f'); // tsx 编译时插入的辅助函数
  await page.evaluate((o) => (window as any).__lab.open(o), { look, ...G, t: 6, ...(siege ? { siege: 1 } : {}) });
  if (!auto) await page.evaluate(() => (window as any).__lab.lock());
  await page.waitForTimeout(auto ? 7000 : 1500);
  const r = await page.evaluate(() => new Promise<{ fps: number; p95: number }>((ok) => { const t: number[] = []; const f = (n: number) => { t.push(n); if (n - t[0]! < 6000) requestAnimationFrame(f); else { const dt = t.slice(1).map((x, i) => x - t[i]!).sort((a, b) => a - b); ok({ fps: ((t.length - 1) * 1000) / (t[t.length - 1]! - t[0]!), p95: dt[Math.floor(dt.length * 0.95)]! }); } }; requestAnimationFrame(f); }));
  const s = await page.evaluate(() => (window as any).__lab.stats());
  rows.push(`| ${name} | ${d} 倍 | ${siege ? '攻城' : '野战'} | ${s.n} | ${r.fps.toFixed(1)} | ${r.p95.toFixed(0)} ms | ${s.cost.toFixed(1)} ms | ${s.dpr} 倍 |`); console.log(rows[rows.length - 1]); await page.context().close();
}
await browser.close(); fs.writeFileSync(`.tmp/fps-${auto ? 'auto' : 'raw'}.md`, rows.join('\n') + '\n');
