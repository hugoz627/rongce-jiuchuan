# AGENTS.md — 《戎策九川》工程说明

## 项目概述
原创单机网页策略游戏：城池经营 + 武将养成 + 横向大军对冲战斗。TypeScript（strict）+ Vite + Canvas 2D，纯前端、无后端、无联网请求、无统计。

## 命令
| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器 |
| `npm run typecheck` | `tsc --noEmit`（strict） |
| `npm run lint` | ESLint（flat config） |
| `npm test` | Vitest：单测 + 无界面模拟 + 主线模拟（两核机器约 20 分钟；CI 用 `--shard=i/5` 分五片并行） |
| `npm run build` | 类型检查 + `dist/`（多文件，需 HTTP 服务）+ `dist-single/index.html`（单文件，可 file:// 直接打开） |
| `npm run preview` | 预览 `dist/`（端口 4173，e2e 使用） |
| `npm run e2e` | Playwright 端到端（需先 `npm run build`） |
| `npm run portraits:import -- <目录>` | 把一批 `general-<id>.jpg` 裁切压缩入库，并生成合集图 |
| `npm run portraits:prompts` | 由 `scripts/prompts/` 重新生成 `docs/portrait-prompts.json` |
| `npx tsx scripts/story-sim.ts` | 主线模拟：`SEEDS=1,2,3 F=0,3 SC=0,1 DIFF=easy` |
| `npx tsx scripts/battle-lab.ts <目录> [名单]` | 不进游戏直接拍战场图、测帧率（`FPS=1`） |
| `npm run sim` | 全 AI 模拟：`SEEDS=1,2,3 SC=0,1,2 YEARS=40 VERBOSE=1 npm run sim` |
| `KIND=casual\|delegate\|expert DIFF=normal SC=0,1 SEEDS=1,2,3 MONTHS=60 npx tsx scripts/econ-curve.ts out.json` | 经济对照：同一开局下，玩家（少量操作 / 全部委任 / 熟练操作）与各 AI 势力逐月的城池、兵力、城防、收入；`npx tsx scripts/econ-report.ts a.json b.json …` 汇总成对比表 |

Node 20.11 兼容：依赖已固定在 vite5 / vitest2 / playwright1.57 / eslint9，不要升级到要求 Node ≥20.19 的版本。

## 目录结构
```
src/core/   纯逻辑，禁止引用 DOM：rng, types, world, economy, treasury（国库与城破结算）, generals, politics, campaign（含运输队）, battle, battleAI, ai（含太守委任）, events, lore, quests, sandbox（体验模式）, direct（直接体验）, save, game
src/data/   内容数据：units, formations, skills, items, generals, map, factions, scenarios, events, lore（人物设定）, portraits（立绘设计）, quests（任务与剧情总表）；story/ 十势力主线，people/ 人物设定与关系网
src/ui/     DOM + Canvas：app, screens, panels, story（对话与任务界面）, mapview, terrain, battleview, battlebg（战场景致与城墙）, sprites, portrait, portrait-assets（图片立绘）, portrait-render（代码画像）, audio, help, settings, dom
tests/      Vitest（含 sim.test.ts 无界面模拟）
e2e/        Playwright 端到端（window.__rongce 是测试/夹具入口）
scripts/    sim.ts（全 AI 模拟）、story-sim.ts（主线模拟）、story.ts（任务线演示）、dump.ts（名册与城池表）、portraits.ts / sprites.ts（立绘与精灵实验室，输出合集图）、shots-*.ts（截图）、diag*.ts（平衡诊断）
docs/       design.md（设计文档）、art.md（美术规范）、report.md（验收报告）、shots/rework1（截图）
```

## 约定
- 所有随机必须走 `Rng`（`src/core/rng.ts`），状态保存在 `GameState.rngState`；core 内不得使用 `Math.random`/`Date.now`。
- 状态 `GameState` 必须是纯 JSON 数据；新增字段需考虑存档版本（`SAVE_VERSION`）与 `validateState`。
- 内容（武将、城池、技能、宝物、事件、兵种、阵形）只放在 `src/data`，逻辑放在 `src/core`。
- 金钱是全国通用的国库（`FactionState.treasury`），没有“城池金钱”；粮草与预备兵按城存放。花钱一律走 `economy.ts` 的命令（或 `sandbox.ts` 的 `hasRes/spendRes`），城破结算只走 `treasury.ts` 的 `settleCityLoss`，保证守恒。
- UI 只通过 `AppApi` 与 core 交互；战斗界面只读取 `Battle` 对象并下达指令。
- 修改战斗或 AI 数值后，请跑 `npm test` 与 `SEEDS=1,2,3 npm run sim` 对照统计。

