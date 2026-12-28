import type { AtmosphereFrame, AtmosphereSystem } from './atmosphereTypes'
import { between, environmentConfig } from './environmentConfig'
import { buildGlyphMask, createGlintField, type GlyphMask } from './typographyMask'

const config = environmentConfig.rain

interface Drop {
  x: number
  y: number
  prevX: number
  prevY: number
  speed: number
  drift: number
  slant: number
  length: number
  width: number
  alpha: number
  tint: number
  collider: boolean
}

interface Splash {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  ring: boolean
}

interface StreamRipple {
  x: number
  y: number
  age: number
  life: number
  radius: number
}

interface MistPuff {
  sprite: HTMLCanvasElement
  u: number
  v: number
  widthFrac: number
  aspect: number
  driftAmp: number
  driftPeriod: number
  driftPhase: number
  riseAmp: number
  risePeriod: number
  risePhase: number
  breathePeriod: number
  breathePhase: number
  alpha: number
}

// Sunbeams are positioned against features in the existing cover.
const rays = [
  { x: 0.3, y: -0.02, endX: 0.39, endY: 0.44, width: 0.047, opacity: 0.2, phase: 0.2 },
  { x: 0.34, y: 0.015, endX: 0.49, endY: 0.47, width: 0.061, opacity: 0.19, phase: 1.3 },
  { x: 0.47, y: 0.016, endX: 0.62, endY: 0.5, width: 0.064, opacity: 0.13, phase: 2.8 },
  { x: 0.53, y: 0.055, endX: 0.65, endY: 0.47, width: 0.055, opacity: 0.1, phase: 4.1 },
] as const

// Mist anchors in cover-bitmap space, mapped through object-fit: cover:
// stream puffs follow the water, forest puffs sit between the trees, haze hugs the distance.
const streamSpots = [
  [0.52, 0.5, 1],
  [0.42, 0.575, 0.82],
  [0.3, 0.655, 1.08],
  [0.19, 0.75, 0.9],
  [0.11, 0.85, 1.15],
  [0.57, 0.62, 0.72],
] as const
const forestSpots = [
  [0.2, 0.36, 1],
  [0.42, 0.3, 0.85],
  [0.65, 0.38, 1.1],
  [0.79, 0.28, 0.8],
  [0.33, 0.47, 0.9],
] as const
const hazeSpots = [
  [0.5, 0.18, 1],
  [0.16, 0.26, 0.85],
  [0.8, 0.2, 0.9],
] as const

function interpolate(from: number, to: number, amount: number) {
  return from + (to - from) * amount
}

function fade(value: number) {
  return value * value * (3 - 2 * value)
}

function noise(x: number, y: number, seed: number) {
  function sample(column: number, row: number) {
    const mixed = Math.imul(column, 374_761_393) ^ Math.imul(row, 668_265_263) ^ seed
    return ((Math.imul(mixed ^ (mixed >>> 13), 1_274_126_177) >>> 0) & 0xffff) / 65_535
  }

  const column = Math.floor(x)
  const row = Math.floor(y)
  const blendX = fade(x - column)
  const blendY = fade(y - row)
  return interpolate(
    interpolate(sample(column, row), sample(column + 1, row), blendX),
    interpolate(sample(column, row + 1), sample(column + 1, row + 1), blendX),
    blendY,
  )
}

function makeTexture(
  width: number,
  height: number,
  red: number,
  green: number,
  blue: number,
  opacity: (x: number, y: number) => number,
) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  const drawing = surface.getContext('2d')
  if (!drawing) return surface

  const pixels = drawing.createImageData(width, height)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const index = (row * width + column) * 4
      pixels.data[index] = red
      pixels.data[index + 1] = green
      pixels.data[index + 2] = blue
      pixels.data[index + 3] = opacity(column / (width - 1), row / (height - 1)) * 255
    }
  }
  drawing.putImageData(pixels, 0, 0)
  return surface
}

