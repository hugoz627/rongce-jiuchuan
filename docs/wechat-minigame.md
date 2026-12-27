# 微信小游戏方案（《戎策九川》）

> 状态：方案 + 实现说明，随开发更新。结论先行，细节在后。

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
| 主包 | `game.js`（core + data + 小游戏界面 + 代码画像/精灵绘制，压缩后）、`game.json`、`project.config.json` | 约 1.5–2.5MB（构建后以实测为准，见 `docs/wechat-size.md`） |
| 分包 `portraits` | 173 张 WebP 立绘（约 7.4MB）、裁切数据 | 约 7.4MB，**首屏不加载**，进入游戏时 `wx.loadSubpackage` 异步加载，加载前/失败时用代码画像 |
| 音频 | 全部由 WebAudio 现场合成，没有音频文件 | 0 字节（因此“音频放分包”无需要） |

- 总包约 10MB，小于 20MB 的保守线。若实测主包逼近 4MB：先把 `data/story`、`data/people` 里仅在剧情/人物页用到的文字拆成按需加载的分包脚本（`require.async`），再考虑压缩；会告知代价。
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

- 战斗沿用网页版的三档（低/中/高）并增加“自动”：以真实帧间隔为准，持续掉帧就降像素倍率（已有逻辑），
  低档再关闭天气、火星、扬尘，并把特效上限压到 40。
- 同屏单位多（≥ 400）时，低档不绘制倒地尸体层、名牌气泡合并。
- 主 Canvas 像素倍率封顶：地图 2、战斗按档 1/1.5/2（`pixelRatio=3` 的手机不会白白画 9 倍像素）。
- **实测环境（会如实写在 `docs/wechat-perf.md`）**：只有桌面 Chromium（软件光栅）下的 844×390、DPR 3 模拟，无真机；
  真机帧率未测，会直接说“没测”。

## 8. 测试

- 原有 Vitest、Playwright 网页版测试照跑。
- 新增 `e2e-wechat/`：浏览器里装入 `wx` 模拟（Canvas、触摸事件、存储、音频桩、`getSystemInfoSync` 含刘海与胶囊），
  用 Playwright 的触摸接口（点按、拖动、双指缩放、长按）在 844×390、667×375、932×430 下走完：标题 → 选势力 → 大地图 → 战斗 → 内政 → 存读档。
- 单元测试：`ui` 的排版/命中/滚动、`input` 的手势识别、存档适配。
- CI：`build:wechat` + `check:wechat-size`，失败即红。
- 微信开发者工具：若 Mac（MC3）已装则用它导入 `dist-wechat/` 编译检查；没装不擅自安装。

## 9. 不能在这里验证的事（先说清楚）

1. 真机表现（触摸手感、帧率、发热、WebP 解码、`wx.shareFileMessage`/`chooseMessageFile` 是否可用）：**未测**。
2. 微信开发者工具里的编译/运行：取决于 MC3 是否已装；未装则只能给出构建目录。
3. 个人主体的实际包体上限与类目/软著要求：以后台为准。

## 10. 安全与隐私

- AppID：仓库里只有 `touristappid` 占位；真实值写在被忽略的 `wechat.local.json`（见 `wechat.local.example.json`），构建时读取并写入输出目录的 `project.config.json`，**输出目录不入库**。
- 不提交上传密钥、账号信息、本机路径。不上传后台、不提审、不发布。
