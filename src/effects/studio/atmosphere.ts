/*
  What every scene shares: following the studio's settings smoothly, placing falling things,
  and a few canvas helpers.

  Positions come from the distance already travelled, never from "speed x time". When a slider
  changes a speed, "speed x time" recomputes the whole past with the new value and everything
  jumps; a running distance only changes what happens next.

  Random values are hashed from an item's index, so the same settings and the same distances
  always give the same picture.
*/

import type { SceneSettings } from '../../types/scene'

/** A studio scene. It is also an AtmosphereSystem, so SceneEnvironment.vue could run it too. */
export interface StudioScene {
  resize(width: number, height: number): void
  /** Moves on by `frame.dt` seconds and draws. `front` must have been cleared. */
  render(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    frame: { dt: number },
  ): void
  /** Eases to the new settings. A new scene starts at the settings it is created with. */
  setSettings(next: SceneSettings): void
  /** For prefers-reduced-motion: nothing moves, but settings still change the picture. */
  setReducedMotion(reduced: boolean): void
}

const settingKeys = ['rainIntensity', 'windIntensity', 'lightIntensity'] as const
/** Seconds for a setting to cover most of the way to its new value. */
const EASE_SECONDS = 0.22

export const clamp = (value: number) => Math.min(1, Math.max(0, value))
export const smooth = (value: number) => value * value * (3 - 2 * value)
export const mod = (value: number, span: number) => value - Math.floor(value / span) * span

/** A fixed random number in [0, 1) for a pair of integers. */
export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x3c6ef372, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** The wind is never quite steady. */
export const gust = (time: number) => 1 + 0.2 * Math.sin(time * 0.37) + 0.1 * Math.sin(time * 1.13)

export function easeSettings(current: SceneSettings, target: SceneSettings, dt: number) {
  const step = 1 - Math.exp(-dt / EASE_SECONDS)
  for (const key of settingKeys) {
    const gap = target[key] - current[key]
    current[key] = Math.abs(gap) < 0.0005 ? target[key] : current[key] + gap * step
  }
}

/**
 * Follows the sliders. `current` catches up at once; `slow` trails behind it, for what has
 * inertia: glass drying, haze clearing, a column of smoke leaning over.
 */
export function followSettings(initial: SceneSettings, slowSeconds: number) {
  const target = { ...initial }
  const current = { ...initial }
  const slow = { ...initial }
  const set = (next: SceneSettings) => {
    for (const key of settingKeys) target[key] = clamp(next[key])
  }
  const jump = () => {
    Object.assign(current, target)
    Object.assign(slow, target)
  }
  set(initial)
  jump()
  return {
    current: current as Readonly<SceneSettings>,
    slow: slow as Readonly<SceneSettings>,
    jump,
    set,
    step(dt: number) {
      easeSettings(current, target, dt)
      const step = 1 - Math.exp(-dt / slowSeconds)
      for (const key of settingKeys) {
        const gap = current[key] - slow[key]
        slow[key] = Math.abs(gap) < 0.001 ? current[key] : slow[key] + gap * step
      }
    },
  }
}

/** How visible item `index` of `count` is. Raising the level adds items and never moves one. */
export function presence(index: number, count: number, level: number, soft = 0.05): number {
  return clamp((level * (1 + soft) - index / count) / soft)
}

/**
 * Where a falling thing is after falling `fallen` px and being blown `blown` px. It leaves at
 * the bottom and comes back at the top in a new column; `life` counts how often.
 */
