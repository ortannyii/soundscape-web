# B 模块：场景画面

工作台 `/studio/:id` 的背景是实时画面，三个场景都由 `SceneSettings` 的三个参数驱动。拖动 D 的滑块或恢复默认，画面都会平滑跟上。调节面板上方的玻璃珠用雨水、气流和火光显示同一组数值，极地木屋的第一颗珠子里是雪。

## 参数与画面

| 场景     | `rainIntensity`                            | `windIntensity`            | `lightIntensity`               |
| -------- | ------------------------------------------ | -------------------------- | ------------------------------ |
| 午夜都市 | 雨丝、玻璃上的水珠和水流                   | 雨的倾斜                   | 城市灯光和玻璃上的台灯倒影     |
| 极地木屋 | 加大降雪。默认值为 0，此时仍下小雪         | 风雪、地面雪雾、炊烟的倾斜 | 窗户、灯笼、雪地暖光和炊烟浓度 |
| 静谧森林 | 雨丝、水面涟漪和雾，云会遮住阳光，0 为无雨 | 落叶、雾的飘动和光束晃动   | 林间光束、浮尘和水面闪光       |

## 接入方式

```vue
<SceneCanvas :scene-id="scene.id" :cover="scene.cover" :settings="sceneStore.settings" />
<SettingPearls :settings="sceneStore.settings" :snow="scene.visualConfig.effect === 'snow'" />
```

`settings` 随时可以改，画面和玻璃珠会平滑跟上。打开已保存的作品时，画面直接从保存的参数开始。数值为 0 的参数不显示玻璃珠，整行的高度不变，页面不会跳动。

`src/views/StudioView.vue` 左侧是标题，右侧的 `studio-mixer` 里是玻璃珠和 D 的 `StudioControls`。页面移动或缩放标题时，标题的光会一起过去，在标题附近增减内容不用另外处理。D 阶段的占位预览 `StudioPreview.vue` 已不再使用。

其他页面需要显示同一个作品时，也可以使用 `SceneCanvas`，把作品保存的参数传给 `settings`。

要在画面上叠加天色，放在 `SceneCanvas` 的两层画布之间。远景和玻璃水珠画在下层，会一起变色，近处的雨雪在上层。

`SceneCanvas` 负责加载封面、适配尺寸、在页面隐藏和转场时暂停。封面加载完成前、场景 ID 未知或浏览器无法绘制时，显示静态封面。系统开启减少动态效果后画面静止，调节参数仍会更新画面。

## 场景标题

探索页和工作台的标题由光按笔顺一笔一画写出来。切换场景时，旧标题散成光尘，一部分光尘聚成写下一个标题的笔。写完后留下一点光，它会沿笔画游走，也会跟随指针。

- `SceneTitle.vue` 负责排版，中英文组成一个整体，字号由外层的 `font-size` 决定。它只是装饰，页面需要另外写标题标签。
- `titleStage.ts` 负责光和光尘，每个页面创建一个，用法见 `StudioView.vue`。没有它时，`SceneTitle` 显示为普通文字。
- 系统开启减少动态效果后，标题直接显示。

新增场景时，在 `tools/build_title_type.py` 的 `ORDER` 和 `WORDS` 中补上笔顺和英文，用到新字母时再补 `LETTERS`，然后运行脚本。标题的排版写在 `layouts.ts`，颜色写在 `palettes.ts`。缺少笔画数据的标题显示为普通文字，不影响使用。

## 字体

标题、导航、主要按钮和场景名使用 `base.css` 中的 `--font-display`，中文是 Noto Serif SC，英文是 Cormorant Garamond，字重 500，数字使用等高数字。「我的声境」的作品卡片和较长的说明文字沿用无衬线字体。

新页面可以直接写中文。`noto-serif-sc-500.woff2`（76 KB）包含代码中已有的汉字，以及 C、E 分支在 2026 年 12 月 28 日已用到的字。其他常用字在 `noto-serif-sc-500-more.woff2`（614 KB），页面用到时浏览器才会下载。最终构建前重新生成一次，新增的字会并入小文件：

```sh
python tools/build_title_type.py C:/Windows/Fonts/NotoSerifSC-VF.ttf
```

Windows 11 自带这个字体。增加场景时还需要两个 Cormorant Garamond 字体，来源和需要的 Python 包写在脚本开头。

## 交给 C

- 声音和画面读取同一份 `SceneSettings`，场景 ID 沿用 `src/data/scenes.ts`。
- 极地木屋的 `rainIntensity` 在画面里是降雪量，配音时不要接雨声。另外两个场景的 `rainIntensity` 是雨量，0 为无雨。
- 参数变化后，雨雪约 0.5 秒跟上，玻璃水痕、雾和炊烟约 3 到 4 秒。音量渐变接近这个速度时，声画会比较一致。
- 播放控件放在 `StudioView.vue` 的 `studio-page__intro` 里，标题下面。

## 代码位置

| 文件                                      | 内容                                                        |
| ----------------------------------------- | ----------------------------------------------------------- |
| `src/components/studio/SceneCanvas.vue`   | 画布组件，输入场景、封面和参数                              |
| `src/effects/studio/cityRain.ts`          | 午夜都市                                                    |
| `src/effects/studio/cabinSnow.ts`         | 极地木屋                                                    |
| `src/effects/studio/quietForest.ts`       | 静谧森林                                                    |
| `src/effects/studio/rainfall.ts`          | 都市和森林共用的雨丝                                        |
| `src/effects/studio/atmosphere.ts`        | 参数缓动、粒子位置和画布工具，三个场景共用                  |
| `src/components/studio/SettingPearls.vue` | 显示参数的玻璃珠，绘制代码在 `src/effects/studio/pearls.ts` |
| `src/components/SceneTitle.vue`           | 场景标题的排版                                              |
| `src/effects/title/`                      | 标题的笔画、光尘、排版和颜色                                |
| `src/data/titleGlyphs.ts`                 | 标题的笔画数据，由 `tools/build_title_type.py` 生成         |

粒子的位置由累计的移动距离得出，没有使用“速度 × 时间”。后者在拖动滑块时会用新速度重算整段过去，雨雪会整片跳位。

## 复验

```sh
npm test
npm run lint
npm run build
npm run dev
```

依次打开 `/studio/midnight-city`、`/studio/arctic-cabin` 和 `/studio/quiet-forest`，拖动三个滑块，确认画面和玻璃珠实时变化。把滑块都拉到 0 再拉回来，标题和面板的位置不变。保存作品后刷新，画面恢复为保存时的样子。再打开 `/explore` 切换场景，确认标题散开后重新写出。测试需要 Node.js 24。
