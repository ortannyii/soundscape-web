import {
  DEFAULT_MASTER_VOLUME,
  LOOP_CROSSFADE_SECONDS,
  PAGE_CROSSFADE_SECONDS,
  getAudioPage,
  type AudioPageId,
  type AudioTrackConfig,
} from './audioConfig'
import { createUISounds, type UISoundCue } from './UISounds'

export interface UISoundSequence {
  play(cue: UISoundCue, scene?: AudioPageId): void
  cancel(): void
}

export interface AudioSnapshot {
  pageId: AudioPageId | null
  playingPage: AudioPageId | null
  enabled: boolean
  volume: number
  unlocked: boolean
}

type SnapshotListener = (snapshot: AudioSnapshot) => void

interface Voice {
  el: HTMLAudioElement
  gain: GainNode
  live: boolean
}

interface Deck {
  config: AudioTrackConfig
  trackGain: GainNode
  voices: [Voice, Voice]
  active: number
  switching: boolean
  loopTimer: number | null
  switchTimer: number | null
  stopTimer: number | null
  scale: number
}

const LOOP_CHECK_MS = 120
const STOP_FADE_PAD_MS = 120
const SILENT_GAIN = 0.0001
const DEFAULT_UI_SOUND_VOLUME = 0.2

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function softPeakCurve(limitDb: number) {
  const ceiling = 10 ** (limitDb / 20)
  const knee = ceiling * 0.6
  const headroom = ceiling - knee
  const curve = new Float32Array(4097)
  for (let index = 0; index < curve.length; index++) {
    const sample = (index / (curve.length - 1)) * 2 - 1
    const level = Math.abs(sample)
    curve[index] =
      level <= knee
        ? sample
        : Math.sign(sample) * (knee + headroom * Math.tanh((level - knee) / headroom))
  }
  return curve
}

// Equal-power curves keep summed energy flat while two uncorrelated textures overlap.
function equalPowerCurve(from: number, to: number, shape: 'in' | 'out'): Float32Array {
  const points = 65
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i += 1) {
    const angle = (i * Math.PI) / (2 * (points - 1))
    curve[i] =
      shape === 'in' ? from + (to - from) * Math.sin(angle) : to + (from - to) * Math.cos(angle)
  }
  return curve
}

class AudioManager {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private uiSoundGain: GainNode | null = null
  private uiSounds: ReturnType<typeof createUISounds> | null = null
  private uiSoundsEnabled = true
  private uiVolume = DEFAULT_UI_SOUND_VOLUME
  private uiRevision = 0
  private uiVoices = new Map<UISoundCue, () => void>()
  private decks = new Map<string, Deck>()
  private pageId: AudioPageId | null = null
  private playingPage: AudioPageId | null = null
  private enabled = false
  private volume = DEFAULT_MASTER_VOLUME
  private unlocked = false
  private unlocking: Promise<void> | null = null
  private paused = false
  private listeners = new Set<SnapshotListener>()
  private readonly handleGesture = (event: MouseEvent) => {
    if (event.isTrusted) void this.unlock()
  }

