export type SceneCategory = 'urban' | 'cozy' | 'nature'

/** Intensities are normalized to the inclusive range [0, 1]. */
export interface SceneIntensities {
  rainIntensity: number
  windIntensity: number
  lightIntensity: number
}

export type ScenePeriod = 'dawn' | 'dusk' | 'night'

export interface SceneSettings extends SceneIntensities {
  period?: ScenePeriod
}

export interface SceneTheme {
  readonly background: string
  readonly accent: string
  readonly light: string
  readonly shade: string
}

export interface ScenePreset {
  readonly id: string
  readonly title: string
  readonly englishTitle: string
  readonly category: SceneCategory
  readonly description: string
  readonly keywords: readonly string[]
  readonly cover: string
  readonly coverPosition: string
  readonly defaultSettings: Readonly<SceneSettings>
  readonly subtitle: string
  readonly soundTags: readonly string[]
  readonly theme: SceneTheme
  readonly route: string
  readonly visualConfig: { readonly effect: 'rain' | 'snow' | 'forest' }
}
