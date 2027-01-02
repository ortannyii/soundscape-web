# SoundScape 声境 1.0.0

SoundScape 声境 | 沉浸式交互声景创作平台 | 2026 年秋 南开大学软件学院《前端开发实训》课程期末实践作业（Web 端）

在午夜都市、极地木屋和静谧森林之间选一处，切换晨曦、暮色或深夜，调节雨雪、风力与光照，听到对应的环境声。可以把参数保存为作品，或直接带着当前设置进入专注。计时结束后可查看统计、导出报告，或从历史记录重新打开当时的声境。

## 项目背景

SoundScape 是一个面向学习、工作和休息场景的沉浸式声景创作平台。它把环境声从一张固定歌单变成可以动手摆弄的声景：选一个场景，调雨、风和光，画面跟着变，声音也跟着变；调好的组合能存成「声境」，还能顺手开始一段专注计时。

这是南开大学软件学院 2026 年秋季学期《前端开发实训》的期末实践作业（Web 端），功能范围按小组的《SoundScape 项目初步策划书 V0.1》确定。开发按 A–E 五个模块推进，各自在功能分支上提交，再合入整合分支 `integration/soundscape-final`（仓库默认分支）；1.0.0 版本对应 `v1.0.0` 标签。原来承载 A 阶段内容的 `main` 已经废弃，保留为 `deprecated/old-main`。

整个站点是纯前端应用，没有后端和账号：三个场景的实时画面由 Canvas 2D 绘制，环境声由本地音轨按参数实时混合，作品、收藏和专注记录都存在浏览器本地。

## 目标用户

- 想在自习室、图书馆或工位上进入状态的学生和上班族：开一个倒计时或一组番茄钟，选好场景和雨雪风力，剩下的交给页面。
- 想在睡前或休息时听雨声、风声、壁炉声放松的人：三个场景都有调好的默认值，打开即用；喜欢的组合可以存成作品，下次直接打开。
- 喜欢摆弄场景氛围的声景爱好者：时段和三项强度都能实时调，可以存下多套「声境」，用场景列表和收藏留住常看的场景。

页面不用登录，也没有社交和联网内容，打开就能选场景、调参数、开计时。主要面向桌面浏览器，同时适配了手机竖屏和横屏（底部面板、横向滑动切换、触屏操作）；手机真机上的音频与全屏兼容性还在复验，见「已知问题」。

## 功能列表

### 首页与场景探索

- **品牌首页**：深色渐变上叠加 WebGL 发光花穗和前景花瓣，鼠标靠近会推开并提亮它们，悬停圆形入口时光点散开。点「探索场景」播放约 2.2 秒的转场：标题字形被采样成光点，和花穗一起汇入漩涡，入口盖住屏幕后进入午夜都市。
- **全屏选景**：午夜都市、极地木屋、静谧森林三个场景，支持左右按钮、方向键和横向滑动切换；切换用 GSAP 做约 1.3 秒的雾化溶解，场景标题由光按笔顺写出。午夜都市有穿过标题的流星，极地木屋的三层雪花会随指针和触摸偏移、点击空白处可激起雪花波纹，静谧森林有细雨、沿溪流移动的水雾和林间柔光。
- **场景列表与收藏**：`/explore?view=library` 可按名称和关键词搜索，按分类（城市 / 室内 / 自然）筛选，按推荐顺序或名称排序，可打开场景预览，也可收藏；「我的收藏」单独列出已收藏的场景，刷新后保留。

### 工作台与作品

- **实时工作台**（`/studio/:id`）：切换晨曦 / 暮色 / 深夜，调节降雨（极地木屋为降雪）、风力、光照三项 0–100% 的强度；右侧面板、玻璃珠数值、实时画面和混音读的是同一份参数。带「播放声音」开关和「恢复默认」。
- **作品**：把当前场景、时段和三项参数命名保存（名称 1–30 个字），在「我的声境」里重新打开、重命名、删除（有确认框），也能按名称搜索、按场景筛选、按最近更新 / 最近创建 / 名称排序。已保存的作品可「保存修改」或「另存为」新作品，有未保存的调整时面板底部会标出状态。
- **草稿与多标签页**：调参时按场景 / 作品把临时值写进当前标签页的 `sessionStorage`，刷新后可「恢复草稿」或丢弃。另一标签页改了同一件作品时，会提示「载入新版」或「另存为」。

