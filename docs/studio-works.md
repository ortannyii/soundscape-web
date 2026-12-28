# D 模块：工作台与作品管理

工作台 `/studio/:id` 提供时段选择、雨雪、风力、光照调节和实时预览，调好的参数可以命名保存。「我的声境」`/collection` 保存所有作品，支持重新打开、重命名、删除、搜索、筛选和排序。画面和声音读取同一份 `SceneSettings`。

## 参数与约定

`period` 为可选时段，取 `dawn`、`dusk` 或 `night`。静谧森林原画对应晨曦，午夜都市和极地木屋对应深夜。回到原画时省略字段，原有作品的显示效果保持一致。时段仅调整场景和卡片的光色。

| 字段             | 含义                         | 范围 | 默认值（午夜都市 / 极地木屋 / 静谧森林） |
| ---------------- | ---------------------------- | ---- | ---------------------------------------- |
| `rainIntensity`  | 降雨强度；极地木屋为降雪强度 | 0–1  | 0.65 / 0 / 0                             |
| `windIntensity`  | 风力强度                     | 0–1  | 0.25 / 0.4 / 0.2                         |
| `lightIntensity` | 光照强度                     | 0–1  | 0.35 / 0.65 / 0.6                        |

滑块显示 0–100% 的整数，换算到 0–1 后写入状态，步长 1%。极地木屋的滑块文案是「降雪强度」，存储字段仍然是 `rainIntensity`。三项数值在写入和读取时都限制在 0–1。恢复默认只重置当前参数，不影响已经保存的作品。

## 共享状态

当前场景的实时参数保存在 `useSceneStore()`：

```ts
const sceneStore = useSceneStore()

sceneStore.settings // 三个强度字段及可选 period
sceneStore.activeWorkId // 当前编辑的作品 ID，没有打开作品时为 null
```

- `setSetting(key, value)` 接收滑块输入，数值限制在 0–1。
- `setPeriod(period)` 切换画面时段。
- `applySettings(settings)`：整体替换参数并拷贝，不保留外部对象引用。
- `resetSettings()`：回到当前场景的默认值。
- `loadWork(workId, settings)` / `clearWork()`：工作台载入作品或解除作品关联。
- 切换场景（`selectScene` 或探索页转场结束）会把 `settings` 重置为新场景默认值，并清空 `activeWorkId`，不会把别的场景参数带过去。

工作台的 `SceneCanvas`、`SettingPearls` 和 `StudioControls` 共享实时参数。画布接入方式如下。

```vue
<SceneCanvas
  class="studio-page__image"
  :scene-id="scene.id"
  :cover="scene.cover"
  :settings="sceneStore.settings"
/>
```

音频侧同样按 `sceneStore.settings` 调整雨声、风声等混音，参数变化后在 0.45 秒内平滑调整。极地木屋的 `rainIntensity` 是降雪量，只改变雪景。

## 作品存储

作品列表由 `useWorksStore()` 管理，存储键为 `soundscape:works:v1`，与当前场景、收藏、音频设置分开。

| 字段                      | 说明                                                                 |
| ------------------------- | -------------------------------------------------------------------- |
| `id`                      | 创建时生成的 UUID；作品链接为 `/studio/:sceneId?work=<id>`           |
| `name`                    | 去除首尾空白并合并连续空格，1–30 个字                                |
| `sceneId`                 | 场景预设的稳定 ID（`midnight-city`、`arctic-cabin`、`quiet-forest`） |
| `settings`                | 保存时的 `SceneSettings` 快照，拷贝保存，不引用场景预设              |
| `createdAt` / `updatedAt` | 创建与最后修改时间（毫秒时间戳）                                     |

- 读取时校验字段：无法解析的 JSON、非数组、缺字段、非有限数值、未知场景或空名称的条目会被忽略；超出 0–1 的数值收拢到边界，重复 ID 只保留第一条，旧 ID `polar-cabin` 归一到 `arctic-cabin`。
- `createWork` / `updateWork` / `removeWork` 保存前再次检查名称和数值范围。写入失败（例如隐私模式禁用存储）时仍保留当前页面内的数据，并把 `storageFailed` 置为 `true`，界面提示刷新后可能丢失。
- 重命名只更新 `name` 与 `updatedAt`，不改变场景和参数；从工作台「保存修改」会同时更新名称与参数快照。

## 路由与打开作品

- `/studio/:id`：场景默认工作台，参数从当前场景默认值开始。
- `/studio/:id?work=<作品ID>`：从「我的声境」打开时，始终载入保存值，即使上次编辑同一作品时还留有草稿。刷新也会恢复保存值。「保存修改」更新原作品，「另存为」创建独立副本。
- `?work=` 对应的作品属于另一个场景时，跳到该作品自己的场景路径。
- `?work=` 不存在或已被删除时，提示后去掉 `work` 参数，回到该场景的默认状态。
- 手动调参后，`src/works/drafts.ts` 按场景和作品 ID 写入当前标签页的 `sessionStorage`。刷新后可选择「恢复草稿」或放弃。保存成功会清除相应草稿。进入专注时另存参数快照，原作品需要手动更新。
- 同一浏览器的其他标签页修改作品后，未改动的工作台自动同步。有本地调整时，可选择「载入新版」或「另存为」。原作品在另一页删除后，当前编辑会脱离原作品，仍能另存。存储被禁用时应根据页面提示及时处理，刷新可能丢失更改。

