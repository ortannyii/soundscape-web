/*
  Quiet Forest: a stream in the morning woods, driven live by the studio's three settings.

    rainIntensity   rain, rings on the stream, thicker mist; the clouds also hide the sun
    windIntensity   falling leaves, how fast the mist drifts, how restless the sunbeams are
    lightIntensity  the sun: beams between the trunks, dust in them, glints on the water

  The stream flows at every setting. Its bright streaks are cut out of the cover and slide along
  the current: two copies, half a cycle apart, each fading out before it starts over.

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
  makeGlow,
  makePuff,
  mod,
  placeFalling,
  presence,
  smooth,
  type StudioScene,
} from './atmosphere'
import { advanceRain, createRainfall, type RainLayer, type RainPhase } from './rainfall'

export interface ForestPhase extends RainPhase {
  leaves: number
  mist: number
  stream: number
  /** The canopy moving in the wind, which lets more or less sun through. */
  canopy: number
}

export const rainLayers: readonly RainLayer[] = [
  { count: 1100, speed: 600, length: 15, width: 0.9, alpha: 0.26 },
  { count: 520, speed: 960, length: 32, width: 1.1, alpha: 0.3 },
  { count: 120, speed: 1450, length: 92, width: 2.4, alpha: 0.4 },
]

export interface LeafLayer {
  count: number
  fall: number
  /** Sideways speed at full wind, px per second. */
  blow: number
  size: readonly [number, number]
  swing: number
}

export const leafLayers: readonly LeafLayer[] = [
  { count: 60, fall: 34, blow: 170, size: [3, 6], swing: 12 },
  { count: 34, fall: 58, blow: 330, size: [7, 12], swing: 24 },
  { count: 9, fall: 105, blow: 620, size: [20, 34], swing: 40 },
]

const LEAF_MARGIN = 90
/** Clouds and mist come and go more slowly than the rain itself. */
const SLOW_SECONDS = 1.8
/** Where an upright phone screen looks: the stream and the sunbeams. */
export const FOCUS = 0.36
const MOTES = 220
const GLINTS = 90
const RINGS = 130
const PUFFS = 16
const LEAF_CELL = 64
const RING_CELL = 72

/** All the sunbeams in the cover lead back to this point, outside the picture. */
const sun = { u: 0.154, v: -0.465 }
/** Slope (sideways over down, in cover pixels), width, strength, where it ends, and its group. */
const beams = [
  [0.4, 0.022, 0.6, 0.44, 0],
  [0.49, 0.03, 1, 0.5, 1],
  [0.575, 0.028, 0.9, 0.5, 2],
  [0.68, 0.024, 0.5, 0.5, 0],
  [0.78, 0.026, 0.6, 0.5, 3],
  [0.89, 0.036, 0.85, 0.5, 1],
  [1.05, 0.026, 0.45, 0.52, 2],
  [1.2, 0.032, 0.35, 0.5, 3],
] as const
const BEAM_GROUPS = 4

/** Stretches of the stream: center, half size, and how far it flows in a cycle, in cover pixels. */
const stretches = [
  [888, 428, 80, 22, -16, 3],
  [745, 452, 105, 26, -24, 6],
  [628, 466, 46, 24, -8, 12],
  [560, 492, 110, 26, -30, 5],
  [380, 512, 130, 32, -32, 9],
  [352, 556, 86, 42, -14, 24],
  [455, 612, 110, 42, -32, 8],
  [280, 618, 140, 56, -34, 18],
  [106, 572, 52, 34, -12, 18],
  [120, 660, 150, 56, -38, 10],
  [390, 668, 150, 46, -34, 8],
] as const

export const leafLevel = (wind: number) => 0.14 + 0.86 * wind

export function advancePhase(phase: ForestPhase, settings: SceneSettings, dt: number) {
  advanceRain(phase, settings, dt)
  phase.leaves += (0.8 + 0.5 * settings.windIntensity) * dt
  phase.mist += (0.12 + 0.88 * settings.windIntensity) * dt
  phase.stream += (0.42 + 0.4 * settings.rainIntensity) * dt
  phase.canopy += (0.35 + 1.9 * settings.windIntensity) * dt
}