### 专注

- **倒计时与番茄钟**：倒计时支持 1–180 分钟的整数；番茄钟每组 4 轮，每轮专注 25 分钟、轮间休息 5 分钟；开始前可填任务目标（最多 60 个字符）。
- **进行中**：暂停、继续、重置（需确认）；约 3 秒没有操作会自动隐藏面板，移动鼠标、触摸或按键恢复；月亮按钮进入极简模式，再隐藏数字；支持全屏的浏览器会显示全屏按钮。
- **跨页与记录**：计时期间，首页、场景探索和我的声境顶栏显示剩余时间，点一下回到专注；只有自然结束才写记录；「再来一次」恢复场景、目标和模式；标签页标题也显示剩余时间和暂停状态。
- **进入方式**：工作台、探索页菜单、作品卡片都能进入专注；进入时会带上当前（含未保存）的调整作为参数快照，不会改写原作品；已有计时时入口显示「返回专注」。

### 统计与报告

- **专注统计**（`/analytics`）：今日专注、累计时长、完成次数、连续专注天数；每日目标（默认 60 分钟，可改）；近 7 天 / 近 30 天的专注趋势和场景偏好；专注热力图（按宽度显示 13 / 26 / 52 周，可点选日期筛选当天记录）；全部记录可按目标、作品名、场景、日期和模式筛选。
- **专注报告**：「生成报告」可保存一张 1080 × 1350 的 PNG，含区间内的专注分钟、完成次数、专注天数、最长专注场景和每日柱状图，不显示任务文字。

### 声音与显示

- **Sound Preview 声音面板**：环境声播放、界面音效、减少动态效果三个开关，主音量滑块（0–100%）和静音；显示当前页面 / 场景的配乐名和声部强度。音量和开关偏好存在本地，静音只影响当次播放。
- **三场景混音**：午夜都市是配乐加雨声、风声；极地木屋是壁炉加风声（降雪不触发雨声）；静谧森林是溪流加雨声、风声。雨声和风声随对应滑块变化，参数 0.45 秒渐变，切换场景 1.8 秒交叉淡入淡出，音轨加载失败会提示并可重试。
- **减少动态效果**：可在声音面板切换，系统开启该偏好时跟随系统；开启后场景按需重绘、标题直接显示，仍能实时调参。
- **响应式适配**：窄屏（≤720px）和横屏手机（高度 ≤564px）下，工作台控制面板收为底部可展开面板，导航改为图标，作品卡片单列；探索页可用横向滑动切换场景。

## 功能展示

下面十张截图取自 1.0.0 版的实际运行界面（客户端区域 2854 × 1729），原图存放在仓库的 `screenshots/` 目录，按使用路径排序。

### 品牌首页

![品牌首页：深色背景上的 WebGL 发光花穗、标题「你的世界，由你创造。」与「探索场景」圆形入口](screenshots/01-home.png)

### 场景探索 · 午夜都市

![场景探索：全屏的午夜都市，标题「午夜都市 / Midnight City」，底部三枚场景缩略珠与「走进去」按钮](screenshots/02-explore-midnight-city.png)

### 场景列表

![场景列表：三张场景卡片，顶部有搜索框、分类筛选（全部 / 城市 / 室内 / 自然）和排序下拉框](screenshots/03-scene-library.png)

### 创作工作台

![创作工作台：午夜都市切到暮色时段，右侧「场景调节」面板显示降雨 92%、风力 60%、光照 76%，底部提示「参数已调整，尚未保存」](screenshots/04-studio-adjusted.png)

### 保存作品

![保存作品对话框：作品名称输入框（0/30），上方是「午夜都市 · 暮色 · 降雨 92% · 风力 60% · 光照 76%」的设置摘要](screenshots/05-save-work-dialog.png)

### 我的声境

![我的声境：已保存一个作品「雨夜霓虹」，卡片上写着午夜都市 · 暮色、降雨 92%、风力 60%、光照 76%，以及「打开工作台」「进入专注」按钮](screenshots/06-collection-my-works.png)

### 专注模式