  private readonly handlePageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) this.dispose()
  }

  constructor() {
    window.addEventListener('click', this.handleGesture, { capture: true })
    window.addEventListener('pagehide', this.handlePageHide)
  }

  beginUISoundSequence(): UISoundSequence {
    const revision = this.uiRevision
    const enabledAtStart = this.enabled && this.uiSoundsEnabled && !this.paused
    const played = new Set<UISoundCue>()
    const voices = new Set<() => void>()
    let cancelled = false
    const canPlay = () => enabledAtStart && !cancelled && revision === this.uiRevision

    return {
      play: (cue, scene) => {
        if (!canPlay() || played.has(cue)) return
        played.add(cue)
        const play = () => {
          if (!canPlay() || this.ctx?.state !== 'running' || !this.uiSounds) return
          this.uiVoices.get(cue)?.()
          const stop = this.uiSounds.play(cue, scene, () => {
            if (this.uiVoices.get(cue) === stop) this.uiVoices.delete(cue)
            voices.delete(stop)
          })
          this.uiVoices.set(cue, stop)
          voices.add(stop)
        }
        if (this.unlocked && this.ctx?.state === 'running') play()
        else void this.unlock().then(play)
      },
      cancel: () => {
        cancelled = true
        for (const stop of voices) stop()
        voices.clear()
      },
    }
  }

  setUISoundEnabled(enabled: boolean): void {
    this.uiSoundsEnabled = enabled
    if (!enabled) this.stopUISounds()
  }

  setUISoundVolume(volume: number): void {
    this.uiVolume = clamp01(volume)
    if (this.ctx && this.uiSoundGain) {
      this.uiSoundGain.gain.setTargetAtTime(this.uiVolume, this.ctx.currentTime, 0.018)
    }
  }

  private stopUISounds(): void {
    this.uiRevision++
    for (const stop of this.uiVoices.values()) stop()
    this.uiVoices.clear()
  }

  playPage(pageId: string | null): void {
    const next = getAudioPage(pageId)
    this.pageId = next ? next.pageId : null
    if (this.unlocked && this.enabled) {
      this.applyTarget()
    } else {
      this.emit()
    }
  }

  crossfade(nextPage: string | null): void {
    this.playPage(nextPage)
  }

  pause(): void {
    this.paused = true
    this.stopUISounds()
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const gain = this.master.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(0.0001, now + 0.45)
    this.emit()
  }

  resume(): void {
    this.paused = false
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const gain = this.master.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(this.enabled ? this.volume : 0.0001, now + 0.45)
    this.emit()
  }

  setMasterVolume(volume: number): void {
    this.volume = clamp01(volume)
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const gain = this.master.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(this.enabled && !this.paused ? this.volume : 0, now + 0.3)
    this.emit()
  }

  setTrackVolume(trackId: string, volume: number): void {
    const deck = this.decks.get(trackId)
    if (!deck) return
    deck.scale = clamp01(volume)
    const page = getAudioPage(this.pageId)
    if (!this.ctx || deck.active < 0 || !page?.tracks.some((track) => track.id === trackId)) return
    const now = this.ctx.currentTime
    const target = Math.max(0.0001, deck.config.gain * deck.scale)
    const gain = deck.trackGain.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now)
    gain.linearRampToValueAtTime(target, now + 0.25)
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return
    this.enabled = enabled
    if (!enabled) this.stopUISounds()
    if (!this.ctx || !this.unlocked) {
      this.emit()
      return
    }
    if (enabled) {
      const now = this.ctx.currentTime
      this.master?.gain.cancelScheduledValues(now)
      this.master?.gain.setValueAtTime(this.master.gain.value, now)
      this.master?.gain.linearRampToValueAtTime(this.paused ? 0 : this.volume, now + 0.4)
      this.applyTarget()
    } else {
      const now = this.ctx.currentTime
      for (const deck of this.decks.values()) {
        this.fadeOutDeck(deck, now)
      }
      this.master?.gain.cancelScheduledValues(now)
      this.master?.gain.setValueAtTime(this.master.gain.value, now)
      this.master?.gain.linearRampToValueAtTime(0, now + 0.2)
      this.playingPage = null
      this.emit()
    }
  }

  stop(): void {
    this.pageId = null
    this.stopUISounds()
    if (!this.ctx || !this.unlocked) {
      this.playingPage = null
      this.emit()
      return
    }
    const now = this.ctx.currentTime
    for (const deck of this.decks.values()) {
      this.fadeOutDeck(deck, now)
    }
    this.playingPage = null
    this.emit()
  }

  dispose(): void {
    window.removeEventListener('click', this.handleGesture, { capture: true })
    window.removeEventListener('pagehide', this.handlePageHide)
    this.stopUISounds()
    for (const deck of this.decks.values()) {
      this.killDeck(deck)
    }
    this.decks.clear()
    void this.ctx?.close().catch(() => undefined)
    this.ctx = null
    this.master = null
    this.uiSoundGain = null
    this.uiSounds = null
    this.unlocked = false
    this.unlocking = null
    this.listeners.clear()
  }

  onChange(listener: SnapshotListener): () => void {
    this.listeners.add(listener)
    listener(this.snapshot())
    return () => {
      this.listeners.delete(listener)
    }
  }

  private snapshot(): AudioSnapshot {
    return {
      pageId: this.pageId,
      playingPage: this.playingPage,
      enabled: this.enabled,
      volume: this.volume,
      unlocked: this.unlocked,
    }
  }

  private emit(): void {
    const snapshot = this.snapshot()
    for (const listener of this.listeners) listener(snapshot)
  }

  async unlock(): Promise<void> {
    if (!this.enabled || (this.unlocked && this.ctx?.state === 'running')) return
    if (this.unlocking) return this.unlocking
    try {
      this.ensureContext()
      const ctx = this.ctx
      if (!ctx) return
      const resuming = ctx
        .resume()
        .then(() => {
          if (this.ctx !== ctx || ctx.state !== 'running' || this.unlocked) return
          this.unlocked = true
          const now = ctx.currentTime
          this.master?.gain.setValueAtTime(this.enabled && !this.paused ? this.volume : 0, now)
          if (this.enabled && !this.paused) this.applyTarget()
          else this.emit()
        })
        .catch(() => undefined)
      this.unlocking = resuming
      await resuming
      if (this.unlocking === resuming) this.unlocking = null
    } catch {
      // A later click can retry if the browser disallows this activation.
    }
  }

  private ensureContext(): void {
    if (this.ctx) return
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    this.ctx = new Ctor()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(this.ctx.destination)
    this.uiSoundGain = this.ctx.createGain()
    this.uiSoundGain.gain.value = this.uiVolume
    this.uiSoundGain.connect(this.master)
    this.uiSounds = createUISounds(this.ctx, this.uiSoundGain)
  }

  private applyTarget(): void {
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const page = getAudioPage(this.pageId)
    const targetTrackIds = new Set(page?.tracks.map((track) => track.id) ?? [])
    for (const deck of this.decks.values()) {
      if (!targetTrackIds.has(deck.config.id)) this.fadeOutDeck(deck, now)
    }
    if (!page) {
      this.playingPage = null
      this.emit()
      return
    }
    for (const track of page.tracks) {
      const deck = this.ensureDeck(track)
      this.fadeInDeck(deck, now)
      this.startLoopWatch(deck)
    }
    this.playingPage = page.pageId
    this.emit()
  }

  private ensureDeck(config: AudioTrackConfig): Deck {
    const existing = this.decks.get(config.id)
    if (existing) return existing
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) throw new Error('audio context missing')
    const trackGain = ctx.createGain()
    trackGain.gain.value = 0.0001
    if (config.peakLimit !== undefined) {
      const limiter = ctx.createWaveShaper()
      limiter.curve = softPeakCurve(config.peakLimit)
      limiter.oversample = '4x'
      trackGain.connect(limiter)
      limiter.connect(master)
    } else {
      trackGain.connect(master)
    }
    let voiceInput: AudioNode = trackGain
    if (config.compressor) {
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = config.compressor.threshold
      compressor.knee.value = config.compressor.knee
      compressor.ratio.value = config.compressor.ratio
      compressor.attack.value = config.compressor.attack
      compressor.release.value = config.compressor.release
      compressor.connect(trackGain)
      voiceInput = compressor
    }
    for (const band of [...(config.eq ?? [])].reverse()) {
      const filter = ctx.createBiquadFilter()
      filter.type = band.type
      filter.frequency.value = band.frequency
      filter.gain.value = band.gain
      if (band.q !== undefined) filter.Q.value = band.q
      filter.connect(voiceInput)
      voiceInput = filter
    }
    const voices: [Voice, Voice] = [
      this.createVoice(config, voiceInput),
      this.createVoice(config, voiceInput),
    ]
    const deck: Deck = {
      config,
      trackGain,
      voices,
      active: -1,
      switching: false,
      loopTimer: null,
      switchTimer: null,
      stopTimer: null,
      scale: 1,
    }
    this.decks.set(config.id, deck)
    return deck
  }

  private createVoice(config: AudioTrackConfig, destination: AudioNode): Voice {
    const ctx = this.ctx
    if (!ctx) throw new Error('audio context missing')
    const el = document.createElement('audio')
    el.preload = 'auto'
    el.crossOrigin = 'anonymous'
    el.loop = false
    el.src = config.src
    el.volume = 1
    const source = ctx.createMediaElementSource(el)
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain)
    gain.connect(destination)
    return { el, gain, live: false }
  }

  private fadeInDeck(deck: Deck, now: number): void {
    if (deck.stopTimer !== null) {
      window.clearTimeout(deck.stopTimer)
      deck.stopTimer = null
    }
    const gain = deck.trackGain.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now)
    gain.linearRampToValueAtTime(deck.config.gain * deck.scale, now + PAGE_CROSSFADE_SECONDS)
    if (deck.active < 0 || !deck.voices[deck.active]?.live) {
      this.startVoice(deck, 0)
    }
  }

  private fadeOutDeck(deck: Deck, now: number): void {
    if (deck.active < 0 || deck.stopTimer !== null) return
    const gain = deck.trackGain.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(Math.max(gain.value, 0.0001), now)
    gain.linearRampToValueAtTime(0.0001, now + PAGE_CROSSFADE_SECONDS)
    deck.stopTimer = window.setTimeout(
      () => {
        deck.stopTimer = null
        this.stopDeckVoices(deck)
      },
      PAGE_CROSSFADE_SECONDS * 1000 + STOP_FADE_PAD_MS,
    )
  }

  private startVoice(deck: Deck, index: number): void {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    deck.voices.forEach((voice, voiceIndex) => {
      const offset = voiceIndex / deck.voices.length
      const cue = deck.config.entrySeconds ?? 0
      const seek = () => {
        if (!voice.live) return
        const duration = voice.el.duration
        if (Number.isFinite(duration) && duration > 0) {
          voice.el.currentTime = (duration * offset + cue) % duration
        }
      }
      voice.el.loop = true
      voice.live = true
      if (Number.isFinite(voice.el.duration)) seek()
      else voice.el.addEventListener('loadedmetadata', seek, { once: true })
      const gain = voice.gain.gain
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(0, now)
      const promise = voice.el.play()
      if (promise) promise.catch(() => undefined)
    })
    deck.voices[0].gain.gain.linearRampToValueAtTime(1, now + Math.min(1.2, PAGE_CROSSFADE_SECONDS))
    deck.active = index
  }

  private stopDeckVoices(deck: Deck): void {
    if (deck.loopTimer !== null) {
      window.clearInterval(deck.loopTimer)
      deck.loopTimer = null
    }
    if (deck.switchTimer !== null) {
      window.clearTimeout(deck.switchTimer)
      deck.switchTimer = null
    }
    for (const voice of deck.voices) {
      voice.el.pause()
      voice.live = false
      const gain = voice.gain.gain
      gain.cancelScheduledValues(0)
      gain.setValueAtTime(0, this.ctx?.currentTime ?? 0)
    }
    deck.active = -1
    deck.switching = false
  }

  private killDeck(deck: Deck): void {
    if (deck.stopTimer !== null) window.clearTimeout(deck.stopTimer)
    this.stopDeckVoices(deck)
    for (const voice of deck.voices) {
      voice.el.removeAttribute('src')
      voice.el.load()
    }
    deck.trackGain.disconnect()
  }

  private startLoopWatch(deck: Deck): void {
    if (deck.loopTimer !== null) return
    deck.loopTimer = window.setInterval(() => this.tickDeck(deck), LOOP_CHECK_MS)
  }

  private tickDeck(deck: Deck): void {
    if (!this.ctx || deck.active < 0 || deck.switching) return
    const voice = deck.voices[deck.active]
    if (!voice?.live) return
    const duration = voice.el.duration
    if (!Number.isFinite(duration) || duration < LOOP_CROSSFADE_SECONDS * 3) return
    if (voice.el.currentTime < duration - LOOP_CROSSFADE_SECONDS) return
    this.beginLoopSwitch(deck)
  }

  private beginLoopSwitch(deck: Deck): void {
    const ctx = this.ctx
    if (!ctx) return
    deck.switching = true
    const out = deck.voices[deck.active]
    const inIndex = deck.active === 0 ? 1 : 0
    const incoming = deck.voices[inIndex]
    const now = ctx.currentTime
    const remaining = Math.max(
      0.4,
      Math.min(LOOP_CROSSFADE_SECONDS, out.el.duration - out.el.currentTime),
    )
    const inGain = incoming.gain.gain
    const outGain = out.gain.gain
    inGain.cancelScheduledValues(now)
    outGain.cancelScheduledValues(now)
    inGain.setValueCurveAtTime(equalPowerCurve(Math.max(inGain.value, 0), 1, 'in'), now, remaining)
    outGain.setValueCurveAtTime(
      equalPowerCurve(Math.max(outGain.value, SILENT_GAIN), SILENT_GAIN, 'out'),
      now,
      remaining,
    )
    deck.active = inIndex
    deck.switchTimer = window.setTimeout(
      () => {
        deck.switchTimer = null
        deck.switching = false
      },
      remaining * 1000 + STOP_FADE_PAD_MS,
    )
  }
}

let manager: AudioManager | null = null

export function getAudioManager(): AudioManager {
  if (!manager) manager = new AudioManager()
  return manager
}

import.meta.hot?.dispose(() => manager?.dispose())

export type { AudioManager }
