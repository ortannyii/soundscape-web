import type { ScenePreset } from '../../types/scene'

/** One character or word of a title. Places and sizes are in em of the title. */
export interface TitlePart {
  readonly text: string
  readonly word: boolean
  readonly x: number
  /** The top of a character's square, or the baseline of a word. */
  readonly y: number
  readonly size: number
}

export interface TitleLayout {
  readonly width: number
  readonly height: number
  readonly parts: readonly TitlePart[]
}

type Place = readonly [x: number, y: number, size: number]

interface Arrangement {
  readonly width: number
  readonly height: number
  readonly characters: readonly Place[]
  readonly words: readonly Place[]
}

/*
  Each title rises and falls in its own way: the city like a skyline, the cabin like snow coming
  to rest, the forest like the valley its stream runs through. The English words fill the space
  this leaves, so the two languages hold together as one shape.
*/
const wide: Readonly<Record<string, Arrangement>> = {
  'midnight-city': {
    width: 4.6,
    height: 1.5,
    characters: [
      [0, 0.32, 1],
      [1.2, 0, 1],
      [2.4, 0, 1],
      [3.6, 0.32, 1],
    ],
    words: [
      [1.21, 1.37, 0.445],
      [2.78, 1.37, 0.445],
    ],
  },
  'arctic-cabin': {
    width: 4.6,
    height: 1.72,
    characters: [
      [0, 0, 1],
      [1.2, 0.2, 1],
      [2.4, 0.4, 1],
      [3.6, 0.6, 1],
    ],
    words: [
      [0.06, 1.63, 0.5],
      [3.5, 0.43, 0.5],
    ],
  },
  'quiet-forest': {
    width: 4.6,
    height: 1.55,
    characters: [
      [0, 0, 1],
      [1.2, 0.28, 1],
      [2.4, 0.28, 1],
      [3.6, 0, 1],
    ],
    words: [
      [0.07, 1.44, 0.5],
      [3.5, 1.44, 0.5],
    ],
  },
}

/** For upright screens: two columns, one hanging lower than the other. */
const tall: Readonly<Record<string, Arrangement>> = {
  'midnight-city': {
    width: 2.5,
    height: 2.7,
    characters: [
      [0, 0.12, 1],
      [0, 1.18, 1],
      [1.18, 0.54, 1],
      [1.18, 1.6, 1],
    ],
    words: [
      [1.08, 0.36, 0.43],
      [0.1, 2.58, 0.43],
    ],
  },
  'arctic-cabin': {
    width: 2.3,
    height: 2.7,
    characters: [
      [0, 0, 1],
      [0, 1.06, 1],
      [1.18, 0.58, 1],
      [1.18, 1.64, 1],
    ],
    words: [
      [1.12, 0.42, 0.46],
      [0.02, 2.54, 0.46],
    ],
  },
  'quiet-forest': {
    width: 2.3,
    height: 2.65,
    characters: [
      [0, 0.52, 1],
      [0, 1.58, 1],
      [1.18, 0, 1],
      [1.18, 1.06, 1],
    ],
    words: [
      [0.02, 0.4, 0.46],
      [1.16, 2.52, 0.46],
    ],
  },
}

/** For a scene added without an arrangement of its own: a gentle zigzag, the English below. */
function zigzag(characters: number, words: number): Arrangement {
  return {
    width: characters * 1.15,
    height: 1.75,
    characters: Array.from({ length: characters }, (_, i) => [i * 1.15, i % 2 ? 0 : 0.2, 1]),
    words: Array.from({ length: words }, (_, i) => [0.1 + i * 1.6, 1.62, 0.44]),
  }
}

export function layoutTitle(scene: ScenePreset, upright: boolean): TitleLayout {
  const characters = [...scene.title]
  const words = scene.englishTitle.split(' ')
  const known = (upright ? tall : wide)[scene.id]
  const fits = known?.characters.length === characters.length && known.words.length === words.length
  const { width, height, ...places } = fits ? known : zigzag(characters.length, words.length)
  const part = (word: boolean) => (text: string, i: number) => {
    const [x, y, size] = (word ? places.words : places.characters)[i]
    return { text, word, x, y, size }
  }
  return { width, height, parts: [...characters.map(part(false)), ...words.map(part(true))] }
}