![专注模式：1 分钟倒计时进行到 00:59，表盘显示 FOCUS 与「专注中」，下面是目标「完成 SoundScape 期末展示」和暂停按钮](screenshots/07-focus-countdown-running.png)

### 专注统计

![专注统计：今日专注 1 分钟、累计 1 分钟、完成 1 次、连续 1 天，近 7 天专注趋势折线图与场景偏好环形图](screenshots/08-analytics-overview.png)

### 专注报告

![专注报告：2026.12.27 — 2027.01.02 的报告卡片，含 1 专注分钟、完成次数 1、专注天数 1、最长专注场景午夜都市、每日专注柱状图与「保存图片」按钮](screenshots/09-analytics-report.png)

### Sound Preview 声音面板

![Sound Preview 声音面板：正在播放「Neon Dreams」，环境声播放与界面音效已开、减少动态效果关闭，主音量 30%，有静音按钮](screenshots/10-sound-panel.png)

## 页面结构

| 路由 | 页面（`src/views/`） | 内容 |
| --- | --- | --- |
| `/` | HomeView | 品牌首页与进入探索的转场入口 |
| `/explore` | ExploreView → SceneSlider | 午夜都市、极地木屋、静谧森林的全屏选景；`?view=library` 或 `?view=favorites` 时改由 SceneLibraryView 渲染 |
| `/explore?view=library` | SceneLibraryView | 场景列表：搜索、筛选、排序、预览、收藏 |
| `/explore?view=favorites` | SceneLibraryView | 我的收藏 |
| `/studio/:id` | StudioView | 工作台：时段、调参、草稿、保存、更新和另存为；`?work=<作品 ID>` 打开已保存作品 |
| `/collection` | CollectionView | 我的声境：管理作品、打开工作台、直接进入专注 |
| `/focus` | FocusView | 专注模式：倒计时、番茄钟、全屏与场景混音 |
| `/analytics` | AnalyticsView | 专注统计：趋势、偏好、热力图、历史和报告 |
| 其他 | StatusView | 未找到页面的提示 |

`:id` 对应 `src/data/scenes.ts` 里的 `midnight-city`、`arctic-cabin`、`quiet-forest`，旧链接 `/studio/polar-cabin` 会映射到 `arctic-cabin`。所有页面共用 `SiteHeader` 的导航（场景探索 / 我的声境 / 我的收藏 / Sound Preview），探索页另有 `SceneSelectorHeader` 等自己的组件。

全屏选景支持按钮、左右方向键和横向滑动；`SceneTransition.ts` 用 GSAP 实现约 1.3 秒的雾化溶解，场景加载时预先生成失焦缩略图，转场时叠加薄雾与失焦画面。工作台和专注页共用 `SceneCanvas`：工作台读 `sceneStore.settings` 的实时值，专注页读进入专注时的参数快照，所以在专注里换场景不会改写正在进行的计时，也不会改到原作品。

`src/` 的目录分工：

```text
src/
├─ views/        页面：Home、Explore、SceneLibrary、Studio、Collection、Focus、Analytics、Status
├─ components/   公共组件，以及 scene-selector（选景）、studio（画布/控件/玻璃珠）、focus（表盘/设置/图表/报告）子目录
├─ stores/       Pinia：scene、works、favorites、audio、focus
├─ effects/      视觉：studio 三个 Canvas 场景、title 光写标题、首页花穗/流星/花瓣等
├─ engines/      SceneTransition（选景雾化转场）、pageJourney（首页转场）
├─ audio/        AudioManager、audioConfig、UISounds
├─ focus/        计时、番茄钟、统计与报告的数据逻辑
├─ works/        作品校验、存储解析与草稿
├─ data/         scenes 场景预设、settings 时段、titleGlyphs 标题笔画
├─ composables/  motion、useFocusEntry、useLibrarySync、useNotice
├─ styles/       base.css、focus.css
├─ types/        Scene / Work 类型
└─ router/       路由表
```

## 技术栈

