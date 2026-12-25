/** 立绘入库：把一批原图裁成 3:4、缩到 480×640、压成 WebP，并生成合集图供人检查。
 *  用法：npx tsx scripts/import-portraits.ts <原图目录> [--out 目录] [--sheet 目录] [--dry] [--force]
 *  原图命名 general-<id>.jpg（也认 .jpeg/.png/.webp）。可反复运行：按原图内容比对，只处理新增和有变动的，--force 全部重做。
 *  只读取原图目录，不会写入。
 *  不联网、不改原图；压缩用 Playwright 自带的 Chromium 完成，无需另装图像库。 */
import { chromium, Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GENERALS } from '../src/data/generals';
import { DEFAULT_CROP, IMG_H, IMG_W, avatarRect } from '../src/ui/portrait-assets';

export const MAX_ONE = 44 * 1024;
export const MAX_ALL = 7.5 * 1024 * 1024;
const args = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1]! : d; };
const src = args[0]; const out = opt('--out', 'src/assets/portraits'); const sheetDir = opt('--sheet', 'docs/shots/portraits'); const dry = args.includes('--dry'); const force = args.includes('--force');
if (!src || src.startsWith('--') || !fs.existsSync(src)) { console.error('用法：npx tsx scripts/import-portraits.ts <原图目录> [--out 目录] [--sheet 目录] [--dry]'); process.exit(2); }

const found = new Map<number, string>(); const skipped: string[] = [];
for (const f of fs.readdirSync(src)) { const m = /^general-(\d+)\.(jpe?g|png|webp)$/i.exec(f); const id = m ? Number(m[1]) : -1; if (m && GENERALS[id]) { if (found.has(id)) skipped.push(`${f}（与 ${path.basename(found.get(id)!)} 重号）`); else found.set(id, path.join(src, f)); } else if (/\.(jpe?g|png|webp)$/i.test(f)) skipped.push(f); }
if (skipped.length) console.log('跳过（名称不合或编号不存在）：', skipped.join('、'));
if (!found.size) { console.error('没有找到 general-<id>.jpg'); process.exit(1); }
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(sheetDir, { recursive: true });
const cropFile = path.join(out, 'crops.json'); const crops: Record<string, [number, number, number]> = fs.existsSync(cropFile) ? JSON.parse(fs.readFileSync(cropFile, 'utf8')) : {};
// 原图指纹：同一张图不重复压缩
const markFile = path.join(out, 'imported.json'); const marks: Record<string, string> = fs.existsSync(markFile) ? JSON.parse(fs.readFileSync(markFile, 'utf8')) : {};
const sum = (f: string) => createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
const todo = [...found].sort((a, b) => a[0] - b[0]).filter(([id, f]) => force || !fs.existsSync(path.join(out, `${id}.webp`)) || marks[id] !== sum(f));
const mime = (f: string) => (/png$/i.test(f) ? 'image/png' : /webp$/i.test(f) ? 'image/webp' : 'image/jpeg');

