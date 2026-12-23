import { defineStore } from 'pinia'
import { defaultScene, getSceneById } from '../data/scenes'
import type { SceneSettings, SceneTheme } from '../types/scene'
import { clampSetting } from '../works/works'

export type SceneDirection = -1 | 1

interface SceneState {
  currentSceneId: string
  previousSceneId: string | null
  pendingSceneId: string | null
  direction: SceneDirection
  isTransitioning: boolean
  settings: SceneSettings
  activeWorkId: string | null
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

function defaultSettingsFor(sceneId: string): SceneSettings {
  const scene = getSceneById(sceneId) ?? defaultScene
  return { ...scene.defaultSettings }
}

function copySettings(settings: SceneSettings): SceneSettings {
  return {
    rainIntensity: clampSetting(settings.rainIntensity),
    windIntensity: clampSetting(settings.windIntensity),
    lightIntensity: clampSetting(settings.lightIntensity),
  }
}

function applySelection(state: SceneState, sceneId: string) {
  if (sceneId === state.currentSceneId) return
  state.previousSceneId = state.currentSceneId
  state.currentSceneId = sceneId
  state.settings = defaultSettingsFor(sceneId)
  state.activeWorkId = null
  saveCurrentSceneId(sceneId)
}

export const useSceneStore = defineStore('scene', {
  state: (): SceneState => {
    const currentSceneId = readCurrentSceneId()
    return {
      currentSceneId,
      previousSceneId: null,
      pendingSceneId: null,
      direction: 1,
      isTransitioning: false,
      settings: defaultSettingsFor(currentSceneId),
      activeWorkId: null,
    }
  },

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

    setSetting(key: keyof SceneSettings, value: number) {
      if (!Number.isFinite(value)) return
      this.settings[key] = clampSetting(value)
    },

    applySettings(settings: SceneSettings) {
      this.settings = copySettings(settings)
    },

    resetSettings() {
      this.settings = defaultSettingsFor(this.currentSceneId)
    },

    loadWork(workId: string, settings: SceneSettings) {
      this.activeWorkId = workId
      this.settings = copySettings(settings)
    },

    clearWork() {
      this.activeWorkId = null
    },
  },
})