| 类别 | 选型与说明 |
| --- | --- |
| 语言与框架 | Vue 3.5（`<script setup>`）+ TypeScript 5.9；Vue Router 4（history 模式）；Pinia 3 管理 scene / works / favorites / audio / focus |
| 构建与检查 | Vite 8 + `@vitejs/plugin-vue`；`vue-tsc --noEmit` 类型检查；ESLint 10（`eslint-plugin-vue`、`typescript-eslint`）、Prettier |
| 画面与动效 | Canvas 2D 绘制三个场景的实时画面、玻璃珠和标题笔画；WebGL 绘制首页花穗；GSAP 3 负责转场、标题光效和玻璃珠弹簧 |
| 图表 | ECharts 6 按需引入（折线图、饼图，SVG 渲染器），用于专注趋势与场景偏好；热力图是自绘的 |
| 音频 | HTML `<audio>` 播放本地音轨，Web Audio 做增益、EQ 与压缩（`AudioManager`）；界面音效用 Web Audio 合成（`UISounds`） |
| 图标与字体 | `@lucide/vue` 图标；标题与界面衬线字体用 Noto Serif SC + Cormorant Garamond，正文与数字用 Inter，均为本地 woff2 子集 |
| 测试 | Node.js 内置 `node:test`（`npm test` 带 `--experimental-strip-types`），共 7 个测试文件 |
| 本地演示 | 只用 Node 原生 `node:http` 的 `tools/serve-local.mjs`：SPA 回退与音轨 Range 请求 |
| 辅助脚本 | `tools/build_title_type.py`：从原始字体生成标题笔画数据和字体子集 |

没有用现成的 UI 组件库，也没有后端；版面、组件和视觉都写在这个仓库里。

## 数据来源

站点没有外部接口，用到的数据都在仓库或浏览器本地：

- **场景预设**：`src/data/scenes.ts`，定义三个场景的标题、英文名、分类、描述、关键词、默认强度、主题色、封面路径和效果类型。默认的降雨 / 风力 / 光照强度是：午夜都市 0.65 / 0.25 / 0.35，极地木屋 0 / 0.4 / 0.65，静谧森林 0 / 0.2 / 0.6。时段 `period` 取值 `dawn` / `dusk` / `night`，省略时沿用原画对应的时段（静谧森林为晨曦，午夜都市与极地木屋为深夜）。
- **本地存储**：全部由浏览器保存，换浏览器、端口或设备互不相通。

| 键 | 位置 | 内容 |
| --- | --- | --- |
| `soundscape:works:v1` | localStorage | 作品：名称、场景 ID、参数与时段快照、创建 / 更新时间 |
| `soundscape:focus:v1` | localStorage | 专注：时长、当前计时、专注记录、每日目标 |
| `soundscape:favorites:v1` | localStorage | 收藏的场景 ID |
| `soundscape:audio:v1` | localStorage | 主音量、环境声与界面音效开关 |
| `soundscape:current-scene:v1` | localStorage | 上次查看的场景 |
| `soundscape:reduce-motion:v1` | localStorage | 减少动态效果偏好 |
| `soundscape:draft:v1:<场景>:<作品>` | sessionStorage | 当前标签页的工作台草稿 |

### 素材来源