## 交互与校验

- 保存对话框：作品名称必填，去除首尾空白后最多 30 个字；空值、纯空白或超长时在输入框下方显示错误，不关闭对话框。
- 「恢复默认」在参数已等于场景默认值时禁用。面板底部用圆点和文字显示当前状态：「参数已调整，尚未保存」「正在编辑《…》」「《…》有未保存的更改」或「保存后可在「我的声境」中重新打开」。
- 保存、更新、重命名、删除成功后显示提示条。删除前出现确认框，Esc、点击背景或取消都可以关闭。
- 「我的声境」列表支持按名称搜索、按场景筛选、按最近更新/最近创建/按名称排序；筛选无结果时提供「清除筛选」，没有任何作品时提供三个场景的工作台入口。作品卡片显示时段和三个强度值，可直接带着保存值进入专注。
- 窄屏（宽度不超过 720px）和横屏手机（高度不超过 564px）工作台的控制面板收为底部可展开面板，展开后可以拖动滑块、恢复默认和保存；作品卡片单列显示。顶部导航在窄屏下改为图标入口，仍保留「我的声境」入口。

## 与专注联动

工作台和探索页调用 `useFocusEntry().enterFromScene`，作品卡片调用 `enterFromWork`。当没有进行中的计时时，公共入口从当前作品读取名称与 ID，连同参数交给 `focus.prepare`。已有计时时按钮显示「返回专注」，不替换计时场景。专注页返回工作台时会恢复草稿，若原作品已经删除，则只保留参数，避免意外重建或改写作品。

```ts
const sceneStore = useSceneStore()
const works = useWorksStore()
const work = sceneStore.activeWorkId ? works.getWork(sceneStore.activeWorkId) : undefined

focus.prepare({
  sceneId: sceneStore.currentSceneId,
  minutes: focus.minutes,
  workId: work?.id,
  workName: work?.name,
  settings: sceneStore.settings,
  goal: focus.goal,
  pomodoro: focus.cycle,
})
```

## 代码位置

| 文件                                                                          | 内容                                                 |
| ----------------------------------------------------------------------------- | ---------------------------------------------------- |
| `src/types/work.ts`                                                           | `Work` 类型                                          |
| `src/works/works.ts`                                                          | 名称与设置校验、拷贝、存储解析、筛选排序、时间格式化 |
| `src/stores/works.ts`                                                         | 作品列表与 localStorage 读写                         |
| `src/stores/scene.ts`                                                         | 在 A 的场景状态上增加 `settings` 与 `activeWorkId`   |
| `src/views/StudioView.vue`                                                    | 工作台：同步路由参数、载入与保存作品                 |
| `src/views/CollectionView.vue`                                                | 我的声境：搜索、筛选、排序、重命名、删除             |
| `src/components/studio/StudioControls.vue`                                    | 参数面板、滑块、恢复默认、保存入口、手机底部面板     |
| `src/components/studio/SceneCanvas.vue`                                       | 实时场景画布                                         |
| `src/components/WorkCard.vue`                                                 | 作品卡片                                             |
| `src/components/WorkNameDialog.vue`、`ConfirmDialog.vue`、`ToastNotice.vue`   | 命名/重命名对话框、删除确认、提示条                  |
| `src/components/SiteHeader.vue`、`src/router/index.ts`、`src/styles/base.css` | 我的声境导航入口、路由、响应式样式                   |
| `tests/works.test.mjs`                                                        | 校验、存储解析、筛选排序的单元测试                   |

## 复验

测试直接读取 `src/works/works.ts`：Node.js 24 默认支持，Node 22 由 `npm test` 中的 `--experimental-strip-types` 开启。在仓库根目录运行：

```sh
npm ci
npm test
npm run lint
npm run build
npm run dev
```

| 操作                                         | 期望结果                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| 打开 `/studio/midnight-city`，拖动三个滑块   | 预览随降雨、风力和光照变化，数值与滑块同步，面板底部显示「参数已调整，尚未保存」 |
| 点「保存作品」后直接提交                     | 输入框下方显示「请填写作品名称」并保持焦点；输入超过 30 个字时提示长度限制       |
| 命名后保存                                   | 提示保存成功，地址栏出现 `?work=`，按钮变为「保存修改」                          |
| 刷新页面，或从「我的声境」重新打开作品       | 三个滑块恢复为保存时的数值，面板显示正在编辑的作品名                             |
| 调整参数后「保存修改」                       | 提示「作品已更新」，原作品时间更新且不会新增一条                                 |
| 在「我的声境」搜索、筛选、排序、重命名、删除 | 结果即时更新；无结果可清除筛选；删除前有确认框，确认后提示并移除                 |
| 打开 `/studio/midnight-city?work=不存在的ID` | 提示作品不存在，地址栏去掉 `work` 参数，参数回到场景默认值                       |
| 打开 `/studio/arctic-cabin`                  | 滑块文案为「降雪强度」，默认 0% / 40% / 65%                                      |
| 在 375px 宽度下打开工作台                    | 底部面板默认收起，展开后滑块和按钮可操作，页面无横向滚动                         |
| 开启系统减少动态效果后打开工作台             | 实时画布中的雨雪与光晕保持静止                                                   |
