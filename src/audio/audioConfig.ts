export type AudioPageId = 'home' | 'midnight-city' | 'arctic-cabin' | 'quiet-forest'

export interface TrackCompressor {
  threshold: number
  knee: number
  ratio: number
  attack: number
  release: number
}

export interface TrackEqBand {
  type: 'lowshelf' | 'highshelf' | 'peaking'
  frequency: number
  gain: number
  q?: number
}

export interface AudioTrackConfig {
  id: string
  label: string
  control?: 'rainIntensity' | 'windIntensity'
  src: string
  /** Calibrated linear gain (loudness normalization combined with mix weight). */
  gain: number
  /** Playback cue in seconds for the first crossfade into a scene. */
  entrySeconds?: number
  eq?: readonly TrackEqBand[]
  compressor?: TrackCompressor
  /** Soft peak-control ceiling in dBFS, applied after the track gain. */
  peakLimit?: number
}

export interface AudioPageConfig {
  pageId: AudioPageId
  label: string
  soundName: string
  tracks: readonly AudioTrackConfig[]
}

const audioBase = `${import.meta.env.BASE_URL}audio/backgrounds/`

export const PAGE_CROSSFADE_SECONDS = 1.8
export const LOOP_CROSSFADE_SECONDS = 4
export const DEFAULT_MASTER_VOLUME = 0.3

// Shared IDs keep the recording running while the scene's other layers crossfade.
const rain: AudioTrackConfig = {
  id: 'rain',
  label: '雨声',
  src: `${audioBase}forest-rain.mp3`,
  control: 'rainIntensity',
  gain: 12,
  peakLimit: -6,
}
const wind: AudioTrackConfig = {
  id: 'wind',
  label: '风声',
  src: `${audioBase}wind.mp3`,
  control: 'windIntensity',
  gain: 0.48,
}

export const audioPages: Readonly<Record<AudioPageId, AudioPageConfig>> = {
  home: {
    pageId: 'home',
    label: 'Home · 首页',
    soundName: 'The Beginning',
    tracks: [{ id: 'home', label: '首页配乐', src: `${audioBase}home.mp3`, gain: 0.32 }],
  },
  'midnight-city': {
    pageId: 'midnight-city',
    label: 'Midnight City · 午夜都市',
    soundName: 'Neon Dreams',
    tracks: [
      {
        id: 'city',
        label: '都市配乐',
        src: `${audioBase}midnight-city.mp3`,
        gain: 0.36,
        entrySeconds: 27,
        eq: [
          { type: 'lowshelf', frequency: 145, gain: 1.5 },
          { type: 'peaking', frequency: 320, gain: 0.8, q: 0.9 },
        ],
      },
      rain,
      wind,
    ],
  },
  'arctic-cabin': {
    pageId: 'arctic-cabin',
    label: 'Arctic Cabin · 极地木屋',
    soundName: 'Gentle Fireplace',
    tracks: [
      {
        id: 'fireplace',
        label: '壁炉',
        src: `${audioBase}gentle-fireplace.m4a`,
        gain: 3.375,
        eq: [
          { type: 'highshelf', frequency: 3200, gain: -2 },
          { type: 'peaking', frequency: 145, gain: -1, q: 0.85 },
        ],
        peakLimit: -17,
      },
      wind,
    ],
  },
  'quiet-forest': {
    pageId: 'quiet-forest',
    label: 'Quiet Forest · 静谧森林',
    soundName: 'Rain & Stream',
    tracks: [
      { id: 'stream', label: '溪流', src: `${audioBase}forest-stream.mp3`, gain: 0.42 },
      rain,
      wind,
    ],
  },
}

export function getAudioPage(pageId: string | null | undefined): AudioPageConfig | null {
  if (!pageId || !Object.hasOwn(audioPages, pageId)) return null
  return audioPages[pageId as AudioPageId]
}
