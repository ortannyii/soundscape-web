import { defineStore } from 'pinia'
import { getSceneById } from '../data/scenes'

export const FAVORITES_KEY = 'soundscape:favorites:v1'

function readFavorites(): string[] {
  try {
    const storedIds: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]')
    if (Array.isArray(storedIds)) {
      const sceneIds = storedIds.flatMap((id: unknown) => {
        const scene = typeof id === 'string' ? getSceneById(id) : undefined
        return scene ? [scene.id] : []
      })
      return [...new Set(sceneIds)]
    }
  } catch {
    // Keep the app usable when storage is unavailable or its data is corrupted.
  }
  return []
}

export const useFavoritesStore = defineStore('scene-favorites', {
  state: () => ({ ids: readFavorites(), storageFailed: false }),

  actions: {
    refresh() {
      if (!this.storageFailed) this.ids = readFavorites()
    },
    toggle(id: string) {
      this.refresh()
      const scene = getSceneById(id)
      if (!scene) return
      const index = this.ids.indexOf(scene.id)
      if (index >= 0) {
        this.ids.splice(index, 1)
      } else {
        this.ids.push(scene.id)
      }

      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(this.ids))
        this.storageFailed = false
      } catch {
        this.storageFailed = true
      }
    },
  },
})
