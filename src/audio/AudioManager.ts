import {
  DEFAULT_MASTER_VOLUME,
  LOOP_CROSSFADE_SECONDS,
  PAGE_CROSSFADE_SECONDS,
  getAudioPage,
  type AudioPageId,
  type AudioTrackConfig,
} from './audioConfig'
import { createUISounds, type UISoundCue } from './UISounds'
import type { SceneSettings } from '../types/scene'

export type AudioMix = Pick<SceneSettings, 'rainIntensity' | 'windIntensity'>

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
  muted: boolean
  mix: AudioMix
  loading: boolean
  error: string
}

type SnapshotListener = (snapshot: AudioSnapshot) => void

interface Voice {
  el: HTMLAudioElement
  gain: GainNode
  state: 'idle' | 'loading' | 'playing' | 'failed'
  timeout: number | null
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
const LOAD_TIMEOUT_MS = 15000
const MIX_RAMP_SECONDS = 0.45
const STOP_FADE_PAD_MS = 120
const SILENT_GAIN = 0.0001
const DEFAULT_UI_SOUND_VOLUME = 0.2

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function ramp(gain: AudioParam, target: number, now: number, duration: number) {
  const current = gain.value
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(current, now)
  gain.linearRampToValueAtTime(target, now + duration)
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
  private mix: AudioMix = { rainIntensity: 0, windIntensity: 0 }
  private enabled = false
  private volume = DEFAULT_MASTER_VOLUME
  private unlocked = false
  private unlocking: Promise<void> | null = null
  private muted = false
  private contextError = ''
  private listeners = new Set<SnapshotListener>()

  private readonly handlePageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) this.dispose()
  }

  constructor() {
    window.addEventListener('pagehide', this.handlePageHide)
  }

  beginUISoundSequence(): UISoundSequence {
    const revision = this.uiRevision
    const enabledAtStart = this.enabled && this.unlocked && this.uiSoundsEnabled && !this.muted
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

  playPage(pageId: string | null, settings?: AudioMix): void {
    const page = getAudioPage(pageId)
    const changed = this.pageId !== (page?.pageId ?? null)
    this.pageId = page?.pageId ?? null
    // Remember edits made before the first play gesture and while playback is off.
    this.mix = {
      rainIntensity: clamp01(settings?.rainIntensity ?? 0),
      windIntensity: clamp01(settings?.windIntensity ?? 0),
    }
    if (this.unlocked && this.enabled) {
      if (changed) return this.applyTarget()
      for (const track of page?.tracks ?? []) {
        if (!track.control) continue
        const deck = this.decks.get(track.id)
        const scale = this.mix[track.control]
        if (!deck || deck.scale === scale || !this.ctx) continue
        deck.scale = scale
        ramp(deck.trackGain.gain, track.gain * scale, this.ctx.currentTime, MIX_RAMP_SECONDS)
      }
    }
    this.emit()
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (muted) this.stopUISounds()
    this.updateMaster()
  }

  setMasterVolume(volume: number): void {
    this.volume = clamp01(volume)
    this.updateMaster()
  }

  private updateMaster(): void {
    if (this.ctx && this.master) {
      const target = this.enabled && !this.muted ? this.volume : 0
      ramp(this.master.gain, target, this.ctx.currentTime, 0.12)
    }
    this.emit()
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return
    this.enabled = enabled
    this.contextError = ''
    if (!enabled) {
      this.stopUISounds()
      if (this.ctx) {
        for (const deck of this.decks.values()) this.fadeOutDeck(deck, this.ctx.currentTime)
      }
    } else if (this.unlocked) {
      this.applyTarget()
    }
    this.updateMaster()
  }

  dispose(): void {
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
    const page = this.enabled && this.unlocked ? getAudioPage(this.pageId) : null
    const failed: string[] = []
    let playing = false
    let loading = false
    for (const track of page?.tracks ?? []) {
      const deck = this.decks.get(track.id)
      if (!deck || deck.scale === 0) continue
      if (deck.voices.every((voice) => voice.state === 'failed')) failed.push(track.label)
      else if (deck.voices[deck.active]?.state === 'playing') playing = true
      else loading = true
    }
    return {
      pageId: this.pageId,
      playingPage: playing ? this.pageId : null,
      enabled: this.enabled,
      volume: this.volume,
      unlocked: this.unlocked && this.ctx?.state === 'running',
      muted: this.muted,
      mix: this.mix,
      loading: this.enabled && (!!this.unlocking || loading),
      error: this.contextError || (failed.length ? failed.join('、') + '加载失败' : ''),
    }
  }

  private emit(): void {
    const snapshot = this.snapshot()
    for (const listener of this.listeners) listener(snapshot)
  }

  async unlock(): Promise<void> {
    if (!this.enabled || (this.unlocked && this.ctx?.state === 'running')) return
    if (this.unlocking) return
    this.contextError = ''
    let timeout: number | undefined
    try {
      this.ensureContext()
      const ctx = this.ctx
      if (!ctx) throw new Error('AudioContext unavailable')
      // Some browsers leave resume() pending when the user gesture is rejected.
      this.unlocking = Promise.race([
        ctx.resume(),
        new Promise<void>((_, reject) => {
          timeout = window.setTimeout(
            () => reject(new Error('AudioContext timeout')),
            LOAD_TIMEOUT_MS,
          )
        }),
      ])
      this.emit()
      await this.unlocking
      if (this.ctx !== ctx || !this.enabled) return
      if (ctx.state !== 'running') throw new Error('AudioContext suspended')
      this.unlocked = true
      this.updateMaster()
      this.applyTarget()
    } catch {
      this.unlocked = false
      if (this.enabled) this.contextError = '浏览器无法开启声音，请检查播放权限'
    } finally {
      window.clearTimeout(timeout)
      this.unlocking = null
      this.emit()
    }
  }

  retry(): void {
    if (!this.enabled) return
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') {
      void this.unlock()
      return
    }
    for (const track of getAudioPage(this.pageId)?.tracks ?? []) {
      const deck = this.decks.get(track.id)
      if (deck && deck.voices.every((voice) => voice.state === 'failed')) {
        this.fadeInDeck(deck, this.ctx.currentTime)
      }
    }
    this.emit()
  }

  private ensureContext(): void {
    if (this.ctx) return
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    this.ctx = new Ctor()
    this.ctx.onstatechange = () => this.emit()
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
    for (const track of page?.tracks ?? []) {
      const deck = this.ensureDeck(track)
      deck.scale = track.control ? this.mix[track.control] : 1
      this.fadeInDeck(deck, now)
    }
    this.emit()
  }

  private ensureDeck(config: AudioTrackConfig): Deck {
    const existing = this.decks.get(config.id)
    if (existing) return existing
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) throw new Error('audio context missing')
    const trackGain = ctx.createGain()
    trackGain.gain.value = 0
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
    el.loop = true
    el.src = config.src
    el.volume = 1
    const source = ctx.createMediaElementSource(el)
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain)
    gain.connect(destination)
    return { el, gain, state: 'idle', timeout: null }
  }

  private fadeInDeck(deck: Deck, now: number): void {
    if (deck.stopTimer !== null) {
      window.clearTimeout(deck.stopTimer)
      deck.stopTimer = null
    }
    ramp(deck.trackGain.gain, deck.config.gain * deck.scale, now, PAGE_CROSSFADE_SECONDS)
    if (deck.voices.every((voice) => voice.state === 'failed')) {
      this.stopDeckVoices(deck)
      for (const voice of deck.voices) voice.el.load()
    }
    if (deck.active < 0) {
      deck.active = 0
      deck.voices.forEach((voice, index) => this.startVoice(deck, voice, index))
      this.startLoopWatch(deck)
    }
  }

  private fadeOutDeck(deck: Deck, now: number): void {
    if (deck.active < 0 || deck.stopTimer !== null) return
    ramp(deck.trackGain.gain, 0, now, PAGE_CROSSFADE_SECONDS)
    deck.stopTimer = window.setTimeout(
      () => {
        deck.stopTimer = null
        this.stopDeckVoices(deck)
      },
      PAGE_CROSSFADE_SECONDS * 1000 + STOP_FADE_PAD_MS,
    )
  }

  private startVoice(deck: Deck, voice: Voice, index: number): void {
    const { el } = voice
    const seek = () => {
      const duration = el.duration
      if (Number.isFinite(duration) && duration > 0) {
        const cue = deck.config.entrySeconds ?? 0
        el.currentTime = (duration * (index / deck.voices.length) + cue) % duration
      }
    }
    const fail = () => {
      // A rejected play() may belong to a previous visit or an earlier retry.
      if (el.onerror !== fail) return
      this.stopVoice(voice)
      voice.state = 'failed'
      const otherIndex = 1 - index
      const other = deck.voices[otherIndex]
      if (other.state !== 'failed') {
        // A single healthy voice can still use native looping.
        deck.active = otherIndex
        ramp(other.gain.gain, 1, this.ctx?.currentTime ?? 0, 0.1)
      }
      this.emit()
    }
    const waitForAudio = () => {
      if (voice.timeout !== null) window.clearTimeout(voice.timeout)
      voice.state = 'loading'
      voice.timeout = window.setTimeout(fail, LOAD_TIMEOUT_MS)
      this.emit()
    }
    el.onerror = fail
    el.onwaiting = waitForAudio
    el.onplaying = () => {
      if (voice.timeout !== null) window.clearTimeout(voice.timeout)
      voice.timeout = null
      voice.state = 'playing'
      this.emit()
    }
    waitForAudio()
    if (el.error) el.load()
    if (Number.isFinite(el.duration)) seek()
    else el.onloadedmetadata = seek
    voice.gain.gain.value = index === deck.active ? 1 : 0
    try {
      void el.play().catch(fail)
    } catch {
      fail()
    }
  }

  private stopVoice(voice: Voice): void {
    if (voice.timeout !== null) window.clearTimeout(voice.timeout)
    voice.timeout = null
    voice.el.onloadedmetadata = null
    voice.el.onerror = null
    voice.el.onwaiting = null
    voice.el.onplaying = null
    voice.el.pause()
    voice.state = 'idle'
    voice.gain.gain.cancelScheduledValues(0)
    voice.gain.gain.value = 0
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
    for (const voice of deck.voices) this.stopVoice(voice)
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
    if (deck.voices.some((item) => item.state !== 'playing')) return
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