export function leafAt(
  layerIndex: number,
  index: number,
  phase: ForestPhase,
  width: number,
  height: number,
) {
  const layer = leafLayers[layerIndex]
  const seed = 50021 + layerIndex * 10007 + index
  const pace = 0.7 + 0.6 * hash(seed, -1)
  const leaf = placeFalling(
    seed,
    phase.leaves * layer.fall * pace,
    phase.wind * layer.blow * pace,
    width,
    height,
    LEAF_MARGIN,
    layer.size[1] * 2,
  )
  const turn = phase.leaves * (0.9 + 1.1 * hash(seed, -3)) + 6.28 * hash(seed, -4)
  leaf.x += layer.swing * Math.sin(turn)
  return { ...leaf, turn, seed }
}

/** How much sun gets through the canopy to one group of beams. Stays within 0.35 to 1. */
export function shimmer(canopy: number, group: number) {
  const shift = group * 2.1
  return 0.675 + 0.2 * Math.sin(canopy * 0.9 + shift) + 0.125 * Math.sin(canopy * 2.3 + shift * 2.7)
}

/** The two copies of the moving water: how far along each is, -0.5 to 0.5, and its weight. */
export function currents(stream: number, shift: number) {
  return [0, 0.5].map((half) => {
    const along = mod(stream + shift + half, 1)
    return { along: along - 0.5, weight: 1 - Math.abs(along * 2 - 1) }
  })
}

const brightness = (data: Uint8ClampedArray, i: number) =>
  (0.3 * data[i] + 0.55 * data[i + 1] + 0.15 * data[i + 2]) / 255