- **封面**：`public/assets/midnight-city.webp`、`polar-cabin.webp`、`quiet-forest.webp` 由 OpenAI ImageGen 生成后转为 WebP，文件名、尺寸和生成提示词见 [封面素材记录](docs/scene-assets.md)。
- **图标与字体**：图标来自 Lucide；Noto Serif SC、Cormorant Garamond、Inter 采用 SIL OFL 1.1 许可。标题笔画与字体子集由 `tools/build_title_type.py` 从原始字体生成，原始字体不在仓库里。
- **音乐**：首页 `home.mp3` 与午夜都市 `midnight-city.mp3` 使用 Eugenio Mininni 的《Opalescent》《Red Lights Adhafera》，来自 [Mixkit 曲库](https://mixkit.co/free-stock-music/ambient/)，午夜都市从原曲第 27 秒淡入。
- **壁炉**：`gentle-fireplace.m4a` 来自 inchadney 的 [CC0 立体声壁炉实录](https://freesound.org/people/inchadney/sounds/132534/)，采用 [AmbientSounds](https://github.com/Muges/ambientsounds#sounds) 编辑的循环片段，转为本地 AAC。
- **溪流**：`forest-stream.mp3` 是 [bigsoundbank 的 mountain-stream-1-s2754](https://bigsoundbank.com/mountain-stream-1-s2754.html) 录音。
- **雨声**：`forest-rain.mp3` 沿用项目已有文件，上游来源未能确认（见「已知问题」）。
- **风声**：`wind.mp3` 来自 felix.blume 的 [Wind 原始录音](https://freesound.org/people/felix.blume/sounds/139337/)（CC0），采用 AmbientSounds 循环片段，转为 44.1 kHz 立体声 MP3（128 kbps），细节见 [音轨说明](docs/audio.md#音轨)。
- **界面音效**：水晶触碰、短共鸣和两种转场气流由 `src/audio/UISounds.ts` 用 Web Audio 合成。
- 产品范围与分工另依据《SoundScape 项目初步策划书 V0.1》。

## 运行步骤

环境要求：Node.js 24（`package.json` 的 engines 要求 `^20.19.0 || ^22.13.0 || >=24`，建议直接用 24）和 npm，不需要数据库或额外的环境变量。

**开发模式**

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

打开 http://127.0.0.1:5173/ ，端口被占用时以终端输出的 Local 地址为准。`npm run dev` 起的是 Vite 开发服务器，改源码会热更新，`/studio/midnight-city` 这类直达路由可以直接刷新。

### 本地演示

**从 GitHub 克隆或下载的源码**不含构建目录 `dist/`。第一次演示前，在包含 `package.json` 的目录运行：

```sh
npm ci
npm run build
npm run local
```

**已附 `dist/` 的本地演示包**可以离线运行：Windows 用户双击 `启动声境.cmd`，其他系统在项目根目录运行 `node tools/serve-local.mjs`，不需要安装项目依赖。

浏览器打开 http://127.0.0.1:4196/ 。保持启动窗口开启，演示结束按 Ctrl+C 停止服务；更新源码后要重新 `npm run build`。要改端口可以设置环境变量 `SOUNDSCAPE_PORT`。

- 只有同一浏览器配置和同一端口，才能继续看到此前保存的作品和专注记录。
- 页面没有预置个人记录。第一次可以从「我的声境」直接选择场景，也可以从首页走一遍完整选景流程。
- 声音要手动点「播放声音」或声音面板的「环境声播放」开启，刷新后需要再点一次（浏览器不会自动播放）。
- 右上角的 Sound Preview 面板可以切换「减少动态效果」；系统开了这个偏好时优先跟随系统。开启后场景按需重绘，仍可实时调参。
- 工作台按场景和作品保留当前标签页的临时草稿，刷新后点「恢复草稿」继续，点「另存为」可以保留原作品；关闭标签页前记得保存想长期保留的调整。

## 构建步骤

```sh
npm ci
npm test          # node:test 单元与集成测试（7 个测试文件）
npm run lint      # ESLint
npm run build     # 先 vue-tsc --noEmit 类型检查，再 vite build
```

`npm run build` 等于 `npm run check` 加 `vite build`，产物在 `dist/`；之后可以用 `npm run local` 在 4196 端口本地演示，或 `npm run preview` 起 Vite 预览。`npm run format` 用 Prettier 格式化代码。

如果改了页面文案里的汉字或新增了场景标题，构建前重新生成一遍标题数据与字体子集：

```sh
python tools/build_title_type.py NotoSerifSC-VF.ttf CormorantGaramond.ttf CormorantGaramond-Italic.ttf
```

它会更新 `src/data/titleGlyphs.ts` 和 `public/fonts/` 下的中文字体子集；三个原始字体不在仓库里，来源与 Python 依赖写在脚本开头。

## 测试与验收

`npm test` 跑 7 个测试文件：`audio`（三场景音轨与混音、异常恢复）、`focus`（计时、番茄钟、统计与报告）、`integration`（作品、草稿、多标签页同步、专注快照与混音）、`preview`（本地服务的页面刷新与音轨分段读取）、`scenes`（场景画面参数）、`titles`（标题笔画数据）、`works`（作品校验、存储、筛选排序）。

界面部分用无头 Edge 走查了桌面布局、窄屏布局、触屏模拟、全屏切换和跨标签页的 1 分钟计时，长历史列表与图表切换在隔离的浏览器数据下验证；应用本身不生成演示记录。分模块的复验清单见 [场景](docs/studio-scenes.md)、[作品](docs/studio-works.md)、[音频](docs/audio.md)、[专注](docs/focus.md) 各文档的「复验」一节，A 阶段的交接记录见 [docs/handoff-a-to-d.md](docs/handoff-a-to-d.md)。

### 全流程联调

1. 从首页进入探索，切换到静谧森林并点「走进去」。将雨量设为 40%、风力设为 70%，打开声音，保存作品。
2. 从「我的声境」重新打开，调高风力到 90%，直接进入专注。在声音面板确认雨声 40%、风声 90%。此时原作品中的风力仍为 70%。
3. 设置 1 分钟的倒计时。暂停并刷新，重新开启声音后继续。全屏时可直接调音量，静音不会暂停计时。
4. 自然结束后查看统计并生成报告。选择「再来一次」，返回工作台时应保留 90% 风力。只有手动保存才更新原作品。若原作品已删除，则恢复为可另存的新草稿。
5. 在手机竖屏和横屏复验展开面板、调参、保存、全屏和场景切换。模拟视口不能代替真机验证。

## 已知问题

- **没有后端，数据留在本机浏览器**：作品、专注记录、收藏、声音偏好都保存在当前浏览器的本地存储里，换浏览器、端口或设备看不到；隐私模式或存储写满时界面会提示「刷新后可能丢失」，当前页面仍可继续使用。
- **雨声音轨来源待核实**：`forest-rain.mp3` 没有上游作者信息，沿用的是仓库原有文件；正式公开分发前要补齐来源说明或换授权明确的音轨。其余音源、字体和封面的出处见「数据来源」。
- **音频要手动开启**：受浏览器自动播放策略限制，首次进入或刷新页面后需要再点一次「播放声音」/「环境声播放」；浏览器只记住音量和开关偏好，刷新不会自动解锁音频。
- **手机真机还没完整复验**：竖屏 / 横屏布局、触屏和全屏目前只在无头 Edge 的模拟视口下检查过，真机上的音频、触控和全屏兼容性还待确认。
- **极地木屋的「降雨强度」实际是降雪量**：画面与存档字段沿用 `rainIntensity`（为 0 时仍会下小雪），只影响雪景、不接入雨声，这样三个场景才能共用一份 `SceneSettings`。
- **标题字体是子集**：`noto-serif-sc-500.woff2` 里只有代码中出现过的字，其余常用字在 `noto-serif-sc-500-more.woff2`（页面用到时才会下载）；新增文案如果没重新运行 `tools/build_title_type.py`，新字会回退到系统字体。
- **`public/audio/backgrounds/arctic-fireplace.mp3` 未被使用**：早期遗留的音源，当前木屋用的是 `gentle-fireplace.m4a` 和 `wind.mp3`（见 `src/audio/audioConfig.ts`）。

## 小组分工

| 模块 | 工作 | 分支 | 主要提交者 |
| --- | --- | --- | --- |
| A | Vue 工程、公共布局、路由、首页、探索和工作台入口 | `main`（现 `deprecated/old-main`） | 谢昊辰（`cfdace4`、`a4eff14`） |
| B | 场景视觉、Canvas 粒子与光影、标题光效 | `feat/b-scenes` | shuiw9028-ui（`d9fbf24`、`d155be4` 等） |
| C | 音轨播放、混音与加载异常处理 | `feat/c-audio-mix` | wenyutong2007-lab（`c1b9093`） |
| D | 工作台控制、场景状态、作品表单和存档 | `feat/d-studio-works` | zenathy（`b55293f`、`557f0fa`、`f8096a5`） |
| E | 专注计时与记录、移动端验收和最终构建 | `feature/e-focus` | 3052480760-eng（`8230f93`、`8bd6e72`） |

B、C、D 的模块分支通过 Pull Request 合入（PR #1、#2、#3）；分支整合、全流程联调与收尾提交（`3dc0c27`、`dc32a23`、`2850870`、`705ad0a` 等）由 3052480760-eng 与 ortannyii 完成。

## 相关文档

- [A → D 交接说明](docs/handoff-a-to-d.md)
- [B 模块：场景画面](docs/studio-scenes.md)
- [C 模块：音频与混音](docs/audio.md)
- [D 模块：工作台与作品管理](docs/studio-works.md)
- [E 模块：专注测试与交接](docs/focus.md)
- [场景封面素材记录](docs/scene-assets.md)
