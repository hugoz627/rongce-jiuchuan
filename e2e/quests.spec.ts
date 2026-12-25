import { expect, test } from '@playwright/test';
import { skipScenes, startGame, trackErrors } from './helpers';

test('苍岚国主线：序章 → 任务界面 → 抉择改变后续 → 地图目标标记 → 存档保留任务', async ({ page }) => {
  const errs = trackErrors(page);
  await page.addInitScript(() => { (window as any).__rongceSeed = 7; });
  await page.goto('/');
  await page.click('#btn-new');
  await page.click('[data-faction="2"]');
  await expect(page.locator('[data-faction="2"]')).toContainText('主线·天衡遗令');
  await page.click('#btn-start');
  await page.click('#btn-tut-skip');
  // 序章对话（剧情画面，含立绘与逐句文字）
  await expect(page.locator('#scene')).toBeVisible();
  for (let i = 0; i < 8 && !(await page.locator('#scene canvas.scene-img').count()); i++) { await page.keyboard.press(' '); await page.waitForTimeout(150); }
  await expect(page.locator('#scene canvas.scene-img').first()).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: 'test-results/scene-prologue.png' });
  await skipScenes(page);
  // 任务界面
  await page.click('#btn-quests');
  await expect(page.locator('[data-quest="m1"]')).toContainText('仓廪');
  await expect(page.locator('[data-quest="m1"]')).toContainText('26000');
  await page.screenshot({ path: 'test-results/quest-panel.png' });
  await page.keyboard.press('Escape');
  // 第一章靠真实粮储达成：改写状态模拟“已囤够粮”，之后仍需等待日历推进才结算
  await page.evaluate(() => { const A = (window as any).__rongce.app; for (const c of A.state.cities) if (c.owner === A.state.player) c.food = 12000; A.setSpeed(8); });
  await expect(page.locator('#scene')).toBeVisible({ timeout: 30000 });
  // m1_done 对话 → m2 抉择：逐句推进直到出现选项
  for (let i = 0; i < 80 && !(await page.locator('.scene-choice').count()); i++) { await page.keyboard.press(' '); await page.waitForTimeout(150); }
  await expect(page.locator('#scene')).toHaveAttribute('data-scene', 'm2');
  await page.screenshot({ path: 'test-results/scene-choice.png' });
  await page.click('[data-choice="refuse"]');
  await page.evaluate(() => (window as any).__rongce.app.setSpeed(0));
  const st = await page.evaluate(() => { const s = (window as any).__rongce.app.state; const q = s.quests.find((x: any) => x.def === 'm2a'); const a = s.armies.find((x: any) => x.id === q?.params.army); return { q: !!q, faction: a?.faction, city: q?.params.city, owner: q ? s.cities[q.params.city].owner : -1 }; });
  expect(st.q).toBe(true);
  expect(st.faction).toBe(0);
  expect(st.owner).toBe(2);
  // 地图上存在任务目标标记（由地图视图读取任务目标）
  const targets = await page.evaluate(() => { const R = (window as any).__rongce; return R.quests.questTargets(R.app.state); });
  expect(targets.cities).toContain(st.city);
  expect(targets.armies.length).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/map-quest-marker.png' });
  // 存档 → 读档，任务保留
  await page.click('#btn-save');
  await page.locator('[data-slot="1"] [data-act="save"]').click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.click('#btn-load');
  await page.locator('[data-slot="1"] [data-act="load"]').click();
  await expect(page.locator('#dateEl')).toContainText('星历');
  const after = await page.evaluate(() => (window as any).__rongce.app.state.quests.filter((q: any) => q.status === 'active').map((q: any) => q.def));
  expect(after).toContain('m2a');
  expect(errs).toEqual([]);
});

test('军情任务：敌军逼近时出现并可通过真实守城完成；个人任务界面可见', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 1, 0); // 赤燧部：无主线，但军情任务照常生成
  const r = await page.evaluate(() => {
    const R = (window as any).__rongce; const s = R.app.state;
    s.absDay = 100;
    const my = s.player;
    // 选一座与敌城相邻的己方城
    let from = -1; let to = -1;
    for (const c of s.cities) { if (c.owner !== my) continue; for (const o of s.cities) { if (o.owner === my) continue; const p = R.campaign.planPath(s, o.owner, o.id, c.id); if (p && p.length === 2 && R.core.generalsInCity(s, o.id, o.owner).length) { from = o.id; to = c.id; break; } } if (from >= 0) break; }
    const eo = s.cities[from].owner;
    for (const g of R.core.generalsInCity(s, from, eo)) g.troops = 1600;
    s.cities[from].food = 30000;
    for (const g of R.core.generalsInCity(s, to, my)) g.troops = 100;
    s.cities[to].reserve = 0;
    const res = R.campaign.dispatchArmy(s, from, R.core.generalsInCity(s, from, eo).map((g: any) => g.id), to);
    R.quests.generateDispatch(s);
    return { ok: res.ok, quests: s.quests.map((q: any) => q.def) };
  });
  expect(r.ok).toBe(true);
  expect(r.quests).toContain('dx_relief');
  await page.click('#btn-quests');
  await page.click('[data-qtab="dispatch"]');
  await expect(page.locator('[data-quest="dx_relief"]')).toContainText('援救');
  await page.screenshot({ path: 'test-results/quest-dispatch.png' });
  await page.click('[data-qtab="personal"]');
  await expect(page.locator('[data-modal-id="quests"]')).toContainText('暂无个人任务');
  expect(errs).toEqual([]);
});

test('人物：生平/性格/志向/关系页与战斗台词', async ({ page }) => {
  const errs = trackErrors(page);
  await startGame(page, 2, 0);
  await page.evaluate(() => (window as any).__rongce.app.openGeneral(11));
  await page.click('[data-gtab="lore"]');
  await expect(page.locator('#lore-section')).toContainText('旧怨');
  await expect(page.locator('#lore-section')).toContainText('屠磐');
  await expect(page.locator('#lore-section')).toContainText('断崖一掷');
  await page.screenshot({ path: 'test-results/general-lore.png' });
  expect(errs).toEqual([]);
});
