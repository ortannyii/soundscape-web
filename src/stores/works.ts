import { defineStore } from 'pinia'
import { getSceneById } from '../data/scenes'
import type { SceneSettings } from '../types/scene'
import type { Work } from '../types/work'
import {
  WORKS_STORAGE_KEY,
  cleanWorkName,
  copySettings,
  parseWorks,
  validSettings,
  workNameError,
} from '../works/works'

function resolveSceneId(id: string): string | undefined {
  return getSceneById(id)?.id
}

function readStoredWorks() {
  try {
    const raw = localStorage.getItem(WORKS_STORAGE_KEY)
    return { works: parseWorks(raw, resolveSceneId), lastRaw: raw, storageFailed: false }
  } catch {
    return { works: [] as Work[], lastRaw: null, storageFailed: true }
  }
}

function createWorkId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `work-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export interface WorkInput {
  name: string
  sceneId: string
  settings: SceneSettings
}

export const useWorksStore = defineStore('works', {
  state: readStoredWorks,
  getters: {
    count: (state) => state.works.length,
    getWork: (state) => (id: string) => state.works.find((work) => work.id === id),
  },
  actions: {
    refresh() {
      // Don't discard in-memory edits when the browser rejected the last write.
      if (this.storageFailed) return
      try {
        const raw = localStorage.getItem(WORKS_STORAGE_KEY)
        if (raw === this.lastRaw) return
        this.works = parseWorks(raw, resolveSceneId)
        this.lastRaw = raw
      } catch {
        this.storageFailed = true
      }
    },
    persist(): boolean {
      try {
        const raw = JSON.stringify(this.works)
        localStorage.setItem(WORKS_STORAGE_KEY, raw)
        this.lastRaw = raw
        this.storageFailed = false
        return true
      } catch {
        this.storageFailed = true
        return false
      }
    },
    createWork(input: WorkInput): Work | null {
      const scene = getSceneById(input.sceneId)
      if (!scene || workNameError(input.name) || !validSettings(input.settings)) return null
      this.refresh()
      const now = Date.now()
      const work: Work = {
        id: createWorkId(),
        name: cleanWorkName(input.name),
        sceneId: scene.id,
        settings: copySettings(input.settings),
        createdAt: now,
        updatedAt: now,
      }
      this.works.unshift(work)
      this.persist()
      return work
    },
    updateWork(id: string, changes: { name?: string; settings?: SceneSettings }): Work | null {
      this.refresh()
      const index = this.works.findIndex((work) => work.id === id)
      if (index < 0) return null
      const current = this.works[index]
      let name = current.name
      if (changes.name !== undefined) {
        if (workNameError(changes.name)) return null
        name = cleanWorkName(changes.name)
      }
      let settings = current.settings
      if (changes.settings !== undefined) {
        if (!validSettings(changes.settings)) return null
        settings = copySettings(changes.settings)
      }
      const updated: Work = { ...current, name, settings, updatedAt: Date.now() }
      this.works.splice(index, 1, updated)
      this.persist()
      return updated
    },
    removeWork(id: string): boolean {
      this.refresh()
      const index = this.works.findIndex((work) => work.id === id)
      if (index < 0) return false
      this.works.splice(index, 1)
      this.persist()
      return true
    },
  },
})
