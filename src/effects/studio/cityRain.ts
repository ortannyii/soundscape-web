/*
  Midnight City: rain outside a window, driven live by the studio's three settings.

    rainIntensity   how many streaks, how many beads and running drops on the glass
    windIntensity   how far the rain leans
    lightIntensity  the city's lights and the warm lamp reflected in the glass

  Why positions come from distances travelled and not from the clock: ./atmosphere.ts
  The falling streaks themselves: ./rainfall.ts
*/

import type { SceneSettings } from '../../types/scene'
import {
  areaScale,
  blurred,
  canvasScale,
  clamp,
  coverBox,
  filterCover,
  followSettings,
  hash,
  makeCanvas,
  presence,
  type StudioScene,
} from './atmosphere'
import { advanceRain, createRainfall, type RainLayer, type RainPhase } from './rainfall'

export interface CityPhase extends RainPhase {
  /** How far the drops on the glass have run. */
  glass: number
}

export const layers: readonly RainLayer[] = [
  { count: 1000, speed: 640, length: 22, width: 0.8, alpha: 0.42 },
  { count: 440, speed: 1020, length: 46, width: 1.1, alpha: 0.55 },
  { count: 110, speed: 1560, length: 104, width: 2.2, alpha: 0.42 },
]

/** Where an upright phone screen looks, from 0 (left) to 1 (right). */
export const FOCUS = 0.74
/** The glass wets and dries more slowly than the rain outside changes. */
const WET_SECONDS = 1.6
const BEADS = 720
const RUNNERS = 18
/** Beads are painted once, each in its own cell, at this many pixels per CSS pixel. */
const BEAD_SCALE = 1.5
const CELL = 24
const ATLAS_COLUMNS = 30

export function advancePhase(phase: CityPhase, settings: SceneSettings, dt: number) {
  advanceRain(phase, settings, dt)
  phase.glass += (0.2 + settings.rainIntensity) * dt
}

/** The bright parts of the cover on their own, so light can be added to windows and not to sky. */
function extractLamps(cover: HTMLImageElement) {
  return filterCover(cover, (data, i) => {
    const peak = Math.max(data[i], data[i + 1], data[i + 2]) / 255
    const keep = clamp((peak - 0.34) / 0.4)
    data[i + 3] = 255 * keep * keep * (3 - 2 * keep)
  })
}