// Bakes one irregular fog puff: overlapping soft blobs, alpha mottled by continuous
// noise and faded to zero at the borders, so screens never see a geometric ellipse.
function makeFogSprite(red: number, green: number, blue: number, seed: number) {
  const size = 288
  const surface = document.createElement('canvas')
  surface.width = size
  surface.height = size
  const drawing = surface.getContext('2d')
  if (!drawing) return surface

  drawing.filter = `blur(${config.mistBlur * 0.25}px)`
  const blobCount = 16
  for (let index = 0; index < blobCount; index++) {
    const angle = noise(index * 0.7, 1.3, seed) * Math.PI * 2
    const reach = Math.sqrt(noise(index * 1.9, 4.2, seed + 17)) * 74
    const cx = size / 2 + Math.cos(angle) * reach
    const cy = size / 2 + Math.sin(angle) * reach * 0.72
    const radius = 46 + noise(index * 2.3, 9.1, seed + 41) * 62
    const strength = 0.09 + noise(index * 3.1, 7.7, seed + 83) * 0.13
    const gradient = drawing.createRadialGradient(cx, cy, 0, cx, cy, radius)
    gradient.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${strength})`)
    gradient.addColorStop(0.45, `rgba(${red}, ${green}, ${blue}, ${strength * 0.62})`)
    gradient.addColorStop(0.75, `rgba(${red}, ${green}, ${blue}, ${strength * 0.22})`)
    gradient.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`)
    drawing.fillStyle = gradient
    drawing.fillRect(0, 0, size, size)
  }
  drawing.filter = 'none'

  const pixels = drawing.getImageData(0, 0, size, size)
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const alphaIndex = (row * size + column) * 4 + 3
      const edge = Math.min(column, row, size - 1 - column, size - 1 - row) / (size * 0.14)
      const grain = 0.65 + noise(column * 0.045, row * 0.045, seed + 131) * 0.75
      pixels.data[alphaIndex] = Math.min(
        255,
        pixels.data[alphaIndex] * Math.min(1, edge) * grain,
      )
    }
  }
  drawing.putImageData(pixels, 0, 0)
  return surface
}

type FogLook = readonly [red: number, green: number, blue: number, seed: number]
const fogLooks: Record<'stream' | 'forest' | 'haze', readonly FogLook[]> = {
  stream: [
    [228, 240, 234, 731],
    [236, 245, 240, 1277],
  ],
  forest: [
    [214, 231, 220, 2131],
    [210, 227, 227, 2749],
  ],
  haze: [[206, 218, 213, 3181]],
}
const fogSprites = new Map<FogLook, HTMLCanvasElement>()

function fogSprite(look: FogLook) {
  const sprite = fogSprites.get(look) ?? makeFogSprite(...look)
  fogSprites.set(look, sprite)
  return sprite
}

/** Draws one of the fog sprites ahead of time. Returns false once all of them are there. */
export function prepareFog(): boolean {
  const missing = Object.values(fogLooks)
    .flat()
    .find((look) => !fogSprites.has(look))
  if (missing) fogSprite(missing)
  return missing !== undefined
}

