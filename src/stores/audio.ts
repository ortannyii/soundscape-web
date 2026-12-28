import { defineStore } from 'pinia'
import { DEFAULT_MASTER_VOLUME, getAudioPage, type AudioPageId } from '../audio/audioConfig'
import { getAudioManager, type AudioMix } from '../audio/AudioManager'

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
    muted: false,
    loading: false,
    error: '',
    mix: { rainIntensity: 0, windIntensity: 0 },
    panelOpen: false,
  }),
  getters: {
    pageConfig(state) {
      return state.pageId ? getAudioPage(state.pageId) : null
    },
    active(state): boolean {
      return state.enabled && (state.unlocked || state.loading || !!state.error)
    },
    sounding(state): boolean {
      return (
        state.enabled &&
        !state.muted &&
        state.volume > 0 &&
        state.unlocked &&
        state.pageId !== null &&
        state.playingPage === state.pageId
      )
    },
    statusText(state): string {
      if (state.error) return state.error
      if (!state.enabled) return '声音已关闭'
      if (state.muted) return '已静音'
      if (state.volume === 0) return '主音量为 0'
      if (state.pageId === null) return '本页无环境声'
      if (state.loading) return '正在加载音轨…'
      if (!state.unlocked) return '点击播放开启声音'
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
        this.pageId = snapshot.pageId
        this.mix = snapshot.mix
        this.unlocked = snapshot.unlocked
        this.playingPage = snapshot.playingPage
        this.loading = snapshot.loading
        this.error = snapshot.error
        this.muted = snapshot.muted
      })
    },
    setPage(pageId: string | null, settings?: AudioMix) {
      getAudioManager().playPage(pageId, settings)
    },
    toggleEnabled() {
      this.enabled = !this.active
      const manager = getAudioManager()
      manager.setEnabled(this.enabled)
      if (this.muted) manager.setMuted(false)
      if (this.enabled) void manager.unlock()
      savePrefs(this)
    },
    toggleMuted() {
      getAudioManager().setMuted(!this.muted)
    },
    retry() {
      getAudioManager().retry()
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
