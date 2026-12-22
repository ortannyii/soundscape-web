# B 模块：场景画面

工作台 `/studio/:id` 的背景由静态封面换成实时画面，三个场景都由 `SceneSettings` 的三个参数驱动。当前工作台还没有调节控件，所以画面按 `defaultSettings` 显示。

## 参数与画面

| 场景     | `rainIntensity`                            | `windIntensity`            | `lightIntensity`               |
| -------- | ------------------------------------------ | -------------------------- | ------------------------------ |
| 午夜都市 | 雨丝、玻璃上的水珠和水流                   | 雨的倾斜                   | 城市灯光和玻璃上的台灯倒影     |
| 极地木屋 | 加大降雪。默认值为 0，此时仍下小雪         | 风雪、地面雪雾、炊烟的倾斜 | 窗户、灯笼、雪地暖光和炊烟浓度 |
| 静谧森林 | 雨丝、水面涟漪和雾，云会遮住阳光，0 为无雨 | 落叶、雾的飘动和光束晃动   | 林间光束、浮尘和水面闪光       |

## 接入方式

```vue
<SceneCanvas :scene-id="scene.id" :cover="scene.cover" :settings="settings" />
```

工作台接入控件后，把 `src/views/StudioView.vue` 中的 `scene.defaultSettings` 换成当前设置即可。`settings` 随时可以改，画面会平滑跟上。打开已保存的作品时，画面直接从保存的参数开始。

其他页面需要显示同一个作品时，也可以使用 `SceneCanvas`，把作品保存的参数传给 `settings`。

`SceneCanvas` 负责加载封面、适配尺寸、在页面隐藏和转场时暂停。封面加载完成前、场景 ID 未知或浏览器无法绘制时，显示静态封面。系统开启减少动态效果后画面静止，调节参数仍会更新画面。

## 交给 C

- 声音和画面读取同一份 `SceneSettings`，场景 ID 沿用 `src/data/scenes.ts`。
- 极地木屋的 `rainIntensity` 在画面里是降雪量，配音时不要接雨声。另外两个场景的 `rainIntensity` 是雨量，0 为无雨。
- 参数变化后，雨雪约 0.5 秒跟上，玻璃水痕、雾和炊烟约 3 到 4 秒。音量渐变接近这个速度时，声画会比较一致。

## 代码位置

| 文件                                    | 内容                                       |
| --------------------------------------- | ------------------------------------------ |
| `src/components/studio/SceneCanvas.vue` | 画布组件，输入场景、封面和参数             |
| `src/effects/studio/cityRain.ts`        | 午夜都市                                   |
| `src/effects/studio/cabinSnow.ts`       | 极地木屋                                   |
| `src/effects/studio/quietForest.ts`     | 静谧森林                                   |
| `src/effects/studio/rainfall.ts`        | 都市和森林共用的雨丝                       |
| `src/effects/studio/atmosphere.ts`      | 参数缓动、粒子位置和画布工具，三个场景共用 |

粒子的位置由累计的移动距离得出，没有使用“速度 × 时间”。后者在拖动滑块时会用新速度重算整段过去，雨雪会整片跳位。

## 复验

```sh
node --test tests/scenes.test.mjs
npm run lint
npm run build
npm run dev
```

依次打开 `/studio/midnight-city`、`/studio/arctic-cabin` 和 `/studio/quiet-forest`，确认画面在动。测试需要 Node.js 24。
