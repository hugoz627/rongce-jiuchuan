import { chromium } from '@playwright/test';
import fs from 'node:fs';
const d = 'docs/shots/rework1';
const b64 = (f: string) => 'data:image/png;base64,' + fs.readFileSync(`${d}/${f}`).toString('base64');
const rows = [
  ['选势力页', 'old-02-newgame.png', 'select-faction.png'],
  ['武将详情', 'old-11-general.png', 'general-attr.png'],
  ['野战', 'old-16-battle-field.png', 'battle-field.png'],
];
const html = `<body style="margin:0;background:#111;color:#eee;font:16px sans-serif"><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:6px;width:1900px">${rows.map(([t, o, n]) => `<div><div style="padding:4px">旧 · ${t}</div><img style="width:100%" src="${b64(o!)}"></div><div><div style="padding:4px">新 · ${t}</div><img style="width:100%" src="${b64(n!)}"></div>`).join('')}</div></body>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1912, height: 900 } });
await page.setContent(html);
await page.waitForTimeout(500);
await page.screenshot({ path: `${d}/compare-old-new.png`, fullPage: true });
await browser.close();
