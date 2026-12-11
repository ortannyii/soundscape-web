export type SceneCategory = 'urban' | 'cozy' | 'nature'

/** Intensities are normalized to the inclusive range [0, 1]. */
export interface SceneSettings {
  rainIntensity: number
  windIntensity: number
  lightIntensity: number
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
}
