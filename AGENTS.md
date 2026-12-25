# AGENTS.md — 《戎策九川》工程说明

## 项目概述
原创单机网页策略游戏：城池经营 + 武将养成 + 横向大军对冲战斗。TypeScript（strict）+ Vite + Canvas 2D，纯前端、无后端、无联网请求、无统计。

## 命令
| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器 |
| `npm run typecheck` | `tsc --noEmit`（strict） |
| `npm run lint` | ESLint（flat config） |
| `npm test` | Vitest：单测 + 无界面模拟（约 2 分钟） |
| `npm run build` | 类型检查 + `dist/`（多文件，需 HTTP 服务）+ `dist-single/index.html`（单文件，可 file:// 直接打开） |
| `npm run preview` | 预览 `dist/`（端口 4173，e2e 使用） |
| `npm run e2e` | Playwright 端到端（需先 `npm run build`） |
| `npm run sim` | 全 AI 模拟：`SEEDS=1,2,3 SC=0,1,2 YEARS=40 VERBOSE=1 npm run sim` |

Node 20.11 兼容：依赖已固定在 vite5 / vitest2 / playwright1.57 / eslint9，不要升级到要求 Node ≥20.19 的版本。

## 目录结构
```
src/core/   纯逻辑，禁止引用 DOM：rng, types, world, economy, generals, politics, campaign, battle, battleAI, ai, events, lore, quests, save, game
src/data/   内容数据：units, formations, skills, items, generals, map, factions, scenarios, events, lore（人物设定）, portraits（立绘设计）, quests（任务与剧情）
src/ui/     DOM + Canvas：app, screens, panels, story（对话与任务界面）, mapview, terrain, battleview, sprites, portrait, portrait-render, audio, help, settings, dom
tests/      Vitest（含 sim.test.ts 无界面模拟）
e2e/        Playwright 端到端（window.__rongce 是测试/夹具入口）
scripts/    sim.ts（全 AI 模拟）、story.ts（任务线托管演示）、portraits.ts / sprites.ts（立绘与精灵实验室，输出合集图）、shots-*.ts（截图）、diag*.ts（平衡诊断）
docs/       design.md（设计文档）、art.md（美术规范）、report.md（验收报告）、shots/rework1（截图）
```

## 约定
- 所有随机必须走 `Rng`（`src/core/rng.ts`），状态保存在 `GameState.rngState`；core 内不得使用 `Math.random`/`Date.now`。
- 状态 `GameState` 必须是纯 JSON 数据；新增字段需考虑存档版本（`SAVE_VERSION`）与 `validateState`。
- 内容（武将、城池、技能、宝物、事件、兵种、阵形）只放在 `src/data`，逻辑放在 `src/core`。
- UI 只通过 `AppApi` 与 core 交互；战斗界面只读取 `Battle` 对象并下达指令。
- 修改战斗或 AI 数值后，请跑 `npm test` 与 `SEEDS=1,2,3 npm run sim` 对照统计。

## 铺开新内容的方法
- **新人物**：在 `data/generals.ts` 加名字与类型；`data/lore.ts` 的 `LORE[id]` 手写生平/性格/志向/关系/台词（不写则自动生成）；`data/portraits.ts` 君主可写 `RULER_DESIGNS`，普通武将可只写 `GENERAL_HINTS`；用 `IDS=.. npx tsx scripts/portraits.ts` 看合集图。名字不得用现实名人或三国人物（`tests/lore.test.ts` 会拦）。
- **新势力主线/个人任务**：在 `data/quests.ts` 写 `SCENES` 与 `QUESTS`（条件、时限、奖惩、分支均为声明式），`data/lore.ts` 的 `CAST` 指定核心班底，`core/quests.ts` 的 `hasMainLine` 打开该势力。军情任务按局势自动生成，对所有势力有效。
- 任何 `GameState` 新字段：提高 `SAVE_VERSION`，在 `core/save.ts` 的 `migrate` 补默认值，并补旧档升级测试。

## 原创要求（硬性）
- 世界观为架空“九川大陆”。势力、武将、城池、兵种、武将技、宝物、事件全部自创；不得使用三国人物名或“换一个字”的影射。
- 不得查找、下载、临摹任何现有游戏（包括《三国群英传》系列）的素材、数值表、技能名、界面布局、地图或音乐。
- 美术全部用代码生成（Canvas/SVG）；音乐音效用 WebAudio 自行作曲合成。不得引入来源或授权不明的素材（图片、字体、音频文件均不进仓库）。