/** `cover` must already be loaded. */
export function createCityRain(cover: HTMLImageElement, initial: SceneSettings): StudioScene {
  const settings = followSettings(initial, WET_SECONDS)
  const { current, slow } = settings
  const phase: CityPhase = { fall: 0, wind: 0, glass: 0, time: 0 }
  const lamps = extractLamps(cover)
  const bloom = blurred(lamps, 800, 4)
  const rainfall = createRainfall(layers, '188, 208, 234')
  const atlas = makeCanvas(
    CELL * ATLAS_COLUMNS,
    CELL * Math.ceil((BEADS + RUNNERS) / ATLAS_COLUMNS),
  )
  let still = false
  let width = 0
  let height = 0
  let area = 1
  let plate = makeCanvas(1, 1)
  let softPlate = makeCanvas(1, 1)
  let platedFor = ''
  let beadsLight = -1

  /** The city at the current light, seen through glass that is as wet as it is now. */
  function composePlate() {
    const light = current.lightIntensity
    const wetness = slow.rainIntensity
    const key = `${light.toFixed(3)}/${wetness.toFixed(3)}`
    if (key === platedFor) return
    platedFor = key

    const { canvas, context } = plate
    const { x, y, w, h } = coverBox(cover, canvas.width, canvas.height, FOCUS)

    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
    context.drawImage(cover, x, y, w, h)
    context.fillStyle = `rgba(4, 8, 17, ${0.74 * (1 - light) ** 2.2})`
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'lighter'
    context.globalAlpha = 0.5 * light ** 1.4
    context.drawImage(lamps, x, y, w, h)
    context.globalAlpha = 0.95 * light
    context.drawImage(bloom, x, y, w, h)

    const lamp = context.createRadialGradient(
      canvas.width * 0.08,
      canvas.height * 1.04,
      0,
      canvas.width * 0.08,
      canvas.height * 1.04,
      Math.max(canvas.width, canvas.height) * 0.5,
    )
    lamp.addColorStop(0, 'rgba(233, 189, 136, 0.42)')
    lamp.addColorStop(0.35, 'rgba(233, 169, 110, 0.15)')
    lamp.addColorStop(1, 'rgba(233, 169, 110, 0)')
    context.globalAlpha = light ** 1.2
    context.fillStyle = lamp
    context.fillRect(0, 0, canvas.width, canvas.height)

    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
    softPlate.context.drawImage(canvas, 0, 0, softPlate.canvas.width, softPlate.canvas.height)
    context.globalAlpha = 0.5 * wetness
    context.drawImage(softPlate.canvas, 0, 0, canvas.width, canvas.height)
    // Heavy rain hangs in the air and takes the contrast out of the distance.
    context.globalAlpha = 0.17 * wetness ** 2.5 * (0.5 + 0.5 * light)
    context.fillStyle = 'rgb(104, 122, 160)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalAlpha = 1

    if (Math.abs(light - beadsLight) > 0.03) {
      beadsLight = light
      bakeBeads()
    }
  }

  function beadAt(index: number) {
    const size = hash(index, 73)
    return {
      x: hash(index, 71) * width,
      y: hash(index, 72) * height,
      r: 0.9 + 2.9 * size ** 2.4 + (size > 0.94 ? 2.2 : 0),
    }
  }

  const runnerRadius = (index: number) => 2.9 + 2.3 * hash(index, 85)

  /** A bead is a tiny lens: it shows the scene behind it upside down, darker towards its top. */
  function bakeBeads() {
    const { canvas, context } = atlas
    context.clearRect(0, 0, canvas.width, canvas.height)
    const view = softPlate.canvas
    const viewWidth = view.width * 0.3
    const viewHeight = view.height * 0.5
    for (let i = 0; i < BEADS + RUNNERS; i++) {
      const u = hash(i, 71)
      const v = i < BEADS ? hash(i, 72) : 0.55
      const r = (i < BEADS ? beadAt(i).r : runnerRadius(i - BEADS)) * BEAD_SCALE
      const sx = clamp(u - 0.15) * (view.width - viewWidth)
      const sy = clamp(v * 0.5 + 0.35) * (view.height - viewHeight)
      context.save()
      context.translate(
        ((i % ATLAS_COLUMNS) + 0.5) * CELL,
        (Math.floor(i / ATLAS_COLUMNS) + 0.5) * CELL,
      )
      context.beginPath()
      context.ellipse(0, 0, r * (0.82 + 0.16 * hash(i, 74)), r, 0, 0, Math.PI * 2)
      context.clip()
      context.save()
      context.scale(-1, -1)
      context.drawImage(view, sx, sy, viewWidth, viewHeight, -r, -r, r * 2, r * 2)
      context.globalCompositeOperation = 'lighter'
      context.globalAlpha = 0.9
      context.drawImage(view, sx, sy, viewWidth, viewHeight, -r, -r, r * 2, r * 2)
      context.restore()

      const shade = context.createLinearGradient(0, -r, 0, r)
      shade.addColorStop(0, 'rgba(8, 10, 26, 0.4)')
      shade.addColorStop(0.45, 'rgba(8, 10, 26, 0)')
      shade.addColorStop(1, 'rgba(206, 214, 255, 0.3)')
      context.fillStyle = shade
      context.fillRect(-r, -r, r * 2, r * 2)
      const shine = context.createRadialGradient(
        -r * 0.28,
        -r * 0.42,
        0,
        -r * 0.28,
        -r * 0.42,
        r * 0.4,
      )
      shine.addColorStop(0, 'rgba(236, 244, 255, 0.9)')
      shine.addColorStop(1, 'rgba(236, 244, 255, 0)')
      context.fillStyle = shine
      context.fillRect(-r, -r, r * 2, r * 2)
      context.restore()
    }
  }

  /** `size` is relative to how large the bead was painted. */
  function drawBead(
    context: CanvasRenderingContext2D,
    cell: number,
    x: number,
    y: number,
    size: number,
    stretch: number,
    alpha: number,
  ) {
    const w = (CELL / BEAD_SCALE) * size
    const h = w * stretch
    context.globalAlpha = alpha
    context.drawImage(
      atlas.canvas,
      (cell % ATLAS_COLUMNS) * CELL,
      Math.floor(cell / ATLAS_COLUMNS) * CELL,
      CELL,
      CELL,
      x - w / 2,
      y - h / 2,
      w,
      h,
    )
  }

  function drawBeads(context: CanvasRenderingContext2D) {
    const count = Math.round(BEADS * Math.min(1, area))
    for (let i = 0; i < count; i++) {
      const seen = presence(i, count, slow.rainIntensity, 0.08)
      if (seen === 0) break
      const { x, y } = beadAt(i)
      drawBead(context, i, x, y, 0.5 + 0.5 * seen, 1.08, 0.85 * seen)
    }
    context.globalAlpha = 1
  }

  /** Drops that gather and run down the pane, sticking and slipping, leaving small beads behind. */
  function drawRunners(context: CanvasRenderingContext2D) {
    const count = Math.max(6, Math.round(RUNNERS * Math.min(1, area)))
    for (let i = 0; i < count; i++) {
      const seen = presence(i, count, current.rainIntensity, 0.12)
      if (seen === 0) break
      const trail = 150 + 170 * hash(i, 81)
      const span = height + trail + 40
      const travelled = hash(i, 82) * span + phase.glass * (55 + 95 * hash(i, 83))
      const life = Math.floor(travelled / span)
      const path = travelled - life * span
      const slip = hash(i, 84) * 6.28
      // The slope of the sine stays under 1, so a drop can pause but never climbs.
      const y = path + 19 * Math.sin(path / 21 + slip) - 20
      const radius = runnerRadius(i)
      const column = hash(i * 131 + 7, life) * width
      const xAt = (at: number) =>
        column + 5 * Math.sin(at / 47 + slip) + 2.4 * Math.sin(at / 17 + slip * 2)

      // The wet track: one shape, as wide as the drop at its head and fading to nothing.
      const wet = context.createLinearGradient(0, y - trail, 0, y)
      wet.addColorStop(0, 'rgba(188, 208, 236, 0)')
      wet.addColorStop(0.6, 'rgba(188, 208, 236, 0.06)')
      wet.addColorStop(1, 'rgba(196, 214, 240, 0.17)')
      context.globalAlpha = seen
      context.fillStyle = wet
      context.beginPath()
      for (let part = 0; part <= 24; part++) {
        const at = y - trail + (trail * part) / 24
        context.lineTo(xAt(at) - radius * 0.5 * Math.sqrt(part / 24), at)
      }
      for (let part = 24; part >= 0; part--) {
        const at = y - trail + (trail * part) / 24
        context.lineTo(xAt(at) + radius * 0.5 * Math.sqrt(part / 24), at)
      }
      context.fill()
      for (let step = Math.floor((y - 12) / 19); step * 19 > y - trail; step--) {
        const at = step * 19 + 9 * hash(i * 977 + life, step)
        const left = 1 - (y - at) / trail
        if (left <= 0 || at > y - 8) continue
        const r = (0.7 + 1.5 * hash(i * 977 + life, step + 5000)) * (0.4 + 0.6 * left)
        drawBead(context, BEADS + i, xAt(at), at, r / radius, 1.1, 0.8 * seen * left)
      }
      drawBead(context, BEADS + i, xAt(y), y, 1, 1.3, 0.95 * seen)
    }
    context.globalAlpha = 1
  }

  return {
    setSettings: settings.set,

    setReducedMotion(reduced) {
      still = reduced
    },

    resize(nextWidth, nextHeight) {
      if (nextWidth < 1 || nextHeight < 1) return
      width = nextWidth
      height = nextHeight
      area = areaScale(width, height)
      const scale = canvasScale(width, height)
      plate = makeCanvas(width * scale, height * scale)
      softPlate = makeCanvas(width / 5, height / 5)
      platedFor = ''
      beadsLight = -1
    },

    render(back, front, { dt }) {
      if (!width || !height) return
      if (still) settings.jump()
      else {
        settings.step(dt)
        advancePhase(phase, current, dt)
      }
      const view = { width, height, area, phase, settings: current }
      composePlate()
      back.globalCompositeOperation = 'source-over'
      back.globalAlpha = 1
      back.drawImage(plate.canvas, 0, 0, width, height)
      back.globalCompositeOperation = 'lighter'
      rainfall.draw(back, 0, view)
      rainfall.draw(back, 1, view)
      back.globalCompositeOperation = 'source-over'
      // The drops show the city upside down, so they lie with it: light laid over one colours both.
      drawBeads(back)
      drawRunners(back)
      rainfall.draw(front, 2, view)
    },
  }
}
