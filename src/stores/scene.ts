import { defineStore } from 'pinia'
import { defaultScene, getSceneById } from '../data/scenes'
import type { SceneTheme } from '../types/scene'

export type SceneDirection = -1 | 1

interface SceneState {
  currentSceneId: string
  previousSceneId: string | null
  pendingSceneId: string | null
  direction: SceneDirection
  isTransitioning: boolean
}

const storageKey = 'soundscape:current-scene:v1'

function readCurrentSceneId() {
  try {
    return getSceneById(localStorage.getItem(storageKey) ?? '')?.id ?? defaultScene.id
  } catch {
    return defaultScene.id
  }
}

function saveCurrentSceneId(id: string) {
  try {
    localStorage.setItem(storageKey, id)
  } catch {
    // Selection remains available for this session even without storage.
  }
}

function applySelection(state: SceneState, sceneId: string) {
  if (sceneId === state.currentSceneId) return
  state.previousSceneId = state.currentSceneId
  state.currentSceneId = sceneId
  saveCurrentSceneId(sceneId)
}

export const useSceneStore = defineStore('scene', {
  state: (): SceneState => ({
    currentSceneId: readCurrentSceneId(),
    previousSceneId: null,
    pendingSceneId: null,
    direction: 1,
    isTransitioning: false,
  }),

  getters: {
    currentScene: (state) => getSceneById(state.currentSceneId) ?? defaultScene,
    currentTheme(): SceneTheme {
      return this.currentScene.theme
    },
  },

  actions: {
    beginTransition(nextId: string, direction: SceneDirection): boolean {
      const scene = getSceneById(nextId)
      if (!scene || this.isTransitioning || scene.id === this.currentSceneId) return false

      this.pendingSceneId = scene.id
      this.direction = direction
      this.isTransitioning = true
      return true
    },

    finishTransition() {
      const sceneId = this.pendingSceneId
      if (!sceneId) return
      applySelection(this, sceneId)
      this.cancelTransition()
    },

    cancelTransition() {
      this.pendingSceneId = null
      this.isTransitioning = false
    },

    selectScene(id: string) {
      const scene = getSceneById(id)
      if (!scene) return

      this.cancelTransition()
      applySelection(this, scene.id)
    },
  },
})
