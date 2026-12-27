# 微信小游戏方案（《戎策九川》）

> 状态：第二段已交付（功能与网页版对齐，见 §11）。结论先行，细节在后。
> 构建：`npm run build:wechat` → `dist-wechat/`（导入微信开发者工具，项目类型“小游戏”）。

## 1. 路线核实（对照官方文档）

| 项 | 官方文档的说法 | 对设计的影响 |
| --- | --- | --- |
| 形态 | 小游戏没有 DOM、没有 `window`/`document`，只有 `wx` API 与一块主 Canvas（`wx.createCanvas()`）。 | 现有 DOM 界面不能直接跑，需要换成 Canvas 绘制的界面层；`src/core`、`src/data` 不含 DOM，可原样复用。 |
| 小程序 web-view | 个人主体的小程序不能使用 web-view；小游戏本身也没有 web-view 组件。 | “把网页嵌进去”走不通，维持做**小游戏**的判断。 |
| 代码包上限 | [代码包](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html)：**总包 ≤ 30MB，主包 ≤ 4MB，单个分包不限大小**。 | — |
| 旧的“20MB” | 微信社区旧公告：整包 20MB，**已开通虚拟支付的小游戏提升到 30MB**；许多旧教程仍写 20MB。个人主体不能开通虚拟支付（内购需个体户/企业认证），所以对个人主体**稳妥起见按 20MB 设计**。官方现行页面没有区分主体类型，这一点我无法从文档里证实上限到底是 20 还是 30，请主人在后台“代码包大小”处看实际数字。 | 本项目目标：总包 ≈ 10MB，主包 ≤ 3MB，远低于两者。 |
| 本地存储 | [`wx.setStorageSync`](https://developers.weixin.qq.com/minigame/dev/api/storage/wx.setStorageSync.html)：**单个 key ≤ 1MB，总量 ≤ 10MB**；启动时同步读写过多会拖慢启动。 | 一份存档约 74KB（开局）到几百 KB（长局）；11 个存档位 + 设置，合计远低于 10MB。启动时只读设置，存档位元数据在打开存档页时才读。 |
| 类目 | [类目设置](https://developers.weixin.qq.com/minigame/introduction/guide/type.html)：个人主体暂不能选“文化互动、角色类、牌类”。 | 提审类目要主人自己决定（本游戏偏策略/模拟经营，不在被禁的三类里）；第三方资料称游戏类需软著、备案，**未在官方页面核实**，由主人在后台确认。 |
| 远程资源 | 官方允许请求自有域名资源，但需配置合法域名。 | 按要求**不使用任何远程服务器**，所有资源都在包内。 |

**结论**：做微信小游戏；Canvas 自绘界面；`core`/`data` 复用；包体与存储都留足余量。

## 2. 一套代码，两个构建目标

```
src/core, src/data        纯逻辑与内容（原样复用，不改）
src/ui/                   网页版界面（DOM）；其中与平台无关的绘制代码被抽到共用模块
src/mini/                 小游戏界面（Canvas 自绘 + 触控）
```

| 命令 | 输出 | 用途 |
| --- | --- | --- |
| `npm run build` | `dist/`、`dist-single/` | **网页版，行为不变** |
| `npm run build:wechat` | `dist-wechat/` | 微信开发者工具导入目录（`game.js`、`game.json`、`subpackages/…`） |
| `npm run build:wechat-web` | `dist-wechat-web/` | 同一份小游戏代码 + 浏览器里的 `wx` 模拟层，供端到端测试与截图 |
| `npm run check:wechat-size` | — | 包体检查（主包 ≤ 3MB、总包 ≤ 12MB、单文件 ≤ 1MB），进 CI |

共用的绘制代码（`terrain.ts`、`sprites.ts`、`battlebg.ts`、`portrait-render.ts`、战斗场景绘制、地图绘制）只依赖
`src/ui/platform.ts` 提供的 `createCanvas(w,h)`；网页版默认走 `document.createElement('canvas')`，小游戏版在入口处换成
`wx.createCanvas()`。战斗绘制与 DOM 抽屉分离成 `BattleStage`（绘制/布局/特效）+ 各自的 HUD。

### 小游戏里没有或不可靠的东西，一律绕开
- `ctx.filter`（模糊）→ 领地边界改为多级放大平滑；`ctx.roundRect`、`ctx.getTransform` → 自备实现。
- `localStorage` → `wx.*StorageSync` 适配成同一个 `KV` 接口，`core/save.ts` 不改。
- `AudioContext` → `wx.createWebAudioContext()`，其余合成代码不变。
- `toLocaleString('zh-CN')` → 入口处探测，不可用则补丁为千分位。
- 文件选择/下载 → 见 §6。

## 3. 界面层怎么做（Canvas 即时模式 + 触控）

不把桌面界面缩小塞进手机，而是按**手机横屏**重新设计：

- **一个很薄的工具包**（`src/mini/ui.ts`）：即时模式绘制，每帧登记“可点击区域”；`Flow` 自上而下排版，
  可嵌套卡片/分栏；`scroll()` 提供惯性滚动与裁剪；按钮最小 44×44 逻辑像素（文字 ≥ 14px，次要说明 ≥ 12px）。
- **手势**（`src/mini/input.ts`）：`wx.onTouch*` 归一化为 点按、长按（看说明）、拖动（平移/滚动/滑块）、双指缩放；
  点击反馈用按下态。点按不要求精确：大地图城池命中半径随缩放放大到 ≥ 28px。
- **安全区**：`wx.getSystemInfoSync().safeArea` 去刘海/圆角/Home 条；`wx.getMenuButtonBoundingClientRect()` 得到胶囊按钮，
  右上角整块让出，顶栏右侧控件放在胶囊左边。
- **布局**：
  - 大地图：顶栏（日期、国库、粮、兵、闲将）；左下速度键；右侧一列“＋ － 全图 首府”；选中城池后底部左侧浮出信息卡与
    大按钮（进入内政 / 出征 / 攻打）；右上“菜单”收纳 武将/任务/势力/存档/读档/设置/帮助/标题。
  - 面板（内政、武将、出征…）：整屏页，**左侧竖排标签**，右侧内容区可滚动；返回键在左上角。
  - 战斗：战场占满，顶部窄条（时间、兵力条、速度），底部三张武将卡 + 所选部队的指令与技能键；全军指令/自动/撤退在右侧。
    原键盘快捷键全部换成界面按钮；长按技能键看说明。
  - 剧情对话：下半屏对话框，点按推进，长按/按钮“跳过”。
  - 数量输入：用 “− 数值 ＋ + ¼ ½ 全部 + 拖动条” 取代键盘输入；下拉框换成“选择列表”页。
- **逻辑复用**：所有指令照旧调用 `core/economy.ts`、`campaign.ts`、`quests.ts` 等；界面只负责取数与调用，不重写规则。

## 4. 分包与包体

| 包 | 内容 | 预估 |
| --- | --- | --- |
| 主包 | `game.js`（core + data + 小游戏界面 + 代码画像/精灵绘制，压缩后）、`game.json`、`project.config.json` | **实测 0.65MB** |
| 分包 `portraits` | 173 张 WebP 立绘（裁切数据 `crops.json` 打在 game.js 里） | **实测 7.16MB**；标题页显示后才在后台 `wx.loadSubpackage`（首屏不依赖），加载中画占位、失败/解码失败才回退代码画像，加载完成自动重绘 |
| 音频 | 全部由 WebAudio 现场合成，没有音频文件 | 0 字节（因此“音频放分包”无需要） |

- 总包实测 7.8MB，小于 20MB 的保守线；主包只用了 4MB 上限的 16%。若将来主包逼近上限：先把 `data/story`、`data/people` 里仅在剧情/人物页用到的文字拆成按需加载的分包脚本，再考虑压缩；会告知代价。包体由 `npm run check:wechat-size` 在 CI 里卡住（主包 ≤ 3MB、总包 ≤ 12MB、单脚本 ≤ 1.5MB）。
- 立绘 WebP 在部分旧 iOS 上可能无法解码 → 解码失败自动回退为代码画像，游戏不受影响（代价：画面不同、无真人式立绘）。
- 不用任何远程服务器：无 `wx.request`、无云开发、无统计。

## 5. 存档、设置、音频

- 存档位与网页版一致（1–5、自动 A/B、体验 x1–x3、体验自动）。键名 `rongce.save.<slot>` 不变，内容格式不变，所以
  **网页版导出的文件与小游戏存档互通**。
- 设置存 `rongce.settings`。
- 存档写入失败（超 1MB/总量不足）时给出提示，不崩溃；自动存档沿用“双槽轮换”。
- 音频：`wx.createWebAudioContext()`；首次触摸后创建；`wx.onHide` 暂停、`wx.onShow` 恢复。

## 6. 存档导入导出（手机上没有文件选择框）

- **导出**：生成存档 JSON → 优先 `wx.shareFileMessage`（写入 `wx.env.USER_DATA_PATH` 后转发给“文件传输助手”或好友，保存为 `.json`）；
  不可用时回退为“复制到剪贴板”（`wx.setClipboardData`）。
- **导入**：优先 `wx.chooseMessageFile`（从聊天记录选 `.json`）；回退为“从剪贴板粘贴”（`wx.getClipboardData`）。
  两种来源都先过 `core/save.ts` 的 `deserialize` 校验，坏档给出原因。
- 这两个 API 的实际可用性随基础库版本而异，**只能在真机/开发者工具上最终确认**（见 §9）。

## 7. 性能与画质档位

- 画质三档（设置里选）：低 = 像素倍率 1、特效上限 40、无天气/火星/扬尘；中 = 1.5、特效 120；高 = 2、特效 260。同一档位也控制大地图的像素倍率。
- 战斗中以真实帧间隔为准，持续掉帧会自动再降一级像素倍率（沿用网页版的自适应逻辑），降过一次后本次游玩的后续战斗直接沿用。
- 战斗画面画在离屏画布再贴到屏幕：战场背景、城墙、尸体层各一块位图，不逐帧重画；士兵精灵按“屏幕像素”预渲染并分摊预热，接敌时不卡顿。
- 近景（默认，士兵放大约 1.8 倍，镜头跟随交锋处，可拖动）/ 远景（整幅战场入屏）一键切换；同屏单位多时远景更省（精灵更小）。
- 战场脚下加敌我色环（蓝/红），在手机小屏上区分两军；这是 `BattleStage.sideRing`，网页版默认关闭。
- **实测环境与数据见 [`wechat-perf.md`](wechat-perf.md)**：只有桌面 Chromium（软件光栅）下的 844×390、DPR 3 模拟 + CPU 降速，无真机；真机帧率**没测**。

## 8. 测试

- 原有 Vitest、Playwright 网页版测试照跑（共用绘制代码改动后重跑过战斗/帧率/存档流程）。
- 新增 `e2e-wechat/`（`npm run e2e:wechat`）：浏览器里装入 `wx` 模拟（Canvas、触摸事件、存储 1MB/10MB 上限、音频、`getSystemInfoSync` 含刘海与胶囊、分包加载、剪贴板、文件选择与分享），并默认删掉 `roundRect/getTransform/Path2D/filter` 逼代码走兜底。用 CDP 触摸事件（点按、拖动、双指缩放、长按）在 844×390（带刘海）、667×375、932×430 下走完：标题 → 选势力 → 大地图 → 战斗 → 内政各标签 → 各面板 → 存读档/导入导出/存储超限 → 分包失败/WebP 解码失败回退 → 低画质 → 真机用的 IIFE 包。每个界面都做**版面不变量**检查：控件不越出安全区、不压到胶囊、触控目标不小于 34px。
- 单元测试 `tests/mini-ui.test.ts`：排版/命中/滚动/长按/双指/气泡、Path2D 垫片与画布补丁（含一次“半露的行被误判屏外”的回归）。
- CI：`wechat`（build:wechat + check:wechat-size + build:wechat-web）与 `e2e-wechat` 两个任务，失败即红。
- 微信开发者工具：若 Mac（MC3）已装则用它导入 `dist-wechat/` 编译检查；没装不擅自安装。

## 9. 不能在这里验证的事（先说清楚）

1. 真机表现（触摸手感、帧率、发热、WebP 解码、`wx.shareFileMessage`/`chooseMessageFile` 是否可用、画布 `getImageData` 等 API 在真机上的行为）：**未测**。
2. 微信开发者工具里的编译/运行：见文末“Mac 验证记录”。
3. 个人主体的实际包体上限与类目/软著要求：以后台为准。

## 10. 安全与隐私

- AppID：仓库里只有 `touristappid` 占位；真实值写在被忽略的 `wechat.local.json`（见 `wechat.local.example.json`），构建时读取并写入输出目录的 `project.config.json`，**输出目录不入库**。
- 不提交上传密钥、账号信息、本机路径。不上传后台、不提审、不发布。

---

## 11. 实现状态与功能对照（第二段交付）

| 网页版功能 | 小游戏版 | 说明 |
| --- | --- | --- |
| 标题、新的征程（剧本/势力/难度/体验模式开关） | ✅ `screens/title.ts`、`newgame.ts` | 更多选项里有难度详情与体验模式 8 个开关 |
| 大地图：平移、缩放、选择、双击进城、悬停提示 | ✅ `screens/game.ts` | 悬停提示 → 长按；选中后镜头自动把城移到信息卡上方 |
| 顶栏资源、闲将、月末提醒、速度 | ✅ | 速度改为“暂停/开始 + 速度循环键” |
| 内政 8 个标签：概览、内政、武将、运输、出征/调动、设施、人才与外交、委任 | ✅ `screens/city.ts` | 内政页横屏两栏：左选命令，右点“派遣” |
| 国库、委任（管理方式、批量、保底金额）、运输 | ✅ | 数量输入 = 拖动条 + 微调 + ¼ ½ 全部 |
| 武将详情（属性、编成、装备、武将技、生平关系）、武将总览 | ✅ `screens/general.ts` | 下拉框 = 选择列表页 |
| 势力一览、战报日志、敌方城池情报（含近月兵力趋势） | ✅ `screens/lists.ts` | |
| 任务（主线/个人/军情/已结束） | ✅ `screens/quests.ts` | |
| 剧情对话、抉择、事件抉择、结局 | ✅ `screens/story.ts`、`app.ts` | 点按推进，“跳过”快进到抉择 |
| 战斗：指令、武将指令、技能、自动、快速结算、撤退、攻城 | ✅ `battle.ts` | 近景/远景、拖动镜头、敌我色环；快捷键全部换成按钮 |
| 存档 11 个位、自动存档、导入导出 | ✅ `screens/saves.ts` | 与网页版存档同格式、互通 |
| 体验模式面板、直接体验（开战/进剧情） | ✅ `screens/sandbox.ts` | |
| 设置（音量、画质、速度、提醒、帧率显示） | ✅ `screens/settings.ts` | 另有设备信息行 |
| 帮助、新手引导 | ✅ `screens/help.ts` | 手势说明取代快捷键表 |
| 音乐音效 | ✅ | 同一套 WebAudio 合成，经 `wx.createWebAudioContext` |

未做、且有意不做的：键盘快捷键（手机没有键盘，全部换成按钮）；网页版的“下载文件”（换成分享文件/剪贴板）。

## 12. 实测数据

- 包体（`npm run check:wechat-size`）：主包 **0.65MB**（`game.js` 约 665KB）；立绘分包 7.16MB；总包 7.8MB。官方主包 4MB、总包 30MB（个人主体保守按 20MB），余量充足。
- 战斗性能见 [`wechat-perf.md`](wechat-perf.md)：只在桌面 Chromium 软件光栅里测过，**没有真机数据**。
- 存档大小：开局约 74KB，单份上限 1MB（`wx.setStorageSync` 单 key 限制），长局会增长；超限时界面提示“保存失败”，不会崩溃（有端到端测试）。

## 13. Mac 验证记录（微信开发者工具）
- Mac（MC3）上已安装微信开发者工具（`wechatwebdevtools.app`，带命令行 `cli`）。
- 用 `cli open --project <dist-wechat>` 打开本构建目录：IDE 服务正常启动，项目成功打开（输出 `✔ open`），没有出现登录/扫码提示；随后 `cli close` 正常关闭。IDE 日志里没有 error / fail / exception 行。
- **没有验证的**：模拟器里实际运行画面与操作、编译告警明细、真机预览（需要扫码登录，按要求停在这里，由主人决定）。
- AppID 仍是占位 `touristappid`；上传、提审、发布都没有做。