## 铺开新内容的方法
- **新人物**：在 `data/generals.ts` 加名字与类型；`data/people/*.ts` 手写生平（60–120 字）、性格、志向、五类台词；`data/people/relations.ts` 至少加一条关系（每对只写一条，两边说法都写在同一行）；`scripts/prompts/` 加英文立绘提示词并运行 `npm run portraits:prompts`。名字不得用现实名人或三国人物。`tests/lore.test.ts`、`tests/prompts.test.ts` 会查重复句、单向关系、年龄辈分与性别。
- **新势力主线/个人任务**：在 `data/story/<势力>.ts` 写场景与任务（条件、时限、奖惩、分支、前提保护均为声明式），在 `data/quests.ts` 登记，`data/lore.ts` 的 `CAST` 指定班底。共用旧事以 `docs/story-bible.md` 为准，改一处须同步各线。写完跑 `tests/story.test.ts` 与 `scripts/story-sim.ts`。
- **立绘图片**：只经导入脚本入库；本仓库内不生成图、不调用外部生图服务。
- 任何 `GameState` 新字段：提高 `SAVE_VERSION`，在 `core/save.ts` 的 `migrate` 补默认值，并补旧档升级测试。

## 原创要求（硬性）
- 世界观为架空“九川大陆”。势力、武将、城池、兵种、武将技、宝物、事件全部自创；不得使用三国人物名或“换一个字”的影射。
- 不得查找、下载、临摹任何现有游戏（包括《三国群英传》系列）的素材、数值表、技能名、界面布局、地图或音乐。
- 美术全部用代码生成（Canvas/SVG）；音乐音效用 WebAudio 自行作曲合成。不得引入来源或授权不明的素材（图片、字体、音频文件均不进仓库）。

## 微信小游戏（第二构建目标）
同一份 `src/core`、`src/data` 编出两个产物：网页版（`src/ui`，DOM）与微信小游戏（`src/mini`，Canvas 自绘 + 触控）。方案、限制核实与未验证事项见 `docs/wechat-minigame.md`。

| 命令 | 作用 |
| --- | --- |
| `npm run build:wechat` | 类型检查 + 生成 `dist-wechat/`（`game.js`、`game.json`、`project.config.json`、`subpackages/portraits/`），可直接导入微信开发者工具 |
| `npm run build:wechat-web` | 同一份代码 + 浏览器里的 `wx` 模拟层，输出 `dist-wechat-web/`（测试与截图用；`?iife=1` 改跑真机用的 IIFE 包） |
| `npm run e2e:wechat` | 小游戏端到端（Playwright，触摸事件，844×390 / 667×375 / 932×430）；需先 build 两个目标 |
| `npm run check:wechat-size` | 包体检查（主包 ≤ 3MB、总包 ≤ 12MB、单脚本 ≤ 1.5MB），进 CI |
| `npm run shots:wechat` | 重拍 `docs/shots/wechat/`（先起 `npm run preview:wechat-web`） |

- 平台差异只经 `src/ui/platform.ts`（建画布）、`src/mini/env.ts`（wx 适配）、`src/mini/polyfill.ts`（缺失特性补丁）；共用绘制代码（地形、精灵、战场 `BattleStage`、`MapView`）里不得直接用 `document`、`ctx.filter`、`roundRect`、`getTransform`。
- 小游戏界面是即时模式：`src/mini/ui.ts` 的 `Ui`/`Flow`；按钮最小 44px（不小于 34px 的硬下限由 e2e 检查）；右上角胶囊按钮、刘海与 Home 条由 `Ui.safe` / `Ui.topRight` 避让；快捷键一律换成界面按钮。
- AppID 只用占位 `touristappid`；真实值放被忽略的 `wechat.local.json`（见 `wechat.local.example.json`），不得提交。