export function placeFalling(
  seed: number,
  fallen: number,
  blown: number,
  width: number,
  height: number,
  marginX: number,
  marginY: number,
) {
  const spanY = height + marginY * 2
  const spanX = width + marginX * 2
  const travelled = hash(seed, -2) * spanY + fallen
  const life = Math.floor(travelled / spanY)
  return {
    x: mod(hash(seed, life) * spanX + blown, spanX) - marginX,
    y: travelled - life * spanY - marginY,
    life,
  }
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

/** A round spot that is solid up to `hold` (0 to 1) and fades out to its edge. */
export function makeGlow(core: string, edge: string, hold: number) {
  const size = 48
  const { canvas, context } = makeCanvas(size, size)
  const half = size / 2
  const fill = context.createRadialGradient(half, half, 0, half, half, half)
  fill.addColorStop(0, `rgba(${core}, 1)`)
  fill.addColorStop(hold, `rgba(${core}, 0.82)`)
  fill.addColorStop(1, `rgba(${edge}, 0)`)
  context.fillStyle = fill
  context.fillRect(0, 0, size, size)
  return canvas
}

/** A soft, uneven cloud: overlapping blobs that all fade out before the edge. */
export function makePuff(width: number, height: number, color: string, seed: number) {
  const { canvas, context } = makeCanvas(width, height)
  context.scale(1, height / width)
  for (let i = 0; i < 22; i++) {
    const angle = hash(seed, i) * 6.28
    const reach = Math.sqrt(hash(seed, i + 100)) * width * 0.27
    const x = width / 2 + Math.cos(angle) * reach
    const y = width / 2 + Math.sin(angle) * reach
    const r = width * (0.1 + 0.12 * hash(seed, i + 200))
    const blob = context.createRadialGradient(x, y, 0, x, y, r)
    blob.addColorStop(0, `rgba(${color}, 0.2)`)
    blob.addColorStop(0.5, `rgba(${color}, 0.1)`)
    blob.addColorStop(1, `rgba(${color}, 0)`)
    context.fillStyle = blob
    context.fillRect(0, 0, width, width)
  }
  return canvas
}

/** Sharpness for the screen, held down on large ones. 1920 x 1080 is drawn pixel for pixel. */
export function canvasScale(width: number, height: number) {
  return Math.min(1.5, Math.sqrt(2_080_000 / (width * height)))
}

/** Compared with a 1440 x 900 screen, so phones get fewer particles. */
export function areaScale(width: number, height: number) {
  return Math.min(1.3, Math.max(0.32, (width * height) / 1_296_000))
}

/** Like `object-fit: cover`. On upright screens `focus` picks the part that stays in view. */
export function coverBox(cover: HTMLImageElement, width: number, height: number, focus: number) {
  const scale = Math.max(width / cover.naturalWidth, height / cover.naturalHeight)
  const w = cover.naturalWidth * scale
  const h = cover.naturalHeight * scale
  return { x: (width - w) * (width < height ? focus : 0.5), y: (height - h) / 2, w, h }
}

/** A copy of the cover, `width` px wide, with every pixel passed through `change`. */
export function filterCover(
  cover: HTMLImageElement,
  change: (data: Uint8ClampedArray, i: number, u: number, v: number) => void,
  width = 800,
) {
  const { canvas, context } = makeCanvas(width, (width * cover.naturalHeight) / cover.naturalWidth)
  context.drawImage(cover, 0, 0, canvas.width, canvas.height)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  const { data, width: columns, height: rows } = pixels
  for (let y = 0, i = 0; y < rows; y++)
    for (let x = 0; x < columns; x++, i += 4) change(data, i, x / columns, y / rows)
  context.putImageData(pixels, 0, 0)
  return canvas
}

/** Blurs by shrinking and enlarging, because Safari has no canvas `filter`. */
export function blurred(source: HTMLCanvasElement, width: number, steps: number) {
  let current = source
  const ratio = source.height / source.width
  for (let i = 0; i < steps; i++) {
    const next = makeCanvas(current.width / 2, current.height / 2)
    next.context.drawImage(current, 0, 0, next.canvas.width, next.canvas.height)
    current = next.canvas
  }
  while (current.width * 2 <= width) {
    const next = makeCanvas(current.width * 2, current.width * 2 * ratio)
    next.context.drawImage(current, 0, 0, next.canvas.width, next.canvas.height)
    current = next.canvas
  }
  return current
}
