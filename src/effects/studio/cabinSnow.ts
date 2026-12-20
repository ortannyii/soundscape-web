/*
  Arctic Cabin: snow around a lit cabin, driven live by the studio's three settings.

    rainIntensity   extra snowfall. The scene's default is 0, so 0 is a light snow, not none
    windIntensity   how hard the snow is blown, loose snow along the ground, the smoke's lean
    lightIntensity  the fire: windows, lanterns, their glow on the snow, the chimney's smoke

  No flames are drawn. The cover is a photograph, and a drawn flame would look pasted on; the
  fire shows in the light it throws, which flickers.

  Why positions come from distances travelled and not from the clock: ./atmosphere.ts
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
  gust,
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

/** Distance travelled so far, in seconds at nominal speed. */
export interface SnowPhase {
  fall: number
  wind: number
  smoke: number
  time: number
}

export interface SnowLayer {
  count: number
  /** Nominal fall speed, px per second. */
  fall: number
  /** Sideways speed at full wind, px per second. */
  blow: number
  radius: readonly [number, number]
  alpha: number
  sway: number
}

export const layers: readonly SnowLayer[] = [
  { count: 1500, fall: 40, blow: 190, radius: [0.7, 1.6], alpha: 0.68, sway: 5 },
  { count: 760, fall: 88, blow: 400, radius: [1.5, 3.6], alpha: 0.9, sway: 12 },
  { count: 110, fall: 170, blow: 760, radius: [4, 11], alpha: 0.6, sway: 24 },
]

const BASE_SNOW = 0.3
const MARGIN_X = 70
/** Smoke leans and haze clears more slowly than the snow reacts. */
const SLOW_SECONDS = 1.4
/** Where an upright phone screen looks: the porch and the big window. */
export const FOCUS = 0.72
const PUFFS = 24
const WISPS = 18
/** Far flakes come in this many sizes. */
const FAR_GRADES = 4

/** Lights in the cover, as fractions of its size: x, y, glow radius, strength. */
const sources = [
  [0.782, 0.578, 0.12, 0.5],
  [0.782, 0.382, 0.05, 0.4],
  [0.459, 0.586, 0.05, 0.42],
  [0.582, 0.54, 0.05, 0.55],
  [0.639, 0.525, 0.05, 0.55],
  [0.641, 0.715, 0.075, 0.7],
] as const
const chimney = { x: 0.681, y: 0.165 }

export const snowLevel = (extra: number) => BASE_SNOW + (1 - BASE_SNOW) * extra
export const fallRate = (extra: number) => 0.85 + 0.55 * extra

export function advancePhase(phase: SnowPhase, settings: SceneSettings, dt: number) {
  phase.time += dt
  phase.fall += fallRate(settings.rainIntensity) * dt
  phase.wind += settings.windIntensity * gust(phase.time) * dt
  phase.smoke += (0.55 + 0.45 * settings.lightIntensity) * dt
}

export function flakeAt(
  layerIndex: number,
  index: number,
  phase: SnowPhase,
  width: number,
  height: number,
) {
  const layer = layers[layerIndex]
  const seed = layerIndex * 10007 + index
  const pace = 0.72 + 0.56 * hash(seed, -1)
  const flake = placeFalling(
    seed,
    phase.fall * layer.fall * pace,
    phase.wind * layer.blow * pace,
    width,
    height,
    MARGIN_X,
    layer.radius[1] * 4,
  )
  flake.x +=
    layer.sway * Math.sin(phase.time * (0.5 + 0.9 * hash(seed, -3)) + 6.28 * hash(seed, -4))
  return flake
}

/** Firelight: never steady, never strobing. Stays within 0.7 to 1.3. */
export function flicker(time: number, seed: number) {
  const shift = seed * 2.399
  return (
    1 +
    0.12 * Math.sin(time * 5.1 + shift) +
    0.08 * Math.sin(time * 8.7 + shift * 3) +
    0.06 * Math.sin(time * 13.3 + shift * 7)
  )
}