/** How far `u, v` is inside an ellipse: 1 at its center, 0 at its edge. */
const inside = (u: number, v: number, cu: number, cv: number, ru: number, rv: number) =>
  clamp(1 - Math.sqrt(((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2))

/** Where air between the trees shows: pale and far pixels, never the dark trunks in front. */
function openAir(data: Uint8ClampedArray, i: number, u: number, v: number) {
  const region = smooth(clamp(inside(u, v, 0.45, 0.3, 0.46, 0.4) * 2.2))
  return region * smooth(clamp((brightness(data, i) - 0.07) / 0.2))
}

/** Bright water: in the stream, pale, and not green like the moss next to it. */
function whiteWater(data: Uint8ClampedArray, i: number) {
  const green = data[i + 1] - Math.max(data[i], data[i + 2])
  return smooth(clamp((brightness(data, i) - 0.17) / 0.3)) * clamp(1 - (green - 3) / 9)
}

/** Where a drop landed: flat because the view is low, and open where the current breaks it. */
function makeRing(open: number) {
  const { canvas, context } = makeCanvas(RING_CELL, RING_CELL * 0.4)
  context.strokeStyle = 'rgb(214, 230, 226)'
  context.lineWidth = 2.6
  context.beginPath()
  context.ellipse(
    canvas.width / 2,
    canvas.height / 2,
    RING_CELL * 0.46,
    RING_CELL * 0.156,
    0,
    open,
    open + 4.4,
  )
  context.stroke()
  return canvas
}

function makeLeaf(context: CanvasRenderingContext2D, x: number, color: string, vein: string) {
  context.save()
  context.translate(x + LEAF_CELL / 2, LEAF_CELL / 2)
  context.fillStyle = color
  context.beginPath()
  context.moveTo(-28, 2)
  context.bezierCurveTo(-14, -17, 12, -15, 28, 0)
  context.bezierCurveTo(12, 13, -12, 15, -28, 2)
  context.fill()
  context.strokeStyle = vein
  context.lineWidth = 1.6
  context.beginPath()
  context.moveTo(-31, 3)
  context.quadraticCurveTo(0, -3, 25, 0)
  context.stroke()
  context.restore()
}

/** `cover` must already be loaded. */
export function createQuietForest(cover: HTMLImageElement, initial: SceneSettings): StudioScene {
  const settings = followSettings(initial, SLOW_SECONDS)
  const { current, slow } = settings
  const phase: ForestPhase = {
    fall: 0,
    wind: 0,
    time: 0,
    leaves: 0,
    mist: 0,
    stream: 0,
    canopy: 0,
  }
  const coverWidth = cover.naturalWidth
  const coverHeight = cover.naturalHeight
  const rainfall = createRainfall(rainLayers, 'rgb(196, 214, 214)')

  const slopeAt = (u: number, v: number) =>
    ((u - sun.u) * coverWidth) / Math.max(1, (v - sun.v) * coverHeight)
  const beamLight = (slope: number, v: number, [at, wide, strength, end]: (typeof beams)[number]) =>
    strength * Math.exp(-(((slope - at) / wide) ** 2)) * smooth(clamp((end - v) / 0.3))

  /** Beams, one picture per group, so that each group can brighten on its own. */
  const beamPictures = Array.from({ length: BEAM_GROUPS }, (_, group) => {
    const own = beams.filter((beam) => beam[4] === group)
    return filterCover(
      cover,
      (data, i, u, v) => {
        const slope = slopeAt(u, v)
        const light = own.reduce((sum, beam) => sum + beamLight(slope, v, beam), 0)
        data[i + 3] = light < 0.004 ? 0 : 255 * clamp(light * openAir(data, i, u, v))
        data[i] = 255
        data[i + 1] = 236
        data[i + 2] = 188
      },
      400,
    )
  })
  const airMask = filterCover(
    cover,
    (data, i, u, v) => {
      data[i + 3] = 255 * openAir(data, i, u, v)
    },
    400,
  )
  /** The beams that are part of the photograph, painted over for when there is no sun. */
  const sunless = filterCover(cover, (data, i, u, v) => {
    const slope = slopeAt(u, v)
    const grey = brightness(data, i) * 255
    const sunny = smooth(clamp((data[i] - data[i + 2] * 0.5 - data[i + 1] * 0.42) / 40))
    const near = smooth(clamp((slope - 0.28) / 0.1)) * smooth(clamp((1.15 - slope) / 0.3))
    data[i] = 14 + grey * 0.28
    data[i + 1] = 24 + grey * 0.36
    data[i + 2] = 22 + grey * 0.31
    data[i + 3] = 255 * sunny * near * smooth(clamp((0.5 - v) / 0.12))
  })
  const bloom = blurred(
    filterCover(cover, (data, i, _, v) => {
      data[i + 3] =
        255 * smooth(clamp((brightness(data, i) - 0.4) / 0.35)) * clamp((0.62 - v) / 0.1)
    }),
    800,
    4,
  )

  const water = filterCover(
    cover,
    (data, i, u, v) => {
      const x = u * coverWidth
      const y = v * coverHeight
      let stream = 0
      if (v > 0.56 && u < 0.62)
        for (const [cx, cy, rx, ry] of stretches)
          stream = Math.max(stream, inside(x, y, cx, cy, rx, ry))
      data[i + 3] = stream === 0 ? 0 : 255 * whiteWater(data, i) * smooth(clamp(stream * 3))
    },
    coverWidth,
  )
  /** The same water without its streaks, so that they are not seen standing still as well. */
  const calmWater = (() => {
    const { canvas, context } = makeCanvas(800, (800 * coverHeight) / coverWidth)
    context.drawImage(cover, 0, 0, canvas.width, canvas.height)
    const soft = makeCanvas(canvas.width, canvas.height)
    soft.context.drawImage(blurred(canvas, 800, 3), 0, 0, canvas.width, canvas.height)
    soft.context.globalCompositeOperation = 'destination-in'
    soft.context.drawImage(water, 0, 0, canvas.width, canvas.height)
    return soft.canvas
  })()
  const waterPieces = stretches.map(([cx, cy, rx, ry, dx, dy], index) => {
    const { canvas, context } = makeCanvas(rx * 2, ry * 2)
    context.drawImage(water, rx - cx, ry - cy)
    context.globalCompositeOperation = 'destination-in'
    context.scale(1, ry / rx)
    const edge = context.createRadialGradient(rx, rx, rx * 0.45, rx, rx, rx)
    edge.addColorStop(0, 'rgba(0, 0, 0, 1)')
    edge.addColorStop(1, 'rgba(0, 0, 0, 0)')
    context.fillStyle = edge
    context.fillRect(0, 0, rx * 2, rx * 2)
    return { canvas, x: cx - rx, y: cy - ry, dx, dy, shift: hash(index, 41) }
  })
  /** Points on the water, for rings, and the bright ones among them, for glints. */
  const wet: [number, number][] = []
  const bright: [number, number][] = []
  {
    const { canvas, context } = makeCanvas(400, (400 * coverHeight) / coverWidth)
    context.drawImage(water, 0, 0, canvas.width, canvas.height)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    for (let i = 3; i < data.length; i += 4) {
      const pixel = (i - 3) / 4
      const u = (pixel % canvas.width) / canvas.width
      const v = Math.floor(pixel / canvas.width) / canvas.height
      if (data[i] > 24) wet.push([u, v])
      if (data[i] > 130) bright.push([u, v])
    }
  }

  const mist = [0, 1, 2].map((i) => makePuff(320, 130, '168, 188, 176', 71 + i))
  const mote = makeGlow('255, 244, 206', '255, 226, 150', 0.15)
  const glint = makeGlow('255, 252, 236', '255, 238, 190', 0.2)
  const rings = [0, 1.6, 3.1, 4.7].map(makeRing)
  const leafColors = [
    ['#86a544', '#b9cc7c'],
    ['#5f8437', '#93b163'],
    ['#b3a246', '#dccd83'],
    ['#9c6f35', '#c99d5e'],
  ]
  const leaves = makeCanvas(LEAF_CELL * leafColors.length, LEAF_CELL)
  const leafShade = makeCanvas(LEAF_CELL, LEAF_CELL)
  leafColors.forEach(([color, vein], i) => makeLeaf(leaves.context, i * LEAF_CELL, color, vein))
  makeLeaf(leafShade.context, 0, '#0c1a18', '#0c1a18')
  /** Leaves close to the eye are out of focus. */
  const [softLeaves, softShade] = [leaves.canvas, leafShade.canvas].map((sharp) => {
    const { canvas, context } = makeCanvas(sharp.width / 5, sharp.height / 5)
    context.drawImage(sharp, 0, 0, canvas.width, canvas.height)
    return canvas
  })

  let still = false
  let width = 0
  let height = 0
  let area = 1
  let plate = makeCanvas(1, 1)
  let air = makeCanvas(1, 1)
  let platedFor = ''
  let box = { x: 0, y: 0, w: 0, h: 0 }

  /** Sun that gets past the rain clouds. */
  const sunshine = () => current.lightIntensity * (1 - 0.85 * slow.rainIntensity)

  /** The cover at the current light, under the clouds there are now. */
  function composePlate() {
    const light = current.lightIntensity
    const clouds = slow.rainIntensity
    const key = `${light.toFixed(3)}/${clouds.toFixed(3)}`
    if (key === platedFor) return
    platedFor = key

    const { canvas, context } = plate
    const { x, y, w, h } = coverBox(cover, canvas.width, canvas.height, FOCUS)
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
    context.drawImage(cover, x, y, w, h)
    context.globalAlpha = 0.8
    context.drawImage(calmWater, x, y, w, h)
    context.globalAlpha = clamp(1 - sunshine() / 0.6)
    context.drawImage(sunless, x, y, w, h)
    context.globalAlpha = 0.64 * clamp(1 - light / 0.6) ** 1.2
    context.fillStyle = 'rgb(3, 14, 23)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    // An overcast sky takes the color out before it takes the light.
    context.globalCompositeOperation = 'saturation'
    context.globalAlpha = 0.34 * clouds
    context.fillStyle = 'rgb(128, 128, 128)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 0.2 * clouds
    context.fillStyle = 'rgb(22, 40, 44)'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'lighter'
    context.globalAlpha = clamp(1.5 * (sunshine() - 0.45))
    context.drawImage(bloom, x, y, w, h)
    // Past the cover's own light, the sun warms everything it falls on, most of all the left.
    const extra = clamp((sunshine() - 0.6) / 0.4)
    if (extra > 0) {
      const warm = context.createRadialGradient(x + w * 0.36, y, 0, x + w * 0.36, y, w * 0.62)
      warm.addColorStop(0, 'rgba(255, 224, 150, 1)')
      warm.addColorStop(1, 'rgba(255, 224, 150, 0.35)')
      context.globalCompositeOperation = 'overlay'
      context.globalAlpha = 0.5 * extra
      context.fillStyle = warm
      context.fillRect(0, 0, canvas.width, canvas.height)
    }
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
  }

  function drawStream(context: CanvasRenderingContext2D) {
    const scale = box.w / coverWidth
    const lit = 0.3 + 0.7 * clamp(current.lightIntensity / 0.6)
    for (const piece of waterPieces)
      for (const { along, weight } of currents(phase.stream, piece.shift)) {
        context.globalAlpha = weight * lit
        context.drawImage(
          piece.canvas,
          box.x + (piece.x + piece.dx * along) * scale,
          box.y + (piece.y + piece.dy * along) * scale,
          piece.canvas.width * scale,
          piece.canvas.height * scale,
        )
      }
    context.globalAlpha = 1
  }

  function drawGlints(context: CanvasRenderingContext2D) {
    const light = sunshine() ** 1.2
    if (light < 0.01 || bright.length === 0) return
    context.globalCompositeOperation = 'lighter'
    for (let i = 0; i < GLINTS; i++) {
      const beat = phase.stream * (0.7 + 0.8 * hash(i, 43)) + hash(i, 44)
      const life = Math.floor(beat)
      const flash = Math.sin(Math.PI * (beat - life)) ** 6
      const [u, v] = bright[Math.floor(hash(i * 61 + 3, life) * bright.length)]
      const r = box.h * (0.0026 + 0.0034 * hash(i, 45)) * (0.4 + v)
      context.globalAlpha = clamp(0.95 * light * flash)
      const x = box.x + u * box.w
      const y = box.y + v * box.h
      context.drawImage(glint, x - r * 2.2, y - r * 0.4, r * 4.4, r * 0.8)
    }
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
  }

  /** Rings where drops land on the stream, smaller far away. */
  function drawRings(context: CanvasRenderingContext2D) {
    if (current.rainIntensity === 0 || wet.length === 0) return
    for (let i = 0; i < RINGS; i++) {
      const seen = presence(i, RINGS, current.rainIntensity)
      if (seen === 0) break
      const beat = phase.time * (0.9 + 0.5 * hash(i, 47)) + hash(i, 48)
      const life = Math.floor(beat)
      const age = beat - life
      const [u, v] = wet[Math.floor(hash(i * 71 + 5, life) * wet.length)]
      const r =
        box.h *
        (0.02 + 0.018 * hash(i, 49)) *
        clamp((v - 0.5) / 0.45) *
        (0.25 + 0.75 * Math.sqrt(age))
      context.globalAlpha = 0.46 * seen * (1 - age) ** 1.5
      const w = (r * 2) / 0.92
      const x = box.x + u * box.w - w / 2
      const ring = rings[Math.floor(hash(i, life + 50) * rings.length)]
      context.drawImage(ring, x, box.y + v * box.h - w * 0.2, w, w * 0.4)
    }
    context.globalAlpha = 1
  }

  function drawBeams(context: CanvasRenderingContext2D) {
    const light = sunshine()
    if (light < 0.01) return
    context.globalCompositeOperation = 'lighter'
    beamPictures.forEach((picture, group) => {
      context.globalAlpha = clamp(1.15 * light ** 2.2 * shimmer(phase.canopy, group))
      context.drawImage(picture, box.x, box.y, box.w, box.h)
    })
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
  }

  /** Mist is soft, so it is put together on a small canvas and cut to the gaps between trees. */
  function drawMist(context: CanvasRenderingContext2D) {
    const { canvas, context: small } = air
    const density = (0.5 + 0.5 * slow.rainIntensity) * (1 - 0.3 * slow.windIntensity)
    const scale = canvas.width / width
    small.globalCompositeOperation = 'source-over'
    small.clearRect(0, 0, canvas.width, canvas.height)
    for (let i = 0; i < PUFFS; i++) {
      const w = box.h * (0.5 + 0.5 * hash(i, 51)) * scale
      const h = w * 0.42
      const span = box.w * scale + w
      const x = mod(
        hash(i, 52) * span + phase.mist * box.h * 0.1 * (0.6 + hash(i, 53)) * scale,
        span,
      )
      const rise = 0.025 * Math.sin(phase.mist * 0.9 + 6.28 * hash(i, 54))
      const y = (box.y + box.h * (0.16 + 0.42 * hash(i, 55) + rise)) * scale
      small.globalAlpha = 0.65 + 0.35 * Math.sin(phase.mist * 0.7 + 6.28 * hash(i, 56))
      small.drawImage(mist[i % mist.length], box.x * scale + x - w, y - h / 2, w, h)
    }
    small.globalAlpha = 1
    small.globalCompositeOperation = 'destination-in'
    small.drawImage(airMask, box.x * scale, box.y * scale, box.w * scale, box.h * scale)
    small.globalCompositeOperation = 'source-atop'
    small.globalAlpha = 0.5 * clamp(sunshine())
    small.fillStyle = 'rgb(240, 228, 184)'
    small.fillRect(0, 0, canvas.width, canvas.height)
    context.globalAlpha = density * (0.3 + 0.7 * clamp(current.lightIntensity / 0.6))
    context.drawImage(canvas, 0, 0, width, height)
    context.globalAlpha = 1
  }

  /** Dust and pollen, visible only where a beam catches it. */
  function drawMotes(context: CanvasRenderingContext2D) {
    const light = sunshine() ** 1.2 * (1 - slow.rainIntensity)
    if (light < 0.01) return
    const count = Math.round(MOTES * Math.min(1, area * 1.6))
    context.globalCompositeOperation = 'lighter'
    for (let i = 0; i < count; i++) {
      const pace = 0.5 + hash(i, 61)
      const u = mod(
        hash(i, 62) * 0.42 + phase.wind * 0.06 * pace + phase.time * 0.0016 * pace,
        0.42,
      )
      const v = mod(hash(i, 63) + phase.time * 0.004 * pace, 1) * 0.52
      const wander = phase.time * 0.4 * pace + 6.28 * hash(i, 64)
      const x = 0.28 + u + 0.006 * Math.sin(wander)
      const y = v + 0.01 * Math.sin(wander * 1.3)
      const slope = slopeAt(x, y)
      let caught = 0
      for (const beam of beams)
        caught += beamLight(slope, y * 0.8, beam) * shimmer(phase.canopy, beam[4])
      const edge = Math.sin((Math.PI * u) / 0.42)
      const alpha = clamp(3.4 * light * caught * edge * (0.55 + 0.45 * Math.sin(wander * 2.1)))
      if (alpha < 0.02) continue
      const r = box.h * (0.0022 + 0.0048 * hash(i, 65) ** 3)
      context.globalAlpha = alpha
      context.drawImage(mote, box.x + x * box.w - r, box.y + y * box.h - r, r * 2, r * 2)
    }
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
  }

  function drawLeaves(context: CanvasRenderingContext2D, layerIndex: number) {
    const layer = leafLayers[layerIndex]
    const near = layerIndex === leafLayers.length - 1
    const count = leafCount(layerIndex)
    const level = leafLevel(current.windIntensity)
    const dark = 0.75 * clamp(1 - current.lightIntensity / 0.75) + 0.12 * slow.rainIntensity
    const sheet = near ? softLeaves : leaves.canvas
    const shade = near ? softShade : leafShade.canvas
    const solid = near ? 0.5 : 0.92
    const cell = sheet.height
    for (let i = 0; i < count; i++) {
      const seen = presence(i, count, level, 0.1)
      if (seen === 0) break
      const { x, y, turn, seed } = leafAt(layerIndex, i, phase, width, height)
      const size = layer.size[0] + (layer.size[1] - layer.size[0]) * hash(seed, 1)
      const color = Math.floor(hash(seed, 2) * leafColors.length)
      context.save()
      context.translate(x, y)
      context.rotate(0.9 * Math.sin(turn) + 6.28 * hash(seed, 3))
      // A leaf seen edge-on is thin but never gone.
      context.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(turn * 1.7)))
      context.globalAlpha = seen * solid
      context.drawImage(sheet, color * cell, 0, cell, cell, -size, -size, size * 2, size * 2)
      if (dark > 0.01) {
        context.globalAlpha = seen * solid * dark
        context.drawImage(shade, -size, -size, size * 2, size * 2)
      }
      context.restore()
    }
    context.globalAlpha = 1
  }

  /** There are few leaves to begin with, so small screens keep more than half of them. */
  const leafCount = (layerIndex: number) =>
    Math.round(leafLayers[layerIndex].count * Math.max(0.55, Math.min(1, area)))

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
      box = coverBox(cover, width, height, FOCUS)
      const scale = canvasScale(width, height)
      plate = makeCanvas(width * scale, height * scale)
      air = makeCanvas(width / 5, height / 5)
      platedFor = ''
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
      drawStream(back)
      drawRings(back)
      drawGlints(back)
      drawMist(back)
      drawBeams(back)
      drawMotes(back)
      rainfall.drawFar(back, 0, view)
      drawLeaves(back, 0)
      rainfall.drawFar(back, 1, view)
      drawLeaves(back, 1)
      drawLeaves(front, 2)
      rainfall.drawNear(front, view)
    },
  }
}
