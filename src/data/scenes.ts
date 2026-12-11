import type { SceneCategory, ScenePreset } from '../types/scene'

export const categoryLabels: Readonly<Record<SceneCategory, string>> = {
  urban: '城市',
  cozy: '室内',
  nature: '自然',
}

const assetBase = `${import.meta.env.BASE_URL}assets/`

export const scenes: readonly ScenePreset[] = [
  {
    id: 'midnight-city',
    title: '午夜都市',
    englishTitle: 'Midnight City',
    category: 'urban',
    description: '雨珠滑过高楼的玻璃，远处的街灯在蓝紫色夜幕里渐渐晕开。',
    keywords: ['雨', '风', '雷', '夜景', '街灯', '车流'],
    cover: `${assetBase}midnight-city.webp`,
    coverPosition: 'center',
    defaultSettings: { rainIntensity: 0.65, windIntensity: 0.25, lightIntensity: 0.35 },
  },
  {
    id: 'polar-cabin',
    title: '极地木屋',
    englishTitle: 'Polar Cabin',
    category: 'cozy',
    description: '夜雪落在松针和屋檐上，木屋的窗光在冬日深蓝里洒下一片暖色。',
    keywords: ['雪', '壁炉', '风雪', '暖光', '木屋'],
    cover: `${assetBase}polar-cabin.webp`,
    coverPosition: 'center',
    defaultSettings: { rainIntensity: 0, windIntensity: 0.4, lightIntensity: 0.65 },
  },
  {
    id: 'quiet-forest',
    title: '静谧森林',
    englishTitle: 'Quiet Forest',
    category: 'nature',
    description: '晨光穿过树冠和薄雾，循着苔藓间的溪流走进一片静谧的绿意。',
    keywords: ['溪流', '薄雾', '晨光', '苔藓', '鸟鸣'],
    cover: `${assetBase}quiet-forest.webp`,
    coverPosition: 'center',
    defaultSettings: { rainIntensity: 0, windIntensity: 0.2, lightIntensity: 0.6 },
  },
]

export function getSceneById(id: string): ScenePreset | undefined {
  return scenes.find((scene) => scene.id === id)
}
