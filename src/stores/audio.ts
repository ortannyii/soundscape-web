import { defineStore } from 'pinia'
import { DEFAULT_MASTER_VOLUME, getAudioPage, type AudioPageId } from '../audio/audioConfig'
import { getAudioManager } from '../audio/AudioManager'

const storageKey = 'soundscape:audio:v1'

interface StoredPrefs {
  enabled: boolean
  uiSoundsEnabled: boolean
  volume: number
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MASTER_VOLUME
  return Math.min(1, Math.max(0, value))
}

function readPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPrefs>
      return {
        enabled: parsed.enabled === true,
        uiSoundsEnabled: parsed.uiSoundsEnabled !== false,
        volume: clampVolume(
          typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_MASTER_VOLUME,
        ),
      }
    }
  } catch {
    // fall through to defaults
  }
  return { enabled: false, uiSoundsEnabled: true, volume: DEFAULT_MASTER_VOLUME }
}

function savePrefs({ enabled, uiSoundsEnabled, volume }: StoredPrefs): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ enabled, uiSoundsEnabled, volume }))
  } catch {
    // storage may be unavailable in private mode
  }
}

export const useAudioStore = defineStore('audio', {
  state: () => ({
    initialized: false,
    enabled: false,
    uiSoundsEnabled: true,
    volume: DEFAULT_MASTER_VOLUME,
    pageId: null as AudioPageId | null,
    playingPage: null as AudioPageId | null,
    unlocked: false,
    panelOpen: false,
  }),
  getters: {
    pageConfig(state) {
      return state.pageId ? getAudioPage(state.pageId) : null
    },
    sounding(state): boolean {
      return (
        state.enabled &&
        state.volume > 0 &&
        state.unlocked &&
        state.pageId !== null &&
        state.playingPage === state.pageId
      )
    },
    statusText(state): string {
      if (!state.enabled) return '声音已关闭'
      if (state.volume === 0) return '主音量为 0'
      if (state.pageId === null) return '本页无环境声'
      if (!state.unlocked) return '等待首次交互'
      if (state.playingPage !== state.pageId) return '正在切换…'
      return '正在播放'
    },
  },
  actions: {
    initialize() {
      if (this.initialized) return
      this.initialized = true
      const prefs = readPrefs()
      this.enabled = prefs.enabled
      this.uiSoundsEnabled = prefs.uiSoundsEnabled
      this.volume = prefs.volume
      const manager = getAudioManager()
      manager.setEnabled(this.enabled)
      manager.setUISoundEnabled(this.uiSoundsEnabled)
      manager.setMasterVolume(this.volume)
      manager.onChange((snapshot) => {
        this.unlocked = snapshot.unlocked
        this.playingPage = snapshot.playingPage
      })
    },
    setPage(pageId: string | null) {
      const page = getAudioPage(pageId)
      this.pageId = page ? page.pageId : null
      getAudioManager().playPage(this.pageId)
    },
    toggleEnabled() {
      this.enabled = !this.enabled
      const manager = getAudioManager()
      manager.setEnabled(this.enabled)
      if (this.enabled) void manager.unlock()
      savePrefs(this)
    },
    toggleUISounds() {
      this.uiSoundsEnabled = !this.uiSoundsEnabled
      getAudioManager().setUISoundEnabled(this.uiSoundsEnabled)
      savePrefs(this)
    },
    setVolume(volume: number) {
      this.volume = clampVolume(volume)
      getAudioManager().setMasterVolume(this.volume)
      savePrefs(this)
    },
    setPanelOpen(open: boolean) {
      this.panelOpen = open
    },
  },
})
