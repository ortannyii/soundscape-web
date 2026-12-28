import type { SceneSettings } from './scene'

export interface Work {
  readonly id: string
  readonly name: string
  readonly sceneId: string
  readonly settings: SceneSettings
  readonly createdAt: number
  readonly updatedAt: number
}
