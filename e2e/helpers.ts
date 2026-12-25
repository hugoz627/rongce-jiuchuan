import { expect, Page } from '@playwright/test';

export function trackErrors(page: Page): string[] {
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  return errs;
}

export async function startGame(page: Page, faction = 1, scenario = 0, url = '/', seed = 7): Promise<void> {
  await page.addInitScript((sd) => { (window as any).__rongceSeed = sd; }, seed);
  await page.goto(url);
  await page.click('#btn-new');
  await page.click(`[data-scenario="${scenario}"]`);
  await page.click(`[data-faction="${faction}"]`);
  await page.click('#btn-start');
  await expect(page.locator('#coach')).toBeVisible();
  await page.click('#btn-tut-skip');
  if (faction === 2) await page.waitForSelector('#scene', { timeout: 10000 }); // 苍岚国：序章对话稍后出现
  await skipScenes(page);
  await expect(page.locator('#dateEl')).toContainText('星历');
}

/** 跳过剧情对话（遇到抉择时选第一项） */
export async function skipScenes(page: Page, choice?: string): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (!(await page.locator('#scene').count())) return;
    const ch = choice ? page.locator(`[data-choice="${choice}"]`) : page.locator('.scene-choice').first();
    if (await ch.count()) { await ch.click(); await page.waitForTimeout(80); continue; }
    await page.keyboard.press(' ');
    await page.waitForTimeout(60);
  }
}

/** 在地图上布置一场与相邻敌城的战斗（测试夹具：直接调整状态使部队立即抵达） */
export async function stageBattle(page: Page, kind: 'siege' | 'field' = 'siege', boost = true): Promise<void> {
  await page.evaluate(({ kind, boost }) => {
    const R = (window as any).__rongce;
    const s = R.app.state;
    const my = s.player;
    const gens = s.generals.filter((g: any) => g.status === 'active' && g.faction === my);
    if (boost) for (const g of gens) g.troops = Math.min(1800, 750 + g.lv * 100);
    let target = -1;
    let home = R.app.homeCity();
    const homes = [home, ...s.cities.filter((c: any) => c.owner === my && R.core.generalsInCity(s, c.id, my).length >= 2).map((c: any) => c.id)];
    for (const h0 of homes) {
      for (const c of s.cities) if (c.owner !== my) { const pa = R.campaign.planPath(s, my, h0, c.id); if (pa && pa.length === 2) { target = c.id; home = h0; break; } }
      if (target >= 0) break;
    }
    if (target < 0) throw new Error('no adjacent enemy');
    const eo = s.cities[target].owner;
    // 夹具：保证目标城有守将（必要时从该势力其它城调来）
    if (R.core.generalsInCity(s, target, eo).length < 2) {
      const pool = s.generals.filter((g: any) => g.status === 'active' && g.faction === eo && g.armyId < 0 && g.loc !== target).slice(0, 3);
      for (const g of pool) { g.loc = target; g.troops = Math.max(g.troops, 600); }
    }
    const egs = R.core.generalsInCity(s, target, eo);
    for (const g of egs) g.troops = boost ? Math.min(1800, 800 + g.lv * 90) : g.troops;
    s.cities[home].food = Math.max(s.cities[home].food, 20000);
    const mine = R.core.generalsInCity(s, home, my).slice(0, 5).map((g: any) => g.id);
    const r = R.campaign.dispatchArmy(s, home, mine, target);
    if (!r.ok) throw new Error(r.msg);
    if (kind === 'field') {
      s.cities[target].food = 30000;
      const er = R.campaign.dispatchArmy(s, target, egs.slice(0, 3).map((g: any) => g.id), home);
      if (!er.ok) throw new Error('enemy dispatch failed: ' + er.msg);
      r.army.seg = 0; r.army.t = 0.5; er.army.seg = 0; er.army.t = 0.5; r.army.noBattleUntil = 0; er.army.noBattleUntil = 0;
    } else {
      r.army.seg = r.army.path.length - 2; r.army.t = 0.98;
    }
    R.app.refresh();
  }, { kind, boost });
}
