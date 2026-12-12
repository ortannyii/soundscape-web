import type { AtmosphereSystem } from './atmosphereTypes'
import { between, environmentConfig } from './environmentConfig'
import { buildGlyphMask, createGlintField, type GlyphMask } from './typographyMask'

const config = environmentConfig.meteor
const white = '233,240,255'
const palePurple = '216,180,254'

type MeteorKind = 'primary' | 'secondary'

interface Meteor {
  active: boolean
  kind: MeteorKind
  age: number
  life: number
  startX: number
  startY: number
  endX: number
  endY: number
  plane: number
  tail: number
  width: number
  brightness: number
  color: string
  guided: boolean
  glintTimer: number
  crossingGlint: boolean
  targetX: number
  targetY: number
  sparkAt: number
  sparked: boolean
}

interface Spark {
  active: boolean
  front: boolean
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  alpha: number
  color: string
}

export function createMeteorShowerSystem(title: HTMLElement | null): AtmosphereSystem {
  const meteors: Meteor[] = Array.from({ length: config.poolSize }, () => ({
    active: false,
    kind: 'secondary',
    age: 0,
    life: 0,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    plane: 1,
    tail: 0,
    width: 0,
    brightness: 0,
    color: white,
    guided: false,
    glintTimer: 0,
    crossingGlint: true,
    targetX: 0,
    targetY: 0,
    sparkAt: Infinity,
    sparked: true,
  }))
  const sparks: Spark[] = Array.from({ length: config.sparks.poolSize }, () => ({
    active: false,
    front: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0,
    size: 1,
    alpha: 1,
    color: white,
  }))
  let mask: GlyphMask | undefined
  const glints = createGlintField(() => mask, config.reflection.maxGlints, 108)
  let started = false
  let nextPrimary = 0
  let nextSecondary = 0
  let nextDuo = 0
  const duoQueue: { at: number; kind: MeteorKind }[] = []

  const countActive = () =>
    meteors.reduce((sum, meteor) => sum + (meteor.active ? 1 : 0), 0)
  const hasPrimary = () =>
    meteors.some((meteor) => meteor.active && meteor.kind === 'primary')

  function launch(kind: MeteorKind, width: number, height: number, forceGuided = false) {
    if (countActive() >= config.maxActiveMeteors) return
    const meteor = meteors.find((item) => !item.active)
    if (!meteor) return

    const kindConfig = config[kind]
    // One coherent direction for every meteor: top-left → bottom-right.
    const angle =
      ((config.mainDirection +
        between([-config.directionVariation, config.directionVariation])) *
        Math.PI) /
      180
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)

    let guided =
      kind === 'primary' &&
      (forceGuided || Math.random() < config.primary.guidedChance) &&
      Boolean(mask)
    let startX = 0
    let startY = 0
    let endX = 0
    let endY = 0
    let plane = 0

    if (guided && mask) {
      let accepted = false
      for (let attempt = 0; attempt < 8 && !accepted; attempt++) {
        const anchor = mask.randomAnchor()
        if (!anchor) break
        const enterY = between([-70, -24])
        const travel = (anchor.y - enterY) / dy
        const candidateX = anchor.x - dx * travel
        if (candidateX < -width * 0.55 || candidateX > width * 1.1) continue
        const beyond = between([170, 300])
        startX = candidateX
        startY = enterY
        endX = anchor.x + dx * beyond
        endY = anchor.y + dy * beyond
        plane = travel / (travel + beyond)
        meteor.targetX = anchor.x
        meteor.targetY = anchor.y
        accepted = true
      }
      guided = accepted
    }

    if (!guided) {
      const spanScale = height / 900
      if (kind === 'primary') {
        startX = between([-0.08, 0.78]) * width
        startY = between([-36, height * 0.04])
        const span = (between([0.5, 0.7]) * height) / dy
        endX = startX + dx * span
        endY = startY + dy * span
        plane = between([0.42, 0.6])
      } else {
        // Secondary meteors stay in the sky band so the title keeps its stage.
        const limit = mask ? mask.bounds.top - 90 : height * 0.32
        startX = between([-0.15, 0.85]) * width
        startY = between([-30, height * 0.03])
        const maxSpan = Math.max(150, (limit - startY) / dy)
        const span = Math.min(between([230, 380]) * spanScale, maxSpan)
        endX = startX + dx * span
        endY = startY + dy * span
        plane = Math.random() < 0.5 ? 0 : 1
      }
    }

    meteor.active = true
    meteor.kind = kind
    meteor.startX = startX
    meteor.startY = startY
    meteor.endX = endX
    meteor.endY = endY
    meteor.plane = plane
    meteor.age = 0
    meteor.life = between(kindConfig.life)
    meteor.tail = between(kindConfig.tail) * config.meteorTrailLength
    meteor.width = between(kindConfig.width)
    meteor.brightness = between(kindConfig.brightness) * config.meteorBrightness
    meteor.color = kind === 'primary' && Math.random() < 0.38 ? palePurple : white
    meteor.guided = guided
    meteor.glintTimer = 0
    meteor.crossingGlint = false
    meteor.sparkAt =
      kind === 'primary' && Math.random() < config.sparks.chance
        ? meteor.life * between([0.2, 0.55])
        : Infinity
    meteor.sparked = false
  }

  function drawMeteor(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    meteor: Meteor,
    dt: number,
  ) {
    const progress = meteor.age / meteor.life
    const dx = meteor.endX - meteor.startX
    const dy = meteor.endY - meteor.startY
    const distance = Math.hypot(dx, dy) || 1
    const tailFraction = Math.min(1, meteor.tail / distance)
    const tailStart = Math.max(0, progress - tailFraction)
    const headX = meteor.startX + dx * progress
    const headY = meteor.startY + dy * progress
    const alpha = Math.min(1, progress / 0.08, (1 - progress) / 0.18) * meteor.brightness
    if (alpha <= 0.01) return

    function segment(context: CanvasRenderingContext2D, from: number, to: number) {
      if (to <= from) return
      const x1 = meteor.startX + dx * from
      const y1 = meteor.startY + dy * from
      const x2 = meteor.startX + dx * to
      const y2 = meteor.startY + dy * to
      const gradient = context.createLinearGradient(x1, y1, x2, y2)
      gradient.addColorStop(0, `rgba(${meteor.color}, 0)`)
      gradient.addColorStop(0.55, `rgba(${meteor.color}, ${alpha * 0.28})`)
      gradient.addColorStop(0.86, `rgba(${meteor.color}, ${alpha * 0.7})`)
      gradient.addColorStop(1, `rgba(248, 246, 255, ${alpha})`)
      context.strokeStyle = gradient
      context.lineWidth = meteor.width * 2.4
      context.globalAlpha = 0.16 * config.meteorGlow
      context.beginPath()
      context.moveTo(x1, y1)
      context.lineTo(x2, y2)
      context.stroke()
      context.globalAlpha = 1
      context.lineWidth = meteor.width
      context.beginPath()
      context.moveTo(x1, y1)
      context.lineTo(x2, y2)
      context.stroke()
      context.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.85})`
      context.lineWidth = Math.max(0.5, meteor.width * 0.36)
      context.beginPath()
      context.moveTo(x1, y1)
      context.lineTo(x2, y2)
      context.stroke()
    }

    const backEnd = Math.min(progress, meteor.plane)
    const frontStart = Math.max(tailStart, meteor.plane)
    if (backEnd > tailStart) segment(back, tailStart, backEnd)
    if (progress > frontStart) segment(front, frontStart, progress)

    const head = progress < meteor.plane ? back : front
    const radius = 3.5 + meteor.width * 3.5 * config.meteorGlow
    const halo = head.createRadialGradient(headX, headY, 0, headX, headY, radius)
    halo.addColorStop(0, `rgba(252, 252, 255, ${alpha})`)
    halo.addColorStop(0.22, `rgba(${meteor.color}, ${alpha * 0.8})`)
    halo.addColorStop(0.55, `rgba(${meteor.color}, ${alpha * 0.22})`)
    halo.addColorStop(1, `rgba(${meteor.color}, 0)`)
    head.fillStyle = halo
    head.fillRect(headX - radius, headY - radius, radius * 2, radius * 2)

    if (meteor.guided && mask) {
      meteor.glintTimer -= dt
      if (meteor.glintTimer <= 0 && mask.contains(headX, headY, 30)) {
        glints.spawn(
          headX,
          headY,
          between(config.reflection.radius),
          between([0.5, 0.85]) * config.meteorTextReflectionStrength,
          meteor.color,
          between(config.reflection.decay),
          1.2,
        )
        meteor.glintTimer = 0.06
      }
      if (!meteor.crossingGlint && progress >= meteor.plane) {
        meteor.crossingGlint = true
        glints.spawn(
          meteor.targetX,
          meteor.targetY,
          between(config.reflection.radius),
          between([0.7, 1]) * config.meteorTextReflectionStrength,
          meteor.color,
          between(config.reflection.decay),
          1.15,
        )
      }
    }

    if (!meteor.sparked && progress >= meteor.sparkAt) {
      meteor.sparked = true
      const count = Math.round(between(config.sparks.count))
      for (let index = 0; index < count; index++) {
        const spark = sparks.find((item) => !item.active)
        if (!spark) break
        spark.active = true
        spark.front = progress >= meteor.plane
        spark.x = headX
        spark.y = headY
        spark.vx = (-dx / distance) * between([20, 70]) + between([-55, 55])
        spark.vy = (-dy / distance) * between([20, 70]) + between([-45, 25])
        spark.age = 0
        spark.life = between(config.sparks.life)
        spark.size = between([0.8, 1.6])
        spark.alpha = between([0.5, 0.95])
        spark.color = meteor.color
      }
    }
  }

  return {
    resize(width, height) {
      if (width < 1 || height < 1) return
      mask = buildGlyphMask(title)
      glints.clear()
    },

    render(back, front, { width, height, time, dt }) {
      if (!width || !height) return
      if (!started) {
        started = true
        // Cinematic opening: one primary meteor first, then a quiet sky.
        launch('primary', width, height, true)
        nextPrimary = time + between(config.primaryMeteorInterval)
        nextSecondary = time + between(config.secondaryMeteorInterval)
        nextDuo = time + between(config.duoEvery)
      }
      for (let index = duoQueue.length - 1; index >= 0; index--) {
        if (duoQueue[index].at <= time) {
          launch(duoQueue[index].kind, width, height)
          duoQueue.splice(index, 1)
        }
      }
      if (time >= nextPrimary) {
        if (!hasPrimary()) {
          launch('primary', width, height)
          nextPrimary = time + between(config.primaryMeteorInterval)
        } else {
          nextPrimary = time + 0.5
        }
      }
      if (time >= nextSecondary) {
        if (countActive() < 2) launch('secondary', width, height)
        nextSecondary = time + between(config.secondaryMeteorInterval)
      }
      if (time >= nextDuo) {
        if (countActive() <= 1 && !hasPrimary()) {
          launch('primary', width, height, true)
          duoQueue.push({ at: time + between([0.2, 0.45]), kind: 'secondary' })
        }
        nextDuo = time + between(config.duoEvery)
      }

      back.save()
      front.save()
      back.lineCap = front.lineCap = 'round'
      for (const meteor of meteors) {
        if (!meteor.active) continue
        meteor.age += dt
        if (meteor.age >= meteor.life) {
          meteor.active = false
          continue
        }
        drawMeteor(back, front, meteor, dt)
      }
      for (const spark of sparks) {
        if (!spark.active) continue
        spark.age += dt
        if (spark.age >= spark.life) {
          spark.active = false
          continue
        }
        spark.x += spark.vx * dt
        spark.y += spark.vy * dt
        spark.vy += 90 * dt
        const fade = Math.pow(1 - spark.age / spark.life, 1.4)
        const context = spark.front ? front : back
        context.fillStyle = `rgba(${spark.color}, ${spark.alpha * fade})`
        context.beginPath()
        context.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2)
        context.fill()
      }
      glints.render(front, dt)
      front.restore()
      back.restore()
    },
  }
}
