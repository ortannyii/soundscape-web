# SoundScape A → D 交接说明

> 这是项目早期的交接记录。最终版已经接入实时画布、音频、作品和专注功能，演示和复验请以 [项目说明](../README.md) 为准。

> 本文记录 A 阶段交接时的接口。当前整合版请参考 [全流程联调](../README.md#全流程联调) 和 [工作台说明](studio-works.md)。

D 从 A 阶段验收通过的版本接手，完成工作台控制、Pinia 场景状态和作品存档。交接时在小组的合并记录中附上经验证的提交号，以及运行和验收结果。

## 接入位置

| 位置                       | 说明                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| `src/views/StudioView.vue` | 工作台入口。根据 `/studio/:id` 读取场景，D 在这里接入控件和保存入口。 |
| `src/data/scenes.ts`       | 场景预设、分类名称和 `getSceneById(id)`。未知 ID 返回 `undefined`。   |
| `src/types/scene.ts`       | `ScenePreset` 和 `SceneSettings` 的共享类型。                         |
| `/collection`              | D 接入作品列表和从作品重新打开工作台的入口。                          |

## 场景与参数约定

`sceneId` 使用场景预设的稳定 `id`。URL 中的 `:id`、作品存档和后续声画模块都使用同一个 ID。可变的当前设置从 `defaultSettings` 拷贝，避免多个作品共享同一预设对象。三个强度字段均为 `0–1` 之间的数字，保存前检查数值范围。

| 场景     | `sceneId`       | `rainIntensity` | `windIntensity` | `lightIntensity` |
| -------- | --------------- | --------------: | --------------: | ---------------: |
| 午夜都市 | `midnight-city` |            0.65 |            0.25 |             0.35 |
| 极地木屋 | `arctic-cabin`  |               0 |             0.4 |             0.65 |
| 静谧森林 | `quiet-forest`  |               0 |             0.2 |              0.6 |

`rainIntensity` 控制雨强，`windIntensity` 控制风强，`lightIntensity` 控制光强。D 更新场景状态，B 和 C 后续分别消费对应的值来驱动画面和声音。

选景页通过 `useSceneStore()` 提供 `currentSceneId`、`currentScene` 和 `currentTheme`。切换动画结束时写入当前场景，工作台直达链接也会同步这份状态。极地木屋的旧 ID `polar-cabin` 由 `normalizeSceneId()` 映射为 `arctic-cabin`，读取旧存档时可复用该函数。

预设收藏使用 `soundscape:favorites:v1`，数据为场景 ID 列表。D 的作品需要保存名称、场景 ID 和当时的参数快照，选用单独的存储键。

## 接手前复验

运行 `npm install`、`npm run dev`、`npm run lint` 和 `npm run build`。从首页进入探索，切换场景后通过「Enter this world」进入工作台。刷新工作台、尝试未知 ID、检查浏览器返回和手机端导航。收藏一个场景并刷新，确认收藏状态恢复。搜索和筛选位于顶部账户菜单的「场景列表」。

D 本阶段可用占位预览验收。从午夜都市调高雨量，命名并保存作品，刷新后通过作品列表重新打开，参数应恢复到保存时的数值。通过后将参数接口交给 B。
