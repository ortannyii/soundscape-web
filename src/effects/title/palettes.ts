import type { ScenePreset } from '../../types/scene'

/** How the dust of a title moves. Speeds are for a title of 190 px and scale with it. */
interface Matter {
  /** Where it ends up falling (or rising, below zero), in px/s. */
  readonly fall: number
  /** How quickly it takes on the speed of the air. */
  readonly drag: number
  readonly swirl: number
  /** Stretches a grain along its way, like a drop caught by light. */
  readonly streak: number
  readonly twinkle: number
  readonly life: readonly [number, number]
}

export interface TitlePalette {
  /** Characters fade from the first colour to the second. */
  readonly ink: readonly [string, string]
  readonly word: string
  /** Fresh ink, and the glow around it. */
  readonly hot: string
  readonly glow: string
  readonly dust: readonly string[]
  /** Where in the picture the light comes from, as fractions of the stage. */
  readonly source: readonly [number, number]
  readonly matter: Matter
}

/** Colours are "r, g, b". Each title is made of what its scene is made of. */
export const titlePalettes: Readonly<Record<ScenePreset['visualConfig']['effect'], TitlePalette>> =
  {
    // Neon caught in rain.
    rain: {
      ink: ['250, 247, 255', '176, 154, 236'],
      word: '217, 200, 255',
      hot: '255, 252, 255',
      glow: '150, 98, 255',
      dust: ['202, 172, 255', '255, 152, 216', '138, 216, 255'],
      source: [0.755, 0.1],
      matter: { fall: 290, drag: 1.5, swirl: 92, streak: 0.045, twinkle: 0.2, life: [0.8, 1.6] },
    },
    // Embers and snow.
    snow: {
      ink: ['252, 253, 255', '158, 188, 232'],
      word: '247, 206, 154',
      hot: '255, 246, 226',
      glow: '255, 146, 56',
      dust: ['255, 190, 110', '228, 240, 255', '255, 224, 172'],
      source: [0.68, 0.6],
      matter: { fall: 26, drag: 2, swirl: 118, streak: 0.012, twinkle: 0.3, life: [1.5, 2.9] },
    },
    // Fireflies and pollen.
    forest: {
      ink: ['252, 255, 243', '150, 198, 130'],
      word: '221, 241, 188',
      hot: '253, 255, 226',
      glow: '160, 230, 76',
      dust: ['224, 255, 138', '255, 238, 156', '156, 238, 172'],
      source: [0.33, 0.1],
      matter: { fall: -26, drag: 2.2, swirl: 124, streak: 0.012, twinkle: 0.7, life: [1.5, 3.1] },
    },
  }