export function createRainMistSystem(title: HTMLElement | null): AtmosphereSystem {
  const beam = makeTexture(52, 137, 237, 229, 173, (x, y) => {
    const spread = 0.07 + y * 0.34
    const edge = Math.abs(x - 0.5) / spread
    const feather = Math.exp(-edge * edge * 2.45) * (1 - fade(Math.min(1, edge)))
    const dapple = 0.82 + noise(x * 9, y * 5, 911) * 0.18
    return feather * Math.sin(Math.PI * y) ** 0.76 * (1 - y * 0.59) * dapple
  })
  const streaks = config.tints.map((tint) => {
    const [red, green, blue] = tint.split(',').map(Number)
    return makeTexture(9, 64, red, green, blue, (x, y) => {
      const line = Math.sin(Math.PI * x) ** 1.7
      const tail = y ** 2.1
      const head = Math.min(1, (1 - y) * 9 + 0.35)
      return line * tail * head
    })
  })

  const pools: Drop[][] = [[], [], []]
  const splashes: Splash[] = []
  const streamRipples: StreamRipple[] = []
  let mask: GlyphMask | undefined
  const wetGlints = createGlintField(() => mask, config.wetGlint.capacity, 44)
  let seed = 61_937
  let imageWidth = 0
  let imageHeight = 0
  let imageX = 0
  let imageY = 0
  let width = 0
  let height = 0
  let rippleBank = 0
  let beamPath: Path2D | null = null

  function random() {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / 4_294_967_296
  }

  function buildPuffs(
    spec: (typeof config.mist)['stream'],
    spots: readonly (readonly [number, number, number])[],
    sprites: HTMLCanvasElement[],
    opacity: number,
  ): MistPuff[] {
    return spots.map(([u, v, spotScale]) => ({
      sprite: sprites[Math.floor(random() * sprites.length)],
      u,
      v,
      widthFrac: Math.min(0.95, between(spec.width) * spotScale),
      aspect: spec.aspect,
      driftAmp: between(spec.driftAmp),
      driftPeriod: between(spec.driftPeriod),
      driftPhase: random() * Math.PI * 2,
      riseAmp: between(spec.riseAmp),
      risePeriod: between(spec.risePeriod),
      risePhase: random() * Math.PI * 2,
      breathePeriod: between(spec.breathe),
      breathePhase: random() * Math.PI * 2,
      alpha: opacity * between([0.85, 1]),
    }))
  }

  const streamPuffs = buildPuffs(
    config.mist.stream,
    streamSpots,
    fogLooks.stream.map(fogSprite),
    config.streamMistOpacity,
  )
  const forestPuffs = buildPuffs(
    config.mist.forest,
    forestSpots,
    fogLooks.forest.map(fogSprite),
    config.forestMistOpacity,
  )
  const hazePuffs = buildPuffs(
    config.mist.haze,
    hazeSpots,
    fogLooks.haze.map(fogSprite),
    config.hazeOpacity,
  )

  function resetDrop(drop: Drop, layer: (typeof config.strata)[number], spread: boolean) {
    drop.x = random() * (width + 80) - 40
    drop.y = spread ? random() * height : -12 - random() * 80
    drop.prevX = drop.x
    drop.prevY = drop.y
    drop.speed = between(layer.speed) * config.rainSpeed
    drop.drift = between([-8, 26])
    drop.slant = Math.tan((between(config.slant) * Math.PI) / 180)
    drop.length = between(layer.length) * config.rainLength
    drop.width = between(layer.width)
    drop.alpha = between(layer.alpha) * config.rainOpacity
    drop.tint = Math.floor(random() * streaks.length)
    drop.collider = random() < layer.collide
  }

  function sizePool(
    drops: Drop[],
    layer: (typeof config.strata)[number],
    nextWidth: number,
    nextHeight: number,
  ) {
    const areaScale = Math.min(1.25, Math.max(0.55, (nextWidth * nextHeight) / 1_296_000))
    const count = Math.min(
      layer.bounds[1],
      Math.max(layer.bounds[0], Math.round(layer.count * areaScale * config.rainDensity)),
    )
    if (drops.length > count) drops.length = count
    while (drops.length < count) {
      const drop: Drop = {
        x: 0,
        y: 0,
        prevX: 0,
        prevY: 0,
        speed: 0,
        drift: 0,
        slant: 0,
        length: 0,
        width: 0,
        alpha: 0,
        tint: 0,
        collider: false,
      }
      resetDrop(drop, layer, true)
      drops.push(drop)
    }
    drops.forEach((drop) => resetDrop(drop, layer, true))
  }

  function spawnSplash(x: number, y: number) {
    const count = Math.round(between(config.splash.drops))
    for (let index = 0; index < count; index++) {
      if (splashes.length >= config.splash.poolSize) break
      splashes.push({
        x,
        y,
        vx: between([-70, 70]),
        vy: between([-95, -25]),
        age: 0,
        life: between(config.splash.life),
        size: between([0.7, 1.5]) * config.rainSplashStrength,
        ring: false,
      })
    }
    if (splashes.length < config.splash.poolSize) {
      splashes.push({
        x,
        y,
        vx: 0,
        vy: 0,
        age: 0,
        life: 0.26,
        size: between([8, 14]) * config.rainSplashStrength,
        ring: true,
      })
    }
  }

  function spawnStreamRipple() {
    if (streamRipples.length >= config.stream.capacity || !imageWidth) return
    const regions = config.stream.regions
    const total = regions.reduce((sum, region) => sum + region.weight, 0)
    let pick = random() * total
    let region = regions[0]
    for (const candidate of regions) {
      pick -= candidate.weight
      if (pick <= 0) {
        region = candidate
        break
      }
    }
    const angle = random() * Math.PI * 2
    const spread = Math.sqrt(random())
    const u = region.u + Math.cos(angle) * region.ru * spread
    const v = region.v + Math.sin(angle) * region.rv * spread
    const x = imageX + u * imageWidth
    const y = imageY + v * imageHeight
    if (x < 4 || x > width - 4 || y < 4 || y > height - 4) return
    const depth = Math.min(1, Math.max(0, (y - imageY) / imageHeight))
    streamRipples.push({
      x,
      y,
      age: 0,
      life: between(config.stream.life),
      radius: between([6, 14]) * (0.6 + depth),
    })
  }

  function drawRays(ctx: CanvasRenderingContext2D, time: number) {
    for (const ray of rays) {
      const sway = Math.sin(time * 0.16 + ray.phase)
      const dx = (ray.endX - ray.x + sway * 0.012) * imageWidth
      const dy = (ray.endY - ray.y) * imageHeight
      const width = ray.width * imageWidth
      ctx.save()
      ctx.globalAlpha = ray.opacity * (0.83 + Math.sin(time * 0.24 + ray.phase) * 0.17)
      ctx.translate(imageX + ray.x * imageWidth, imageY + ray.y * imageHeight)
      ctx.rotate(-Math.atan2(dx, dy))
      ctx.drawImage(beam, -width / 2, 0, width, Math.hypot(dx, dy))
      ctx.restore()
    }
  }

  function buildBeamPath() {
    beamPath = new Path2D()
    for (const ray of rays) {
      const sx = imageX + ray.x * imageWidth
      const sy = imageY + ray.y * imageHeight
      const ex = imageX + ray.endX * imageWidth
      const ey = imageY + ray.endY * imageHeight
      const length = Math.hypot(ex - sx, ey - sy) || 1
      const nx = -(ey - sy) / length
      const ny = (ex - sx) / length
      const half = (ray.width * imageWidth) / 2
      const spread = 2.4
      beamPath.moveTo(sx + nx * half, sy + ny * half)
      beamPath.lineTo(ex + nx * half * spread, ey + ny * half * spread)
      beamPath.lineTo(ex - nx * half * spread, ey - ny * half * spread)
      beamPath.lineTo(sx - nx * half, sy - ny * half)
      beamPath.closePath()
    }
  }

  function puffPlacement(puff: MistPuff, time: number) {
    const drift =
      Math.sin((Math.PI * 2 * time) / puff.driftPeriod + puff.driftPhase) *
      puff.driftAmp *
      config.mistDriftSpeed
    const rise =
      Math.sin((Math.PI * 2 * time) / puff.risePeriod + puff.risePhase) *
      puff.riseAmp *
      config.mistRiseSpeed
    const breathe =
      0.66 + 0.34 * Math.sin((Math.PI * 2 * time) / puff.breathePeriod + puff.breathePhase)
    const puffWidth = puff.widthFrac * imageWidth
    const puffHeight = puffWidth * puff.aspect
    return {
      x: imageX + puff.u * imageWidth - puffWidth / 2 + drift,
      y: imageY + puff.v * imageHeight - puffHeight / 2 - rise,
      width: puffWidth,
      height: puffHeight,
      alpha: puff.alpha * breathe,
    }
  }

  function drawAtmosphereMist(ctx: CanvasRenderingContext2D, time: number) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (const puff of [...hazePuffs, ...forestPuffs, ...streamPuffs]) {
      const placement = puffPlacement(puff, time)
      ctx.globalAlpha = placement.alpha
      ctx.drawImage(puff.sprite, placement.x, placement.y, placement.width, placement.height)
    }
    ctx.restore()
  }

  function drawMistLight(ctx: CanvasRenderingContext2D, time: number) {
    if (!beamPath) return
    ctx.save()
    ctx.clip(beamPath)
    ctx.globalCompositeOperation = 'lighter'
    for (const puff of [...forestPuffs, ...streamPuffs]) {
      const placement = puffPlacement(puff, time)
      ctx.globalAlpha = placement.alpha * config.mist.beamBoost
      ctx.drawImage(puff.sprite, placement.x, placement.y, placement.width, placement.height)
    }
    ctx.restore()
  }

  function drawStreamRipples(ctx: CanvasRenderingContext2D, dt: number) {
    rippleBank += dt * between(config.stream.rate) * config.waterRippleFrequency
    while (rippleBank >= 1) {
      rippleBank -= 1
      spawnStreamRipple()
    }
    ctx.save()
    for (let index = streamRipples.length - 1; index >= 0; index--) {
      const ripple = streamRipples[index]
      ripple.age += dt
      if (ripple.age >= ripple.life) {
        streamRipples.splice(index, 1)
        continue
      }
      const progress = ripple.age / ripple.life
      const radius = ripple.radius * (0.25 + progress * 0.95)
      const alpha = (1 - progress) ** 1.6 * 0.5
      ctx.save()
      ctx.translate(ripple.x, ripple.y)
      ctx.scale(1, config.stream.aspect)
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(232, 247, 255, ${alpha})`
      ctx.lineWidth = 1 + (1 - progress) * 0.8
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, Math.max(0.8, radius * 0.16), 0, Math.PI * 2)
      ctx.fillStyle = `rgba(240, 250, 255, ${alpha * 0.8})`
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
  }

  function updateRain(
    drawing: CanvasRenderingContext2D,
    drops: Drop[],
    layer: (typeof config.strata)[number],
    frame: AtmosphereFrame,
  ) {
    const { time, dt } = frame
    const gust = Math.sin(time * 0.23) * 14 + 30
    const { a, d, e, f } = drawing.getTransform()
    drawing.save()
    for (const drop of drops) {
      drop.prevX = drop.x
      drop.prevY = drop.y
      const horizontal = drop.speed * drop.slant + drop.drift + gust
      drop.x += horizontal * dt
      drop.y += drop.speed * dt

      if (
        drop.collider &&
        mask &&
        drop.y > mask.bounds.top - 60 &&
        drop.y < mask.bounds.bottom + 20 &&
        drop.x > mask.bounds.left - 30 &&
        drop.x < mask.bounds.right + 30
      ) {
        let hit = false
        let hitX = 0
        let hitY = 0
        for (let step = 1; step <= 3; step++) {
          const ratio = step / 3
          const px = drop.prevX + (drop.x - drop.prevX) * ratio
          const py = drop.prevY + (drop.y - drop.prevY) * ratio
          if (mask.alphaAt(px, py) > 90) {
            hit = true
            hitX = px
            hitY = py
            break
          }
        }
        if (hit) {
          spawnSplash(hitX, hitY)
          if (random() < config.wetGlint.chance) {
            wetGlints.spawn(
              hitX,
              hitY,
              between(config.wetGlint.radius),
              between([0.65, 1]) * config.wetGlint.strength,
              '226, 244, 252',
              between(config.wetGlint.life),
              1.45,
            )
          }
          resetDrop(drop, layer, false)
          continue
        }
      }

      if (drop.y > height + drop.length + 8 || drop.x < -90 || drop.x > width + 90)
        resetDrop(drop, layer, false)

      // Moves and turns the drop in one step, because there are hundreds of them.
      const speed = Math.hypot(horizontal, drop.speed)
      const cos = drop.speed / speed
      const sin = -horizontal / speed
      drawing.globalAlpha = drop.alpha
      drawing.setTransform(a * cos, d * sin, -a * sin, d * cos, a * drop.x + e, d * drop.y + f)
      drawing.drawImage(streaks[drop.tint], -drop.width / 2, -drop.length, drop.width, drop.length)
    }
    drawing.restore()
  }

  function drawSplashes(front: CanvasRenderingContext2D, dt: number) {
    for (let index = splashes.length - 1; index >= 0; index--) {
      const splash = splashes[index]
      splash.age += dt
      if (splash.age >= splash.life) {
        splashes.splice(index, 1)
        continue
      }
      const fade = (1 - splash.age / splash.life) ** 1.3
      front.globalAlpha = fade
      if (splash.ring) {
        front.save()
        front.translate(splash.x, splash.y)
        front.scale(1, 0.5)
        front.beginPath()
        front.arc(0, 0, splash.size * (0.4 + (splash.age / splash.life) * 0.9), 0, Math.PI * 2)
        front.strokeStyle = 'rgba(236, 250, 255, 0.7)'
        front.lineWidth = 1
        front.stroke()
        front.restore()
      } else {
        splash.x += splash.vx * dt
        splash.y += splash.vy * dt
        splash.vy += config.splash.gravity * dt
        front.fillStyle = 'rgba(240, 250, 255, 0.85)'
        front.beginPath()
        front.arc(splash.x, splash.y, splash.size, 0, Math.PI * 2)
        front.fill()
      }
    }
    front.globalAlpha = 1
  }

  return {
    resize(nextWidth, nextHeight) {
      if (nextWidth < 1 || nextHeight < 1) return
      width = nextWidth
      height = nextHeight
      const coverScale = Math.max(width / 1600, height / 711)
      imageWidth = 1600 * coverScale
      imageHeight = 711 * coverScale
      imageX = (width - imageWidth) * (width <= 820 && width < height ? 0.42 : 0.5)
      imageY = (height - imageHeight) / 2
      sizePool(pools[0], config.strata[0], width, height)
      sizePool(pools[1], config.strata[1], width, height)
      sizePool(pools[2], config.strata[2], width, height)
      mask = buildGlyphMask(title)
      wetGlints.clear()
      buildBeamPath()
    },

    render(back, front, frame) {
      if (!width || !height) return
      drawRays(back, frame.time)
      drawAtmosphereMist(back, frame.time)
      drawMistLight(back, frame.time)
      drawStreamRipples(back, frame.dt)
      updateRain(back, pools[0], config.strata[0], frame)
      updateRain(back, pools[1], config.strata[1], frame)
      updateRain(front, pools[2], config.strata[2], frame)
      drawSplashes(front, frame.dt)
      wetGlints.render(front, frame.dt)
    },
  }
}
