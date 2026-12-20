/*
  Falling rain, shared by Midnight City and Quiet Forest. Each scene brings its own layers and
  color. Why positions come from distances travelled and not from the clock: ./atmosphere.ts
*/

import type { SceneSettings } from '../../types/scene'
import { gust, hash, makeCanvas, placeFalling, presence } from './atmosphere'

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
    layer.length * 1.6,
  )
}

function makeStreak() {
  const { canvas, context } = makeCanvas(8, 128)
  const along = context.createLinearGradient(0, 0, 0, 128)
  along.addColorStop(0, 'rgba(206, 222, 242, 0)')
  along.addColorStop(0.75, 'rgba(206, 222, 242, 0.75)')
  along.addColorStop(1, 'rgba(226, 238, 252, 0.25)')
  context.fillStyle = along
  context.fillRect(0, 0, 8, 128)
  context.globalCompositeOperation = 'destination-in'
  const across = context.createLinearGradient(0, 0, 8, 0)
  across.addColorStop(0, 'rgba(0, 0, 0, 0)')
  across.addColorStop(0.5, 'rgba(0, 0, 0, 1)')
  across.addColorStop(1, 'rgba(0, 0, 0, 0)')
  context.fillStyle = across
  context.fillRect(0, 0, 8, 128)
  return canvas
}

/** Unit vector of the rain's motion, shared by every drop. */
function heading({ phase, settings }: RainView) {
  const lean =
    (settings.windIntensity * gust(phase.time) * MAX_LEAN) / fallRate(settings.rainIntensity)
  const size = Math.hypot(lean, 1)
  return { x: lean / size, y: 1 / size }
}

/** The last layer is the one closest to the viewer. */
export function createRainfall(layers: readonly RainLayer[], color: string) {
  const streak = makeStreak()
  const layerCount = (index: number, area: number) => Math.round(layers[index].count * area)

  return {
    drawFar(context: CanvasRenderingContext2D, index: number, view: RainView) {
      const { rainIntensity, lightIntensity } = view.settings
      const layer = layers[index]
      const count = layerCount(index, view.area)
      const way = heading(view)
      const reach = layer.length * (0.6 + 0.75 * rainIntensity)
      const base = layer.alpha * (0.7 + 0.5 * rainIntensity) * (0.8 + 0.45 * lightIntensity)
      context.lineWidth = layer.width
      context.strokeStyle = color
      // One stroke per drop. A single path holding them all looks the same but takes the browser
      // several times longer, because it has to work out the whole screen at once.
      for (let tone = 0; tone < 3; tone++) {
        context.globalAlpha = base * (0.6 + 0.4 * tone)
        for (let i = tone; i < count; i += 3) {
          const seen = presence(i, count, rainIntensity)
          if (seen === 0) break
          const drop = dropAt(layers, index, i, view.phase, view.width, view.height)
          const length = reach * (0.7 + 0.6 * hash(i, 75 + index)) * seen
          context.beginPath()
          context.moveTo(drop.x - way.x * length, drop.y - way.y * length)
          context.lineTo(drop.x, drop.y)
          context.stroke()
        }
      }
      context.globalAlpha = 1
    },

    drawNear(context: CanvasRenderingContext2D, view: RainView) {
      const index = layers.length - 1
      const layer = layers[index]
      const count = layerCount(index, view.area)
      const way = heading(view)
      for (let i = 0; i < count; i++) {
        const seen = presence(i, count, view.settings.rainIntensity)
        if (seen === 0) break
        const drop = dropAt(layers, index, i, view.phase, view.width, view.height)
        const length = layer.length * (0.6 + 0.6 * hash(i, 79))
        context.save()
        context.globalAlpha = layer.alpha * seen * (0.55 + 0.45 * hash(i, 80))
        context.translate(drop.x, drop.y)
        context.rotate(-Math.atan2(way.x, way.y))
        context.drawImage(streak, -layer.width / 2, -length, layer.width, length)
        context.restore()
      }
    },
  }
}
