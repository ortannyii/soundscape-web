import { defineStore } from 'pinia'
import { getSceneById } from '../data/scenes'

const storageKey = 'soundscape:favorites:v1'

function readFavorites(): string[] {
  try {
    const storedIds: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(storedIds)) {
      const validIds = storedIds.filter(
        (id): id is string => typeof id === 'string' && Boolean(getSceneById(id)),
      )
      return [...new Set(validIds)]
    }
  } catch {
    // Keep the app usable when storage is unavailable or its data is corrupted.
  }
  return []
}

export const useFavoritesStore = defineStore('scene-favorites', {
  state: () => ({ ids: readFavorites() }),

  actions: {
    toggle(id: string) {
      if (!getSceneById(id)) return
      const index = this.ids.indexOf(id)
      if (index >= 0) {
        this.ids.splice(index, 1)
      } else {
        this.ids.push(id)
      }

      try {
        localStorage.setItem(storageKey, JSON.stringify(this.ids))
      } catch {
        // Favorites remain available for the current session.
      }
    },
  },
})
