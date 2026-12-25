import { expect, test } from '@playwright/test';
import { startGame, trackErrors } from './helpers';

// 说明：终局场景使用测试夹具构造（通过 window.__rongce 直接改写状态），
// 随后仍通过真实的行军、攻城、战斗与结算流程到达结局。

test('统一结局：夹具让玩家只差最后一座敌城，攻下后出现“天下一统”', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 3, 0);
  const info = await page.evaluate(() => {
    const R = (window as any).__rongce; const s = R.app.state; const my = s.player;
    let home = R.app.homeCity();
    // 找一座与己方城池相邻的敌城作为“最后一城”
    let last = -1;
    for (const h0 of [home, ...s.cities.filter((c: any) => c.owner === my).map((c: any) => c.id)]) {
      for (const c of s.cities) if (c.owner !== my) { const p = R.campaign.planPath(s, my, h0, c.id); if (p && p.length === 2) { last = c.id; home = h0; break; } }
      if (last >= 0) break;
    }
    const lastOwner = s.cities[last].owner;
    for (const c of s.cities) if (c.id !== last && c.owner !== my) {
      // 其余城池归玩家；原守将转入“最后一城”的势力之外的在野状态，避免干扰
      c.owner = my;
    }
    for (const g of s.generals) if (g.status === 'active' && g.faction !== my && g.loc !== last) { g.status = 'free'; g.faction = -1; }
    for (const f of s.factions) if (f.id !== my && f.id !== lastOwner) f.alive = false;
    if (R.core.generalsInCity(s, last, lastOwner).length < 1) {
      const g0 = s.generals.find((g: any) => g.id === s.factions[lastOwner].ruler);
      g0.status = 'active'; g0.faction = lastOwner; g0.loc = last; g0.armyId = -1;
    }
    const gs = R.core.generalsInCity(s, last, lastOwner);
    for (const g of gs) g.troops = 0;
    s.cities[last].reserve = 0; s.cities[last].wall = 20;
    for (const g of R.core.generalsInCity(s, home, my)) g.troops = 1800;
    s.cities[home].food = 30000;
    const mine = R.core.generalsInCity(s, home, my).slice(0, 4).map((g: any) => g.id);
    const r = R.campaign.dispatchArmy(s, home, mine, last);
    r.army.seg = r.army.path.length - 2; r.army.t = 0.98;
    return { last, lastOwner };
  });
  expect(info.last).toBeGreaterThanOrEqual(0);
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  await expect(page.locator('#btn-quickresolve')).toBeVisible({ timeout: 60000 });
  await page.click('#btn-quickresolve');
  await page.click('#btn-result-ok');
  const end = page.locator('#endscreen');
  await expect(end).toBeVisible({ timeout: 20000 });
  await expect(end).toHaveAttribute('data-ending', 'victory');
  await expect(end).toContainText('天下一统');
  await page.screenshot({ path: 'test-results/ending-victory.png' });
  expect(errs).toEqual([]);
});

test('失败结局：最后一座城池陷落，出现“败亡”', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 5, 0);
  await page.evaluate(() => {
    const R = (window as any).__rongce; const s = R.app.state; const my = s.player;
    const mine = s.cities.filter((c: any) => c.owner === my);
    const keep = mine[0].id;
    for (const c of mine) if (c.id !== keep) c.owner = (my + 1) % 10 === my ? 1 : (s.cities.find((x: any) => x.owner !== my)?.owner ?? 1);
    // 玩家仅剩一座空城；强敌兵临城下
    const enemy = s.cities.find((c: any) => c.owner !== my && R.campaign.planPath(s, c.owner, c.id, keep)?.length === 2) ?? s.cities.find((c: any) => c.owner !== my);
    for (const g of s.generals) if (g.status === 'active' && g.faction === my) { g.status = 'free'; g.faction = -1; }
    s.cities[keep].reserve = 0;
    const eo = enemy.owner;
    const egs = R.core.generalsInCity(s, enemy.id, eo).slice(0, 3).map((g: any) => g.id);
    s.cities[enemy.id].food = 30000;
    const r = R.campaign.dispatchArmy(s, enemy.id, egs, keep);
    if (!r.ok) throw new Error(r.msg);
    r.army.seg = r.army.path.length - 2; r.army.t = 0.98;
  });
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(8));
  const end = page.locator('#endscreen');
  await expect(end).toBeVisible({ timeout: 60000 });
  await expect(end).toHaveAttribute('data-ending', 'defeat');
  await expect(end).toContainText('败亡');
  await page.screenshot({ path: 'test-results/ending-defeat.png' });
  await page.click('#btn-end-title');
  await expect(page.locator('#title')).toBeVisible();
  expect(errs).toEqual([]);
});