const browser = await chromium.launch(); const warn: string[] = [];
const open = async () => { const p = await browser.newPage(); await p.setContent('<body></body>'); await p.evaluate('window.__name = (f) => f'); return p; }; // __name：tsx 编译时插入的辅助函数，页面里没有
const page = await open();
const work = async (page: Page) => { for (let job = todo.shift(); job; job = todo.shift()) {
  const [id, file] = job;
  const url = `data:${mime(file)};base64,${fs.readFileSync(file).toString('base64')}`;
  const r = await page.evaluate(async ([u, W, H, cap]) => {
    const im = new Image(); im.src = u as string; try { await im.decode(); } catch { return null; }
    const w = im.naturalWidth; const h = im.naturalHeight; const k = Math.max((W as number) / w, (H as number) / h); const sw = (W as number) / k; const sh = (H as number) / k;
    // 比例不符时：左右居中裁，上下保住头部（多裁下方）
    let c = document.createElement('canvas'); c.width = Math.round(sw); c.height = Math.round(sh); c.getContext('2d')!.drawImage(im, (w - sw) / 2, (h - sh) * 0.15, sw, sh, 0, 0, c.width, c.height);
    while (c.width > (W as number) * 2) { const d = document.createElement('canvas'); d.width = c.width / 2; d.height = c.height / 2; const g = d.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); c = d; }
    const o = document.createElement('canvas'); o.width = W as number; o.height = H as number; const g = o.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height);
    const enc = (q: number) => new Promise<Blob>((ok) => o.toBlob((b) => ok(b!), 'image/webp', q));
    let lo = 0.3; let hi = 0.9; let best = await enc(hi); let q = hi;
    if (best.size > (cap as number)) { for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; const b = await enc(m); if (b.size <= (cap as number)) { lo = m; best = b; q = m; } else hi = m; } if (best.size > (cap as number)) { best = await enc(0.3); q = 0.3; } }
    const buf = new Uint8Array(await best.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
    return { b64: btoa(s), q, w, h };
  }, [url, IMG_W, IMG_H, MAX_ONE] as const);
  const g = GENERALS[id]!;
  if (!r) { warn.push(`${id} ${g.name}：无法解码，已跳过`); continue; }
  const buf = Buffer.from(r.b64, 'base64'); const ratio = r.w / r.h;
  if (r.w < IMG_W) warn.push(`${id} ${g.name}：原图仅 ${r.w}×${r.h}，放大后会发虚`); if (Math.abs(ratio - 0.75) > 0.04) warn.push(`${id} ${g.name}：比例 ${r.w}×${r.h} 不是 3:4，已裁边`); if (r.q < 0.55) warn.push(`${id} ${g.name}：细节过多，画质压到 ${r.q.toFixed(2)}`); if (buf.length > MAX_ONE) warn.push(`${id} ${g.name}：${(buf.length / 1024).toFixed(1)} KB 超出单张预算`);
  if (!dry) { fs.writeFileSync(path.join(out, `${id}.webp`), buf); marks[id] = sum(file); }
} };
const n = todo.length; await Promise.all([work(page), work(await open())]);
if (!dry && n) fs.writeFileSync(markFile, '{\n' + Object.keys(marks).map(Number).sort((a, b) => a - b).map((k) => `  "${k}": "${marks[k]}"`).join(',\n') + '\n}\n');
// 合集图：每页 40 人，上为全幅，左下角叠头像裁切效果
const have = GENERALS.filter((g) => fs.existsSync(path.join(out, `${g.id}.webp`))); const PAGE = 40; const COLS = 8;
for (let p = 0; p * PAGE < have.length; p++) {
  const items = have.slice(p * PAGE, (p + 1) * PAGE).map((g) => { const r = avatarRect(IMG_W, IMG_H, crops[g.id] ?? DEFAULT_CROP); return { id: g.id, name: g.name, r, u: `data:image/webp;base64,${fs.readFileSync(path.join(out, `${g.id}.webp`)).toString('base64')}` }; });
  const b64: string = await page.evaluate(async ([list, cols, W, H]) => {
    const cw = 180; const ch = 278; const c = document.createElement('canvas'); c.width = cols * cw; c.height = Math.ceil(list.length / cols) * ch; const g = c.getContext('2d')!; g.fillStyle = '#17181d'; g.fillRect(0, 0, c.width, c.height);
    for (const [i, it] of list.entries()) { const im = new Image(); im.src = it.u; await im.decode(); const x = (i % cols) * cw + 4; const y = Math.floor(i / cols) * ch + 4; g.drawImage(im, x, y, 172, 229); g.strokeStyle = 'rgba(255,226,138,.85)'; g.lineWidth = 1; const k = 172 / W; g.strokeRect(x + it.r.x * k, y + it.r.y * (229 / H), it.r.s * k, it.r.s * (229 / H)); g.drawImage(im, it.r.x, it.r.y, it.r.s, it.r.s, x + 118, y + 175, 54, 54); g.strokeStyle = '#fff'; g.strokeRect(x + 118, y + 175, 54, 54); g.fillStyle = '#eee'; g.font = '15px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.fillText(`${it.id} ${it.name}`, x + 2, y + 250); }
    return c.toDataURL('image/jpeg', 0.85).split(',')[1]!;
  }, [items, COLS, IMG_W, IMG_H] as const);
  fs.writeFileSync(path.join(sheetDir, `sheet-${p + 1}.jpg`), Buffer.from(b64, 'base64'));
}
await browser.close();
const total = have.reduce((a, g) => a + fs.statSync(path.join(out, `${g.id}.webp`)).size, 0); const miss = GENERALS.filter((g) => !have.includes(g));
console.log(`目录里 ${found.size} 张，其中新增或有变动 ${n} 张；库中共 ${have.length}/${GENERALS.length} 张，合计 ${(total / 1048576).toFixed(2)} MB（预算 ${MAX_ALL / 1048576} MB），内嵌进单文件约增加 ${((total * 4) / 3 / 1048576).toFixed(2)} MB`);
if (warn.length) console.log('提醒：\n  ' + warn.join('\n  '));
const uncut = have.filter((g) => !crops[g.id]);
if (uncut.length) console.log(`尚未单独定头像框（用默认框，请看合集图后在 crops.json 里调）：${uncut.map((g) => g.id + g.name).join(' ')}`);
if (miss.length) console.log(`尚缺 ${miss.length} 人（以代码画像顶上）：${miss.map((g) => g.id + g.name).join(' ')}`);
if (total > MAX_ALL) { console.error('总体积超出预算'); process.exit(1); }
