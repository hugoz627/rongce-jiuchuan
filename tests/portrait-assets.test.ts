import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { avatarRect, cropOf, DEFAULT_CROP, IMG_H, IMG_W, indexPortraits, portraitUrl } from '../src/ui/portrait-assets';
import { GENERALS } from '../src/data/generals';

const DIR = 'src/assets/portraits';
describe('图片立绘接口', () => {
  it('按 <id>.webp 登记，缺图返回 undefined（由代码画像顶上）', () => {
    const m = indexPortraits({ '../assets/portraits/12.webp': 'a', '../assets/portraits/105.webp': 'b', '../assets/portraits/readme.webp': 'c' });
    expect([...m]).toEqual([[12, 'a'], [105, 'b']]);
    for (const g of GENERALS) expect(!!portraitUrl(g.id), g.name).toBe(fs.existsSync(`${DIR}/${g.id}.webp`));
  });
  it('头像取景框为正方形、在图内、位于上部，可按人微调，越界时贴边', () => {
    const d = avatarRect(IMG_W, IMG_H); expect(d.x + d.s / 2).toBeCloseTo(IMG_W / 2); expect(d.y + d.s / 2).toBeLessThan(IMG_H / 2);
    for (const c of [DEFAULT_CROP, [0, 0, 0.6], [1, 1, 1], [0.4, 0.2, 2], [0.5, 0.3, 0.01]] as Array<[number, number, number]>) { const r = avatarRect(IMG_W, IMG_H, c); expect(r.s).toBeGreaterThan(0); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0); expect(r.x + r.s).toBeLessThanOrEqual(IMG_W + 1e-6); expect(r.y + r.s).toBeLessThanOrEqual(IMG_H + 1e-6); }
    expect(cropOf(99999)).toEqual(DEFAULT_CROP);
  });
  it('170 人立绘齐全，人人单独定过头像框，框内不越界、不过大', () => {
    const crops = JSON.parse(fs.readFileSync(`${DIR}/crops.json`, 'utf8')) as Record<string, number[]>;
    for (const g of GENERALS) { expect(fs.existsSync(`${DIR}/${g.id}.webp`), `缺图 ${g.id}${g.name}`).toBe(true); const c = crops[g.id]!; expect(c, `未定框 ${g.id}${g.name}`).toBeDefined(); expect(c[2], g.name).toBeGreaterThan(0.25); expect(c[2], g.name).toBeLessThan(0.7); }
  });
  it('入库的图与裁切表合规：编号存在、单张 ≤44 KB、合计 ≤7.5 MB', () => {
    let total = 0;
    for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.webp'))) { const id = Number(f.replace('.webp', '')); expect(GENERALS[id], f).toBeDefined(); const n = fs.statSync(`${DIR}/${f}`).size; expect(n, f).toBeLessThanOrEqual(44 * 1024); total += n; }
    expect(total).toBeLessThanOrEqual(7.5 * 1024 * 1024);
    const crops = JSON.parse(fs.readFileSync(`${DIR}/crops.json`, 'utf8')) as Record<string, number[]>;
    for (const [id, c] of Object.entries(crops)) { expect(GENERALS[Number(id)], id).toBeDefined(); expect(c.length).toBe(3); }
  });
});
