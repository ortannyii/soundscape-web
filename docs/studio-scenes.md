# B 模块：场景画面

工作台 `/studio/:id` 的背景由静态封面换成实时画面，三个场景都由 `SceneSettings` 的三项数值和一个可选时段驱动。右下角的玻璃珠显示雨、风、光的数值。画布和玻璃珠都直接读取工作台滑块写入的 `sceneStore.settings`，极地木屋以「雪」标记降雪强度。

## 参数与画面

`SceneLighting.vue` 在背景和前景雨雪之间叠加光色，光源位置随场景变化。「晨曦」「暮色」「深夜」共用原场景的画面和音轨。工作台、作品卡片和专注页共用同一时段设置。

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

`settings` 随时可以改，画面和玻璃珠会平滑跟上。打开已保存的作品时，画面直接从保存的参数开始。数值为 0 的参数不显示玻璃珠。

工作台顶部提供「进入专注」。专注页复用同一画布组件，读取随计时保存的参数快照。切换工作台时不会改变正在进行的专注。

`SceneCanvas` 负责加载封面、适配尺寸、在页面隐藏和转场时暂停。封面加载完成前、场景 ID 未知或浏览器无法绘制时，显示静态封面。系统或声音面板开启「减少动态效果」后画面静止，调节参数仍会更新画面。

## 场景标题

探索页和工作台的标题由光按笔顺一笔一画写出来。切换场景时，旧标题散成光尘，一部分光尘聚成写下一个标题的笔。写完后留下一点光，它会沿笔画游走，也会跟随指针。

- `SceneTitle.vue` 负责排版，中英文组成一个整体，字号由外层的 `font-size` 决定。它只是装饰，页面需要另外写标题标签。
- `titleStage.ts` 负责光和光尘，每个页面创建一个，用法见 `StudioView.vue`。没有它时，`SceneTitle` 显示为普通文字。
- 系统或声音面板开启「减少动态效果」后，标题直接显示。

新增场景时，在 `tools/build_title_type.py` 的 `ORDER` 和 `WORDS` 中补上笔顺和英文，用到新字母时再补 `LETTERS`，然后运行脚本。标题的排版写在 `layouts.ts`，颜色写在 `palettes.ts`。缺少笔画数据的标题显示为普通文字，不影响使用。

## 字体

标题、导航、按钮和场景名统一使用 `base.css` 中的 `--font-display`，中文是 Noto Serif SC，英文是 Cormorant Garamond，字重 500。较长的说明文字沿用无衬线字体。

新页面可以直接写中文。`noto-serif-sc-500.woff2` 只包含代码中已有的汉字，其他常用字在 `noto-serif-sc-500-more.woff2`（624 KB），页面用到时浏览器才会下载。最终构建前重新生成一次，新增的字会并入小文件：

```sh
python tools/build_title_type.py NotoSerifSC-VF.ttf CormorantGaramond.ttf CormorantGaramond-Italic.ttf
```

三个原始字体不在仓库里，来源和需要的 Python 包写在脚本开头。

## 画面与混音

- 声音和画面读取同一份 `SceneSettings`，场景 ID 沿用 `src/data/scenes.ts`。
- 极地木屋的 `rainIntensity` 在画面里是降雪量，只改变雪景，不接入雨声。另外两个场景的 `rainIntensity` 是雨量，0 为无雨。
- 参数变化后，雨雪约 0.5 秒跟上，玻璃水痕、雾和炊烟约 3 到 4 秒。雨声和风声的音量使用 0.45 秒渐变。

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

依次打开 `/studio/midnight-city`、`/studio/arctic-cabin` 和 `/studio/quiet-forest`，确认画面在动。再打开 `/explore` 切换场景，确认标题散开后重新写出。测试需要 Node.js 24。