/** 0 around the sunset on the left of the cover, which is warm too, and 1 everywhere else. */
const awayFromSunset = (u: number, v: number) =>
  Math.max(clamp((u - 0.37) / 0.04), clamp((v - 0.6) / 0.08))

/** How firelit a pixel is, for adding light. */
function firelit(data: Uint8ClampedArray, i: number, u: number, v: number) {
  return awayFromSunset(u, v) * smooth(clamp(((data[i] - data[i + 2]) / 255 - 0.1) / 0.32))
}

/** 1 on the snowy ground, which rises to the right of the porch. */
const onGround = (u: number, v: number) =>
  smooth(clamp((v - 0.755 + 0.38 * Math.max(0, u - 0.67)) / 0.025))

/**
 * Repaints a pixel as it looks with the fire out, and returns how much of that to lay over the
 * cover. It reaches further than `firelit`: lantern cores are nearly white, and the faint pink
 * the glow leaves on the snow has to go as well. Snow keeps the sky's light, walls do not.
 */
function putOut(data: Uint8ClampedArray, i: number, u: number, v: number) {
  const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
  const grey = 0.3 * r + 0.5 * g + 0.2 * b
  const snow = onGround(u, v)
  const wall = 1 - snow
  data[i] = wall * (6 + grey * 0.17) + snow * (32 + grey * 0.24)
  data[i + 1] = wall * (7 + grey * 0.18) + snow * (46 + grey * 0.26)
  data[i + 2] = wall * (12 + grey * 0.23) + snow * (88 + grey * 0.31)
  const warm = (r - b) / 255
  const core = r > b - 8 ? smooth(clamp((r / 255 - 0.55) / 0.2)) : 0
  const glowing = Math.max(smooth(clamp((warm - 0.03) / 0.16)), core)
  // Twigs and stones on the ground are dark and stay as they are.
  const pink = smooth(clamp((warm + 0.22) / 0.16)) * clamp((grey - 45) / 40)
  return awayFromSunset(u, v) * (wall * glowing + snow * pink)
}

