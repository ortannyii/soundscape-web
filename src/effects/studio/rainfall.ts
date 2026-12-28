/*
  Falling rain, shared by Midnight City and Quiet Forest. Each scene brings its own layers and
  color. Why positions come from distances travelled and not from the clock: ./atmosphere.ts
*/

import type { SceneSettings } from '../../types/scene'
import { clamp, gust, hash, makeCanvas, placeFalling, presence } from './atmosphere'

/** Distance travelled so far, in seconds at nominal speed. */
export interface RainPhase {
  fall: number
  wind: number
  time: number
}

export interface RainLayer {
  count: number
  /** Nominal fall speed, px per second. */
  speed: number
  length: number
  width: number
  /** Of a bright drop, at the brightest part of its streak. */
  alpha: number
}

/** What a frame of rain depends on. `area` scales the counts: see `areaScale`. */
export interface RainView {
  width: number
  height: number
  area: number
  phase: RainPhase
  settings: Readonly<SceneSettings>
}

/** Sideways speed over fall speed at full wind: about 40 degrees. */
const MAX_LEAN = 0.85
const RAIN_MARGIN_X = 170

export const fallRate = (rain: number) => 0.82 + 0.36 * rain

export function advanceRain(phase: RainPhase, settings: SceneSettings, dt: number) {
  phase.time += dt
  phase.fall += fallRate(settings.rainIntensity) * dt
  phase.wind += settings.windIntensity * gust(phase.time) * dt
}

export function dropAt(
  layers: readonly RainLayer[],
  layerIndex: number,
  index: number,
  phase: RainPhase,
  width: number,
  height: number,
) {
  const layer = layers[layerIndex]
  const seed = layerIndex * 10007 + index
  const speed = layer.speed * (0.82 + 0.36 * hash(seed, -1))
  return placeFalling(
    seed,
    phase.fall * speed,
    phase.wind * MAX_LEAN * speed,
    width,
    height,
    RAIN_MARGIN_X,
    // The longest streak is a little shorter than this, so none is cut off as it starts over.
    layer.length * 2,
  )
}

/**
 * A streak of rain, tail at the top: it fades in along its length and is brightest just above
 * the drop itself. The empty columns on both sides keep its edges soft at any angle.
 */
function makeStreak(color: string) {
  const { canvas, context } = makeCanvas(3, 64)
  const along = context.createLinearGradient(0, 0, 0, 64)
  along.addColorStop(0, `rgba(${color}, 0)`)
  along.addColorStop(0.5, `rgba(${color}, 0.36)`)
  along.addColorStop(0.9, `rgba(${color}, 1)`)
  along.addColorStop(1, `rgba(${color}, 0)`)
  context.fillStyle = along
  context.fillRect(1, 0, 1, 64)
  return canvas
}

/** Unit vector of the rain's motion, shared by every drop. */
function heading({ phase, settings }: RainView) {
  const lean =
    (settings.windIntensity * gust(phase.time) * MAX_LEAN) / fallRate(settings.rainIntensity)
  const size = Math.hypot(lean, 1)
  return { x: lean / size, y: 1 / size }
}

/** `color` is "red, green, blue". */
export function createRainfall(layers: readonly RainLayer[], color: string) {
  const streak = makeStreak(color)

  return {
    draw(context: CanvasRenderingContext2D, index: number, view: RainView) {
      const { rainIntensity, lightIntensity } = view.settings
      const layer = layers[index]
      const count = Math.round(layer.count * view.area)
      const way = heading(view)
      const reach = layer.length * (0.6 + 0.75 * rainIntensity)
      const base = layer.alpha * (0.7 + 0.5 * rainIntensity) * (0.8 + 0.45 * lightIntensity)
      const across = layer.width * 3
      context.save()
      // All drops fall the same way, so the canvas is turned once instead of once per drop.
      context.transform(way.y, -way.x, way.x, way.y, 0, 0)
      for (let i = 0; i < count; i++) {
        const seen = presence(i, count, rainIntensity)
        if (seen === 0) break
        const { x, y } = dropAt(layers, index, i, view.phase, view.width, view.height)
        const length = reach * (0.55 + 0.9 * hash(i, 75 + index))
        context.globalAlpha = clamp(base * seen * (0.35 + 0.65 * hash(i, 85 + index)))
        context.drawImage(
          streak,
          x * way.y - y * way.x - across / 2,
          x * way.x + y * way.y - length,
          across,
          length,
        )
      }
      context.restore()
    },
  }
}
