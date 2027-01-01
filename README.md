# SoundScape 声境

:exclamation::exclamation::exclamation:**本旧main分支已废弃，最终成品在** **integration/soundscape-final**。本分支仅用于记录协作过程，含 A 阶段工作。

SoundScape 声境 | 沉浸式交互声景创作平台 | 2026年秋 南开大学软件学院 《前端开发实训》课程期末实践作业（Web端）

SoundScape 是一个面向学习、工作和休息场景的沉浸式声景创作项目。A 阶段交付响应式首页、三个全屏场景的选择体验和可按 ID 打开的工作台入口。场景列表仍提供搜索、筛选、排序、预览和收藏。

工作台可以调节降雨、风力与光照强度并实时预览，调好的参数可以命名保存到「我的声境」；已保存的作品支持重新打开、重命名、搜索、筛选、排序和删除。

首页采用深色渐变，叠加 WebGL 发光花穗和前景花瓣。鼠标靠近花穗时可推开并提亮它们，悬停圆形入口时光点会散开。点击「探索场景」会播放约 2.2 秒的页面转场。Canvas 采样标题字形，文字光点与首页花穗汇入漩涡，入口覆盖屏幕后进入午夜都市。系统减少动态效果模式使用短淡入淡出，直接访问 `/explore` 保持普通入口。

Explore 的午夜都市会出现穿过标题的流星，极地木屋的三层雪花会随指针和触摸偏移，静谧森林有细雨、沿溪流移动的水雾和林间柔光。极地木屋中点击画面空白处可激起短暂的雪花波纹。

## 本地运行

建议使用 Node.js 24 和 npm。在仓库根目录执行以下命令。

```sh
npm install
npm run dev
```