/** `cover` must already be loaded. */
export function createCabinSnow(cover: HTMLImageElement, initial: SceneSettings): StudioScene {
  const settings = followSettings(initial, SLOW_SECONDS)
  const { current, slow } = settings
  const phase: SnowPhase = { fall: 0, wind: 0, smoke: 0, time: 0 }
  const lamps = filterCover(cover, (data, i, u, v) => {
    data[i + 3] = 255 * firelit(data, i, u, v)
  })
  const unlit = filterCover(cover, (data, i, u, v) => {
    data[i + 3] = 255 * putOut(data, i, u, v)
  })
  const bloom = blurred(lamps, 800, 4)
  /** Flake colors, from skylight to firelight. */
  const tints = [0, 1, 2, 3].map((step) => {
    const mix = (from: readonly number[], to: readonly number[]) =>
      from.map((value, i) => Math.round(value + ((to[i] - value) * step) / 3)).join(', ')
    const core = mix([244, 249, 255], [255, 222, 170])
    return {
      color: `rgb(${core})`,
      sprite: makeGlow(core, mix([206, 224, 248], [255, 176, 96]), 0.3),
    }
  })
  const soft = makeGlow('226, 237, 252', '206, 224, 248', 0.02)
  const halo = makeGlow('255, 170, 84', '255, 128, 44', 0.01)
  const puffs = [0, 1, 2].map((i) => makePuff(160, 160, '176, 186, 208', 31 + i))
  const wisps = [0, 1, 2].map((i) => makePuff(360, 72, '206, 220, 244', 61 + i))
  let still = false
  let width = 0
  let height = 0
  let area = 1
  let plate = makeCanvas(1, 1)
  let platedFor = ''
  let box = { x: 0, y: 0, w: 0, h: 0 }

  /** The cover with the fire turned down as far as it is now, and snow hanging in the air. */
  function composePlate() {
    const light = current.lightIntensity
    const thick = slow.rainIntensity
    const blown = slow.windIntensity
    const key = `${light.toFixed(3)}/${thick.toFixed(3)}/${blown.toFixed(3)}`
    if (key === platedFor) return
    platedFor = key

    const { canvas, context } = plate
    const { x, y, w, h } = coverBox(cover, canvas.width, canvas.height, FOCUS)
    context.globalAlpha = 1
    context.drawImage(cover, x, y, w, h)
    context.globalAlpha = clamp(1 - light / 0.6) ** 1.1
    context.drawImage(unlit, x, y, w, h)
    context.globalAlpha = 0.3 * (1 - light)
    context.fillStyle = 'rgb(5, 9, 20)'
    context.fillRect(0, 0, canvas.width, canvas.height)

    const haze = context.createLinearGradient(0, 0, 0, canvas.height)
    haze.addColorStop(0, 'rgba(96, 120, 166, 0.85)')
    haze.addColorStop(0.55, 'rgba(132, 154, 196, 1)')
    haze.addColorStop(1, 'rgba(120, 142, 186, 0.6)')
    context.globalAlpha = 0.34 * thick ** 1.6 + 0.14 * blown ** 2 * (0.4 + 0.6 * thick)
    context.fillStyle = haze
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.globalAlpha = 1
  }

  function drawFirelight(context: CanvasRenderingContext2D) {
    const light = current.lightIntensity
    if (light === 0) return
    const fire = flicker(phase.time, 1)
    context.globalCompositeOperation = 'lighter'
    context.globalAlpha = clamp(0.24 * light ** 1.3 * fire)
    context.drawImage(lamps, box.x, box.y, box.w, box.h)
    context.globalAlpha = clamp(0.62 * light ** 1.2 * fire)
    context.drawImage(bloom, box.x, box.y, box.w, box.h)
    sources.forEach(([u, v, radius, strength], i) => {
      const r = radius * box.w * (0.96 + 0.04 * flicker(phase.time, i + 2))
      context.globalAlpha = clamp(0.62 * strength * light ** 1.2 * flicker(phase.time, i + 2))
      context.drawImage(halo, box.x + u * box.w - r, box.y + v * box.h - r, r * 2, r * 2)
    })
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
  }

  function drawSmoke(context: CanvasRenderingContext2D) {
    const lean = slow.windIntensity
    const strength = 0.2 + 0.8 * current.lightIntensity
    for (let i = 0; i < PUFFS; i++) {
      const age = mod(i / PUFFS + 0.02 * hash(i, 91) + phase.smoke / 9, 1)
      const rise = age * box.h * 0.27 * (1 - 0.62 * lean)
      const drift = lean * age ** 1.25 * box.h * 0.62
      const swing = Math.sin(age * 7 + 6.28 * hash(i, 92)) * box.h * 0.011 * (0.3 + age)
      const r = box.h * (0.018 + 0.085 * age)
      context.save()
      context.globalAlpha =
        0.42 * strength * (1 - 0.45 * lean * age) * Math.sin(Math.PI * Math.sqrt(age)) ** 1.2
      context.translate(box.x + chimney.x * box.w + drift + swing, box.y + chimney.y * box.h - rise)
      context.rotate(6.28 * hash(i, 93) + age * 1.4)
      context.drawImage(puffs[i % puffs.length], -r, -r, r * 2, r * 2)
      context.restore()
    }
  }

  /** Loose snow streaming low over the ground once the wind is strong enough to lift it. */
  function drawGroundSnow(context: CanvasRenderingContext2D) {
    const lift = clamp((current.windIntensity - 0.25) / 0.75) ** 1.2
    if (lift === 0) return
    for (let i = 0; i < WISPS; i++) {
      const depth = hash(i, 95)
      const w = box.h * (0.5 + 0.75 * depth) * (0.8 + 0.5 * hash(i, 96))
      const span = width + w * 2
      const x = mod(hash(i, 97) * span + phase.wind * (300 + 620 * depth), span) - w
      const y =
        box.y +
        box.h * (0.76 + 0.24 * depth) +
        Math.sin(phase.time * 0.8 + 6.28 * hash(i, 98)) * box.h * 0.01
      const h = w * 0.17
      context.globalAlpha = lift * (0.4 + 0.4 * hash(i, 99))
      context.drawImage(wisps[i % wisps.length], x, y - h / 2, w, h)
    }
    context.globalAlpha = 1
  }

  /** Flakes passing the window and the porch catch the firelight. */
  function firelitAt(x: number, y: number) {
    const u = (x - box.x) / box.w
    const v = ((y - box.y) / box.h) * 0.5
    const window = 1 - Math.hypot(u - 0.782, v - 0.3) / 0.14
    const porch = 1 - Math.hypot(u - 0.63, v - 0.32) / 0.13
    return clamp(Math.max(window, porch) * 1.5) * current.lightIntensity
  }

  function drawSnow(context: CanvasRenderingContext2D, layerIndex: number) {
    const layer = layers[layerIndex]
    const [small, large] = layer.radius
    const count = Math.round(layer.count * area)
    const level = snowLevel(current.rainIntensity)
    const far = layerIndex === 0
    const near = layerIndex === layers.length - 1
    const speedX = current.windIntensity * gust(phase.time) * layer.blow
    const speedY = fallRate(current.rainIntensity) * layer.fall
    const speed = Math.hypot(speedX, speedY)
    const cos = speedX / speed
    const sin = speedY / speed
    const base = context.getTransform()
    const { a: scaleX, d: scaleY, e: originX, f: originY } = base
    const farRadius = (grade: number) => small + ((large - small) * grade) / FAR_GRADES
    // Far flakes are a pixel or two wide. Those of one size and color share a path, which
    // costs far less than drawing each one.
    const paths = far ? Array.from({ length: FAR_GRADES * tints.length }, () => new Path2D()) : []

    for (let i = 0; i < count; i++) {
      const seen = presence(i, count, level)
      if (seen === 0) break
      const { x, y } = flakeAt(layerIndex, i, phase, width, height)
      const grade = i % FAR_GRADES
      const r = far ? farRadius(grade) : small + (large - small) * hash(i, 101 + layerIndex) ** 2
      // Blur along the path: what the flake covers in a 1/45 s exposure.
      const stretch = Math.min(3.2, 1 + speed / 45 / (r * 2 + 2))
      const tint = near ? 0 : Math.round(firelitAt(x, y) * (tints.length - 1))
      if (far && seen === 1) {
        const half = r * 0.62 * (stretch - 0.9)
        const path = paths[grade * tints.length + tint]
        path.moveTo(x - cos * half, y - sin * half)
        path.lineTo(x + cos * half, y + sin * half)
        continue
      }
      context.setTransform(
        scaleX * cos * stretch,
        scaleY * sin * stretch,
        -scaleX * sin,
        scaleY * cos,
        scaleX * x + originX,
        scaleY * y + originY,
      )
      context.globalAlpha =
        (layer.alpha * seen * (0.6 + 0.4 * hash(i, 111 + layerIndex))) / Math.sqrt(stretch)
      context.drawImage(near ? soft : tints[tint].sprite, -r, -r, r * 2, r * 2)
    }

    context.setTransform(base)
    context.lineCap = 'round'
    paths.forEach((path, i) => {
      const grade = Math.floor(i / tints.length)
      context.globalAlpha = layer.alpha * (0.55 + (0.35 * grade) / FAR_GRADES)
      context.strokeStyle = tints[i % tints.length].color
      context.lineWidth = farRadius(grade) * 1.24
      context.stroke(path)
    })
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
      box = coverBox(cover, width, height, FOCUS)
      const scale = canvasScale(width, height)
      plate = makeCanvas(width * scale, height * scale)
      platedFor = ''
    },

    render(back, front, { dt }) {
      if (!width || !height) return
      if (still) settings.jump()
      else {
        settings.step(dt)
        advancePhase(phase, current, dt)
      }
      composePlate()
      back.globalCompositeOperation = 'source-over'
      back.globalAlpha = 1
      back.drawImage(plate.canvas, 0, 0, width, height)
      drawSmoke(back)
      drawFirelight(back)
      drawSnow(back, 0)
      drawGroundSnow(back)
      drawSnow(back, 1)
      drawSnow(front, 2)
    },
  }
}
