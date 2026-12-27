import { expect, Page } from '@playwright/test';
export { stageBattle } from '../e2e/helpers';

export const DEVICES = {
  iphone14: { viewport: { width: 844, height: 390 }, inset: '47,0,47,21', dpr: 3 },
  iphoneSE: { viewport: { width: 667, height: 375 }, inset: '0,0,0,0', dpr: 2 },
  android: { viewport: { width: 932, height: 430 }, inset: '0,24,0,0', dpr: 2.625 },
} as const;
export type DeviceName = keyof typeof DEVICES;

export function trackErrors(page: Page): string[] {
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  return errs;
}

export function miniUrl(dev: DeviceName, extra = ''): string {
  const d = DEVICES[dev];
  return `/mini.html?inset=${d.inset}&dpr=${Math.min(d.dpr, 2)}${extra}`;
}

type Pt = { x: number; y: number };
/** 当前帧里按钮标签对应的命中区中心（逻辑像素）。找不到返回 null */
export function findLabel(page: Page, label: string, nth = 0): Promise<Pt | null> {
  return page.evaluate(({ label, nth }) => {
    const u = (window as any).__mini.ui;
    const hs = u.hits.filter((h: any) => (h.key as string).split('|').slice(4).join('|') === label);
    const h = hs[nth];
    if (!h) return null;
    const r = h.clip ?? h.r;
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }, { label, nth });
}
export function findMark(page: Page, name: string): Promise<Pt | null> {
  return page.evaluate((name) => { const r = (window as any).__mini.ui.marks.get(name); return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null; }, name);
}

export async function tapAt(page: Page, p: Pt): Promise<void> { await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(60); }
export async function tapLabel(page: Page, label: string, nth = 0): Promise<void> {
  await expect.poll(async () => !!(await findLabel(page, label, nth)), { message: `按钮「${label}」应出现`, timeout: 8000 }).toBe(true);
  await tapAt(page, (await findLabel(page, label, nth))!);
}
export async function tapMark(page: Page, name: string): Promise<void> {
  // 列表里没滚到的项：逐步向下滚动寻找（和手指上滑一样）
  const tappable = async () => { const p = await findMark(page, name); return !!p && (await page.evaluate((q) => { const h = (window as any).__mini.ui.probe(q.x, q.y); return !!(h && (h.tap || h.drag)); }, p)); };
  for (let i = 0; i < 14 && !(await tappable()); i++) {
    await page.evaluate(() => { for (const s of (window as any).__mini.ui.scrolls.values()) s.y += 70; (window as any).__mini.ui.invalidate(); });
    await page.waitForTimeout(150);
  }
  await expect.poll(async () => !!(await findMark(page, name)), { message: `区域「${name}」应出现`, timeout: 8000 }).toBe(true);
  await tapAt(page, (await findMark(page, name))!);
}
export const hasLabel = async (page: Page, label: string): Promise<boolean> => !!(await findLabel(page, label));
export const layerIds = (page: Page): Promise<string[]> => page.evaluate(() => (window as any).__mini.ui.layers.map((l: any) => l.id));
export const waitLayer = (page: Page, id: string, timeout = 15000) => page.waitForFunction((i) => (window as any).__mini?.ui?.has(i), id, { timeout });
export const waitNoLayer = (page: Page, id: string, timeout = 15000) => page.waitForFunction((i) => !!(window as any).__mini?.ui && !(window as any).__mini.ui.has(i), id, { timeout });
/** 等待至少渲染了一帧新画面 */
export const frame = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

export async function startMini(page: Page, dev: DeviceName = 'iphone14', opts: { faction?: number; scenario?: number; seed?: number; query?: string; tutorial?: boolean } = {}): Promise<void> {
  await page.addInitScript(({ sd, tut }) => { (window as any).__rongceSeed = sd; if (!tut) { const k = 'wx:rongce.settings'; const cur = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...cur, tutorialDone: true })); } }, { sd: opts.seed ?? 7, tut: !!opts.tutorial });
  await page.goto(miniUrl(dev, opts.query ?? ''));
  await waitLayer(page, 'title');
  await tapLabel(page, '新的征程');
  await waitLayer(page, 'newgame');
  await chooseAndStart(page, opts);
}

/** 在选势力页挑选剧本与势力并开始（用于已经打开选势力页的场景） */
export async function chooseAndStart(page: Page, opts: { faction?: number; scenario?: number } = {}): Promise<void> {
  await tapMark(page, `scenario-${opts.scenario ?? 0}`);
  await tapMark(page, `faction-${opts.faction ?? 1}`);
  await tapLabel(page, '踏上征程');
  await waitLayer(page, 'game');
  await skipScenes(page);
}

/** 跳过剧情对话（遇到抉择时选第一项） */
export async function skipScenes(page: Page): Promise<void> {
  for (let i = 0; i < 120; i++) {
    const ls = await layerIds(page);
    if (!ls.includes('scene')) {
      // 序章结束后可能紧跟新引导或抉择
      if (ls.includes('coach')) { await tapLabel(page, '跳过'); continue; }
      return;
    }
    const choice = await page.evaluate(() => { const m = (window as any).__mini.ui.marks; for (const [k, r] of m) if (k.startsWith('choice-')) return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; return null; });
    if (choice) { await tapAt(page, choice); await page.waitForTimeout(100); continue; }
    const skip = await findMark(page, 'scene-skip');
    if (skip) await tapAt(page, skip);
    await page.touchscreen.tap(420, 120);
    await page.waitForTimeout(60);
  }
  throw new Error('剧情未能跳过');
}
