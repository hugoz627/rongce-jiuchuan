/** 战斗截图与帧率：npx tsx scripts/battle-lab.ts [输出目录] [只拍名单,逗号分隔] */
import { buildSync } from 'esbuild';
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = process.argv[2] ?? 'docs/shots/rework3'; const only = process.argv[3]?.split(','); fs.mkdirSync(out, { recursive: true });
const res = buildSync({ entryPoints: ['scripts/battle-entry.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', outdir: 'x' });
const js = res.outputFiles.find((f) => f.path.endsWith('.js'))!.text; const css = res.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
const A = [[2, 0, 1500, 0], [14, 5, 1000, 1], [12, 3, 1200, 3]]; const B = [[0, 1, 1400, 2], [100, 6, 900, 1], [45, 4, 1100, 6]];
const S = (scenery: string, weather: string, light: string, t: number, x: object = {}) => ({ look: { scenery, weather, light }, a: A, b: B, fa: 2, fb: 0, t, ...x });
const SHOTS: Record<string, object> = {
  'battle-plain': S('plain', 'clear', 'day', 11), 'battle-hill': S('hill', 'cloudy', 'dusk', 12), 'battle-forest': S('forest', 'fog', 'dawn', 11), 'battle-river': S('river', 'rain', 'day', 12), 'battle-snow': S('snow', 'snow', 'day', 12),
  'cavalry-clash': S('plain', 'clear', 'day', 8, { a: [[14, 5, 1600, 0], [90, 5, 1500, 1], [94, 6, 1500, 0]], b: [[100, 6, 1500, 0], [101, 5, 1600, 0], [103, 5, 1500, 1]], fb: 1 }),
  'battle-march': S('plain', 'clear', 'dawn', 2.5), 'battle-rout': S('plain', 'cloudy', 'dusk', 24, { a: [[2, 0, 2000, 0], [14, 5, 1500, 1], [12, 3, 1500, 3]], b: [[0, 1, 900, 2], [100, 6, 600, 1], [45, 4, 700, 6]] }),
  'siege-assault': S('plain', 'clear', 'dusk', 17, { siege: 1, a: [[2, 0, 1800, 0], [15, 7, 900, 0], [12, 3, 1500, 3]], b: [[27, 0, 1000, 0], [24, 3, 1000, 0], [80, 2, 800, 0]], fb: 1 }),
  'siege-defend': S('snow', 'snow', 'day', 17, { siege: 0, a: [[17, 0, 1100, 0], [115, 3, 1100, 0], [75, 1, 900, 0]], b: [[8, 2, 1800, 1], [35, 0, 1700, 0], [38, 7, 900, 0]], fa: 0, fb: 8 }),
};
for (let f = 0; f < 7; f++) SHOTS['form-' + f] = S('plain', 'clear', 'day', 4, { a: [[2, 0, 720, f]], b: [[0, 0, 100, 0]] });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage();
page.on('pageerror', (e) => console.log('ERR', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text()); });
await page.setContent(`<html><head><style>${css}</style></head><body></body></html>`); const ids = new Set(Object.values(SHOTS).flatMap((o) => { const x = o as { a: number[][]; b: number[][] }; return [...x.a, ...x.b].map((g) => g[0]!); }));
await page.evaluate((f) => { (window as any).__portraitFiles = f; }, Object.fromEntries([...ids].filter((i) => fs.existsSync(`src/assets/portraits/${i}.webp`)).map((i) => [`${i}.webp`, 'data:image/webp;base64,' + fs.readFileSync(`src/assets/portraits/${i}.webp`).toString('base64')])));
await page.addScriptTag({ content: js });
for (const [n, o] of Object.entries(SHOTS)) {
  if (only && !only.includes(n)) continue;
  await page.evaluate((x) => (window as any).__lab.open(x), o); await page.waitForTimeout(500); if (process.env.FPS) { await page.waitForTimeout(6000); console.log(n, 'FPS', JSON.stringify(await page.evaluate(() => (window as any).__lab.stats()))); } await page.evaluate(() => (window as any).__lab.pause()); await page.waitForTimeout(350);
  await page.screenshot({ path: `${out}/${n}.png`, ...(n.startsWith('form-') ? { clip: { x: 40, y: 170, width: 480, height: 230 } } : {}) });
  console.log(n, JSON.stringify(await page.evaluate(() => (window as any).__lab.stats())));
}
await browser.close();