启动后打开 [http://127.0.0.1:5173/](http://127.0.0.1:5173/)。如果端口已被占用，以终端输出的 `Local` 地址为准。

提交前检查代码并构建生产版本。

```sh
npm run lint
npm run build
```

`npm run preview` 可在本地预览 `dist/` 中的构建产物。部署到静态服务时，需要将应用内的历史路由回退到 `index.html`，这样才能刷新 `/studio/midnight-city` 等直达链接。

## 页面与数据

| 路由                      | 用途                                                     |
| ------------------------- | -------------------------------------------------------- |
| `/`                       | 品牌首页与进入探索的入口                                 |
| `/explore`                | 午夜都市、极地木屋和静谧森林的全屏选景                   |
| `/explore?view=library`   | 搜索、筛选、排序、预览和收藏场景预设                     |
| `/explore?view=favorites` | 浏览已收藏的场景预设                                     |
| `/studio/:id`             | 按场景 ID 打开工作台：调节参数、实时预览、保存或更新作品 |
| `/collection`             | 我的声境：搜索、筛选、排序、重命名、删除与重新打开作品   |
| `/focus`                  | 专注模式的接入入口                                       |
| `/analytics`              | 专注统计的接入入口                                       |

`src/data/scenes.ts` 提供本地 Mock 场景，`src/types/scene.ts` 定义场景字段。探索页的收藏使用 Pinia 和浏览器 `localStorage`，以 `soundscape:favorites:v1` 保存场景 ID 列表。作品存档使用 Pinia 和浏览器 `localStorage`，以 `soundscape:works:v1` 保存名称、场景 ID、三个参数快照与时间；工作台可以用 `?work=<作品 ID>` 打开已保存的作品。

全屏选景支持按钮、左右方向键和横向滑动。`SceneTransition.ts` 用 GSAP 实现约 1.3 秒的雾化溶解。场景加载时预先生成失焦缩略图，转场时通过透明度和位移叠加薄雾与失焦画面。B 可在 `SceneVisual.vue` 的 `renderer` 插槽中接入正式渲染，读取场景、激活状态、减少动态效果和转场进度。

在顶部 Sound Preview 面板开启 Ambient Sound 后，首页和三个选景场景会播放各自的音轨。切换场景时播放器交叉淡入淡出。Interface Sounds 可独立关闭按钮音效，Ambient Sound 关闭时会一起静音。主音量和两个开关的设置会保存在浏览器中。系统减少动态效果设置同时适用于转场和环境层。

## A 阶段验收

1. 从首页进入探索，依次切换三个场景，检查双向雾化、标题和主题色。切换中重复点击只会完成当前切换。
2. 用键盘或触屏切换，然后进入当前场景工作台并刷新。极地木屋的路径是 `/studio/arctic-cabin`，旧链接 `/studio/polar-cabin` 仍可打开相同场景。
3. 从顶部账户菜单打开场景列表，体验搜索、筛选、排序、空结果和收藏，刷新后确认收藏保留。
4. 在手机上确认「走进去」和横向滑动可用。开启减少动态效果后复验选景，再运行构建检查。

## B 模块说明与验收

工作台 `/studio/:id` 的三个场景用 Canvas 2D 实时绘制，跟随 D 的降雨、风力和光照滑块变化。画布组件是 `src/components/studio/SceneCanvas.vue`，三个场景的绘制代码在 `src/effects/studio/`。参数对应的画面、接入方式和交接说明见 [B 模块：场景画面](docs/studio-scenes.md)。

探索页和工作台的场景标题由光按笔顺写出，切换场景时散成光尘，再写出下一个标题。代码在 `src/effects/title/`。

1. 依次打开 `/studio/midnight-city`、`/studio/arctic-cabin` 和 `/studio/quiet-forest`，确认雨、雪、落叶和光影在动。
2. 拖动三个滑块，确认画面和玻璃珠实时变化。在午夜都市调高降雨，雨丝和玻璃上的水珠随之变多。
3. 保存作品后刷新，或从「我的声境」重新打开，画面恢复为保存时的样子。
4. 缩放窗口、切到其他标签页再返回，画面保持完整并继续播放。系统开启减少动态效果后重新打开，画面静止，滑块仍能改变画面。
5. 在 `/explore` 切换三个场景，移动指针，确认标题写完后仍有一点光跟随。点击「走进去」，确认进入对应的工作台。
6. 运行 `npm test`。

## D 模块说明与验收

工作台 `/studio/:id` 可以调节降雨、风力与光照强度，画面由 B 模块绘制，随参数实时变化。「保存作品」会校验名称并保存当前场景与参数，从「我的声境」重新打开时恢复保存时的数值。作品可以重命名、删除，列表支持按名称搜索、按场景筛选和排序。参数接口、存储格式与交接说明见 [D 模块：工作台与作品管理](docs/studio-works.md)。

1. 打开 `/studio/midnight-city`，调高降雨、降低光照，点「保存作品」。不填名称或超过 30 个字时应提示；填写名称后保存。
2. 刷新页面，从「我的声境」打开该作品，确认三个滑块与保存时一致；调整参数后「保存修改」，确认同一作品被更新。
3. 在「我的声境」搜索、筛选、排序、重命名作品；删除时出现确认框，确认后作品移除并回到空状态。
4. 打开 `/studio/midnight-city?work=不存在的ID`，确认提示后恢复场景默认值。在 375px 宽度下展开底部面板，确认滑块与保存按钮可用。
5. 运行 `npm test`。

## D → B 交接

D 模块已合并到 `main`，合并提交为 `3b176af`（PR #1，包含 `b55293f` 数据层与测试、`557f0fa` 工作台调节与保存、`f8096a5` 我的声境、`661bee7` 文档）。

- 启动方式：拉取 `main` 后执行 `npm install`、`npm run dev`，打开 [http://127.0.0.1:5173/studio/midnight-city](http://127.0.0.1:5173/studio/midnight-city)。
- 参数接口：工作台的实时参数在 `useSceneStore().settings`（`rainIntensity`、`windIntensity`、`lightIntensity`，取值 0–1），滑块会实时写入；参数约定和存储格式见 [D 模块：工作台与作品管理](docs/studio-works.md)。
- 接入正式画面：把 `StudioView.vue` 中的 `<StudioPreview>` 换成 `SceneCanvas`，传入 `:scene-id="scene.id"`、`:cover="scene.cover"`、`:settings="sceneStore.settings"`；`SettingPearls` 同样读取 `sceneStore.settings`。`StudioControls` 和作品保存流程不需要改动。
- 本阶段验收：
  1. 在 `/studio/midnight-city` 拖动三个滑块，占位预览与数值同步变化；「恢复默认」可用，参数改动后底部有未保存提示。
  2. 保存作品时，空名称或超过 30 个字会出现提示；保存后地址栏带 `?work=`，刷新或从「我的声境」重新打开时，三个滑块恢复为保存值；「保存修改」更新原作品。
  3. 在「我的声境」搜索、按场景筛选、切换三种排序、重命名、删除确认，以及无结果时清除筛选都正常。
  4. `/studio/arctic-cabin` 的 `rainIntensity` 显示为「降雪强度」，默认 0% / 40% / 65%；`/studio/midnight-city?work=不存在` 会给出提示并恢复默认值。
  5. 375px 宽度下底部面板可展开并操作；`npm test`、`npm run lint`、`npm run build` 通过。
- 合并注意：B 分支合并到 `main` 时，`src/views/StudioView.vue` 会有内容冲突（`src/styles/base.css`、`src/components/SiteHeader.vue` 也可能冲突），按 `docs/studio-works.md` 的说明手工合并。

## B → C 交接

B 模块在分支 `feat/b-scenes`，已包含 D 合并后的 `main`。

- 启动方式：合并后拉取 `main`，执行 `npm install`、`npm run dev`，打开 [http://127.0.0.1:5173/studio/midnight-city](http://127.0.0.1:5173/studio/midnight-city)。
- 参数：声音和画面读取同一份 `useSceneStore().settings`。极地木屋的 `rainIntensity` 是降雪量，不要接雨声。画面跟上参数的速度见 [B 模块：场景画面](docs/studio-scenes.md)。
- 播放控件：放进 `StudioView.vue` 的 `studio-page__intro`，在标题下面，标题的光会自己跟上新位置。
- 本阶段验收：按上面「B 模块说明与验收」的步骤操作，`npm test`、`npm run lint`、`npm run build` 通过。
- 合并注意：
  - B 的 PR 请选「Create a merge commit」。E 的整合分支里已有 B 的提交 `06e93db`，改用 squash 或 rebase 后 Git 认不出来，后续冲突会从 5 个文件变成 17 个。
  - C 的 `feat/c-audio-mix` 会在 `SoundPanel.vue` 和 `StudioView.vue` 各有一处冲突。`SoundPanel.vue` 保留 C 的音轨列表。`StudioView.vue` 保留 B 的布局，把 `<ScenePlayback />` 放进 `studio-page__intro`。
  - E 的 `integration/soundscape-final` 会在五个文件冲突。`StudioControls.vue`、`base.css` 和 `StudioView.vue` 整个取 E 的版本。`README.md` 和 `docs/studio-scenes.md` 只在标出冲突的地方取 E 的内容，其余保留，其中有更新后的字体说明。B 在 `base.css` 里给「我的声境」补的两条样式不用保留，E 的页面自带样式。B 的其他修复不在这三个文件里，不会丢。

## 小组分工

| 顺序 | 工作                                             |
| ---- | ------------------------------------------------ |
| A    | Vue 工程、公共布局、路由、首页、探索和工作台入口 |
| D    | 工作台控制、场景状态、作品表单和存档             |
| B    | 场景视觉、Canvas 粒子和光影                      |
| C    | 音轨播放、混音与加载异常处理                     |
| E    | 专注计时与记录、移动端验收和最终构建             |

工作台的参数约定、作品存储与后续交接见 [D 模块：工作台与作品管理](docs/studio-works.md)。

## 素材来源

三张场景封面由 OpenAI ImageGen 生成，位于 `public/assets/`。[封面素材记录](docs/scene-assets.md)包含文件名和生成提示词。界面图标使用 Lucide。中文字体为 Noto Serif SC，英文字体为 Cormorant Garamond 和 Inter，均采用 SIL OFL 1.1 许可。产品范围和分工依据《SoundScape 项目初步策划书 V0.1》。

- 首页和午夜都市使用 Eugenio Mininni 的《Opalescent》和《Red Lights Adhafera》。午夜都市从原曲第 27 秒淡入。 [Mixkit 曲库](https://mixkit.co/free-stock-music/ambient/)
- 极地木屋使用 inchadney 的 CC0 立体声壁炉实录，采用 AmbientSounds 编辑的循环片段，转码为本地 AAC。 [原始录音](https://freesound.org/people/inchadney/sounds/132534/) · [循环片段及来源记录](https://github.com/Muges/ambientsounds#sounds)
- 静谧森林使用项目已有的 `forest-rain.mp3` 和溪流录音。雨声音轨的上游来源待核实。 [溪流录音](https://bigsoundbank.com/mountain-stream-1-s2754.html)
- 水晶触碰、短共鸣和两种转场气流由 `src/audio/UISounds.ts` 使用 Web Audio 合成。
