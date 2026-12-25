/** 立绘实验室：渲染指定武将的立绘合集。IDS=0,1,2 COLS=5 SCALE=0.8 OUT=docs/shots/x.png */
import { buildSync } from 'esbuild';
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const ids = (process.env.IDS ?? '0,1,2,3,4,5,6,7,8,9').split(',').map(Number);
const cols = Number(process.env.COLS ?? 5);
const scale = Number(process.env.SCALE ?? 0.8);
const out = process.env.OUT ?? 'docs/shots/lab.png';
const res = buildSync({ entryPoints: ['scripts/portrait-entry.ts'], bundle: true, write: false, format: 'iife', target: 'es2022' });
const code = res.outputFiles[0]!.text;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: code });
const url: string = await page.evaluate(([i, c, s]) => (window as any).__lab.sheet(i, c, s), [ids, cols, scale] as const);
fs.mkdirSync(out.replace(/[^/\\]+$/, ''), { recursive: true });
fs.writeFileSync(out, Buffer.from(url.split(',')[1]!, 'base64'));
await browser.close();
console.log('wrote', out);
