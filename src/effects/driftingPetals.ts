import type { CursorField } from './cursorField'

export interface PetalJourney {
  readonly time: number
  readonly originX: number
  readonly originY: number
  readonly radius: number
}

export interface PetalFrame {
  time: number
  delta: number
  burst: number
  cursor: CursorField
  journey?: PetalJourney
}

export interface DriftingPetals {
  resize(width: number, height: number, pixelRatio: number): void
  render(frame: PetalFrame): void
  readonly absorbed: number
  readonly total: number
  dispose(): void
}

type ParticleMode = 'ambient' | 'pointer-active' | 'converging' | 'vortex' | 'absorbing' | 'finished'

interface Petal {
  x: number
  y: number
  z: number
  angle: number
  spin: number
  flip: number
  phase: number
  sway: number
  swayRate: number
  speed: number
  shade: number
  gustX: number
  gustY: number
  baseX: number
  baseY: number
  vx: number
  vy: number
  targetX: number
  targetY: number
  brightness: number
  life: number
  attractionStrength: number
  angularVelocity: number
  orbitRadius: number
  phaseOffset: number
  spiralDirection: 1 | -1
  delay: number
  engaged: boolean
  absorbed: boolean
  trailX: number
  trailY: number
  ox: number
  oy: number
  ivx: number
  ivy: number
  influence: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  span: number
  size: number
  tone: number
}

const colors = [
  ['#c93a7c', '#ffc2de'],
  ['#d8466e', '#ffd0d9'],
  ['#7c4ad0', '#e0cbff'],
  ['#e2804a', '#ffdcb4'],
  ['#b0378f', '#ffb3e0'],
] as const
const sparkTones = ['#c79bff', '#f5a3d8', '#a67cff', '#fdf4ff'] as const
const blurs = [0, 1.5, 3.5, 7]
const cell = 128
const petalSize = 64
const sparkSize = 24
const vortexAt = 0.45
const absorbAt = 0.9
const gatherEnd = 1.5
const failsafeAt = 1.72
const wakeSpeed = 380
const turn = Math.PI * 2

function smooth(value: number) {
  const p = Math.max(0, Math.min(1, value))
  return p * p * (3 - 2 * p)
}

function createAtlas(): HTMLCanvasElement | undefined {
  const atlas = document.createElement('canvas')
  atlas.width = cell * colors.length
  atlas.height = cell * blurs.length
  const ctx = atlas.getContext('2d')
  if (!ctx) return

  for (const [row, blur] of blurs.entries()) {
    for (const [column, [deep, light]] of colors.entries()) {
      ctx.save()
      ctx.translate((column + 0.5) * cell, (row + 0.5) * cell)
      ctx.filter = blur ? `blur(${blur}px)` : 'none'
      ctx.scale(petalSize, petalSize)

      const gradient = ctx.createLinearGradient(0, -0.49, 0, 0.46)
      gradient.addColorStop(0, light)
      gradient.addColorStop(0.38, light)
      gradient.addColorStop(1, deep)
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.moveTo(-0.045, -0.44)
      ctx.lineTo(0, -0.36)
      ctx.lineTo(0.045, -0.44)
      ctx.bezierCurveTo(0.33, -0.61, 0.36, -0.19, 0.26, 0.05)
      ctx.bezierCurveTo(0.18, 0.26, 0.08, 0.35, 0.01, 0.45)
      ctx.bezierCurveTo(-0.1, 0.32, -0.24, 0.21, -0.32, -0.02)
      ctx.bezierCurveTo(-0.41, -0.28, -0.31, -0.58, -0.045, -0.44)
      ctx.closePath()
      ctx.fill()

      ctx.strokeStyle = `${deep}55`
      ctx.lineWidth = 0.018
      ctx.beginPath()
      ctx.moveTo(0.01, 0.37)
      ctx.quadraticCurveTo(-0.055, 0.03, -0.01, -0.27)
      ctx.stroke()
      ctx.restore()
    }
  }

  return atlas
}

function createSparkAtlas(): HTMLCanvasElement | undefined {
  const atlas = document.createElement('canvas')
  atlas.width = sparkSize * sparkTones.length
  atlas.height = sparkSize
  const ctx = atlas.getContext('2d')
  if (!ctx) return

  for (const [index, color] of sparkTones.entries()) {
    const center = (index + 0.5) * sparkSize
    const gradient = ctx.createRadialGradient(center, 12, 0, center, 12, 12)
    gradient.addColorStop(0, '#fffaf6')
    gradient.addColorStop(0.25, color)
    gradient.addColorStop(0.6, `${color}55`)
    gradient.addColorStop(1, `${color}00`)
    ctx.fillStyle = gradient
    ctx.fillRect(index * sparkSize, 0, sparkSize, sparkSize)
  }
  return atlas
}

export function createDriftingPetals(canvas: HTMLCanvasElement): DriftingPetals | undefined {
  const output = canvas.getContext('2d')
  const sprites = createAtlas()
  const sparkSprites = createSparkAtlas()
  if (!output || !sprites || !sparkSprites) return
  const ctx = output
  const atlas = sprites
  const sparkAtlas = sparkSprites

  let petals: Petal[] = []
  const sparks: Spark[] = []
  let sparkCount = 0
  let sparkLimit = 110
  let lastPointerX = 0
  let lastPointerY = 0
  let pointerKnown = false
  let lastRippleId = 0
  let width = 0
  let height = 0
  let sizeScale = 1
  let absorbedCount = 0
  let seed = 88753

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  function reset(petal: Petal, onScreen: boolean) {
    const column = random()
    const side = random() < 0.5 ? 0 : 0.76
    petal.x = (column < 0.64 ? side + random() * 0.24 : random()) * width
    petal.y = onScreen ? random() * height : -50 - random() * 170
    petal.angle = random() * Math.PI * 2
    petal.gustX = 0
    petal.gustY = 0
    petal.ox = 0
    petal.oy = 0
    petal.ivx = 0
    petal.ivy = 0
    petal.influence = 0
    return petal
  }

  function newPetal() {
    const z = random()
    return reset(
      {
        x: 0,
        y: 0,
        z,
        angle: 0,
        spin: (random() - 0.5) * 1.4,
        flip: 1.2 + random() * 2.2,
        phase: random() * Math.PI * 2,
        sway: 12 + random() * 27,
        swayRate: 0.5 + random() * 0.85,
        speed: 17 + z * 37 + random() * 9,
        shade: Math.floor(random() * colors.length),
        gustX: 0,
        gustY: 0,
        baseX: 0,
        baseY: 0,
        vx: 0,
        vy: 0,
        targetX: 0,
        targetY: 0,
        brightness: 1,
        life: 1,
        attractionStrength: 0.6 + z * 0.7,
        angularVelocity: 0.6 + random() * 0.9,
        orbitRadius: 0.45 + random() * 0.75,
        phaseOffset: random() * Math.PI * 2,
        spiralDirection: random() < 0.84 ? 1 : -1,
        delay: z * 0.2 + random() * 0.1,
        engaged: false,
        absorbed: false,
        trailX: 0,
        trailY: 0,
        ox: 0,
        oy: 0,
        ivx: 0,
        ivy: 0,
        influence: 0,
      },
      true,
    )
  }

  function spawnSpark(x: number, y: number, vx: number, vy: number, span: number, size: number) {
    if (sparkCount >= sparkLimit) return
    let spark = sparks[sparkCount]
    if (!spark) {
      spark = { x: 0, y: 0, vx: 0, vy: 0, life: 0, span: 1, size: 2, tone: 0 }
      sparks.push(spark)
    }
    sparkCount++
    spark.x = x
    spark.y = y
    spark.vx = vx
    spark.vy = vy
    spark.life = 0
    spark.span = span
    spark.size = size
    spark.tone = random() < 0.12 ? 3 : Math.floor(random() * 3)
  }

  function emitWake(cursor: CursorField, strength: number) {
    const pointerX = cursor.x * width
    const pointerY = cursor.y * height
    const velocityX = cursor.velocityX * width
    const velocityY = cursor.velocityY * height
    const speed = Math.hypot(velocityX, velocityY)
    // While the field is idle, forget the old position so the first flick does not
    // paint a streak across the whole stage.
    if (strength < 0.05) {
      pointerKnown = false
      return
    }
    if (speed < wakeSpeed) {
      lastPointerX = pointerX
      lastPointerY = pointerY
      pointerKnown = true
      return
    }
    if (!pointerKnown) {
      lastPointerX = pointerX
      lastPointerY = pointerY
      pointerKnown = true
      return
    }

    const directionX = velocityX / speed
    const directionY = velocityY / speed
    const emit = Math.min(4, speed / 700) * cursor.motion
    const count = Math.floor(emit + random())
    for (let index = 0; index < count; index++) {
      const along = random()
      const spread = (random() - 0.5) * 26
      const carry = speed * (0.1 + random() * 0.14)
      spawnSpark(
        lastPointerX + (pointerX - lastPointerX) * along - directionY * spread,
        lastPointerY + (pointerY - lastPointerY) * along + directionX * spread,
        directionX * carry - directionY * spread * 2.2,
        directionY * carry + directionX * spread * 2.2,
        0.4 + random() * 0.5,
        1.6 + random() * 3.2,
      )
    }
    lastPointerX = pointerX
    lastPointerY = pointerY
  }

  function emitRippleRing(cursor: CursorField) {
    for (const ripple of cursor.ripples) {
      if (ripple.id === lastRippleId || ripple.age > 0.2) continue
      lastRippleId = ripple.id
      const count = Math.round(18 * cursor.motion)
      const angle = random() * turn
      for (let index = 0; index < count; index++) {
        const direction = angle + (index / count) * turn + (random() - 0.5) * 0.2
        const speed = 110 + random() * 190
        spawnSpark(
          ripple.x * width + Math.cos(direction) * 6,
          ripple.y * height + Math.sin(direction) * 6,
          Math.cos(direction) * speed,
          Math.sin(direction) * speed,
          0.45 + random() * 0.35,
          1.8 + random() * 2.6,
        )
      }
    }
  }

  function drawSparks(delta: number) {
    const damping = Math.exp(-delta * 2.6)
    ctx.globalCompositeOperation = 'lighter'
    for (let index = sparkCount - 1; index >= 0; index--) {
      const spark = sparks[index]
      spark.life += delta
      if (spark.life >= spark.span) {
        sparkCount--
        sparks[index] = sparks[sparkCount]
        sparks[sparkCount] = spark
        continue
      }
      spark.vx *= damping
      spark.vy *= damping
      spark.x += spark.vx * delta
      spark.y += spark.vy * delta
      const remaining = 1 - spark.life / spark.span
      const radius = spark.size * (0.6 + 0.4 * remaining) * 2
      ctx.globalAlpha = Math.min(1, remaining * remaining * 0.9)
      ctx.drawImage(
        sparkAtlas,
        spark.tone * sparkSize,
        0,
        sparkSize,
        sparkSize,
        spark.x - radius,
        spark.y - radius,
        radius * 2,
        radius * 2,
      )
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  function drawRippleRings(cursor: CursorField) {
    ctx.globalCompositeOperation = 'lighter'
    for (const ripple of cursor.ripples) {
      const radius = ripple.age * cursor.rippleReach * height
      const alpha = (1 - ripple.age) ** 2 * 0.32 * ripple.strength
      if (alpha <= 0.004) continue
      ctx.strokeStyle = '#e7c8ff'
      ctx.beginPath()
      ctx.arc(ripple.x * width, ripple.y * height, radius, 0, turn)
      ctx.globalAlpha = alpha * 0.4
      ctx.lineWidth = 8
      ctx.stroke()
      ctx.globalAlpha = alpha
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  function modeOf(petal: Petal, journeyTime: number, pointerStrength: number): ParticleMode {
    if (petal.absorbed) return 'finished'
    if (journeyTime < 0) return pointerStrength > 0.02 ? 'pointer-active' : 'ambient'
    if (journeyTime < vortexAt) return 'converging'
    if (journeyTime < absorbAt) return 'vortex'
    return 'absorbing'
  }

  function stamp(
    petal: Petal,
    x: number,
    y: number,
    scale: number,
    opacity: number,
    flip: number,
  ) {
    const blur = petal.z > 0.88 ? 3 : petal.z > 0.73 ? 2 : petal.z < 0.15 ? 1 : 0
    const size = (8 + petal.z ** 2 * 33) * sizeScale * (cell / petalSize) * scale
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(petal.angle)
    ctx.scale(0.25 + flip * 0.75, 1)
    ctx.globalAlpha = Math.min(1, opacity)
    ctx.drawImage(
      atlas,
      petal.shade * cell,
      blur * cell,
      cell,
      cell,
      -size / 2,
      -size / 2,
      size,
      size,
    )
    ctx.restore()
  }

  return {
    get absorbed() {
      return absorbedCount
    },
    get total() {
      return petals.length
    },

    resize(nextWidth, nextHeight, pixelRatio) {
      if (nextWidth <= 0 || nextHeight <= 0) return

      const dpr = Math.min(2, pixelRatio)
      canvas.width = Math.round(nextWidth * dpr)
      canvas.height = Math.round(nextHeight * dpr)
      ctx.setTransform(canvas.width / nextWidth, 0, 0, canvas.height / nextHeight, 0, 0)

      sizeScale = nextWidth < 600 ? 0.73 : 1
      sparkLimit = nextWidth < 600 ? 48 : 110
      const total = Math.min(46, Math.max(24, Math.round((nextWidth * nextHeight) / 26000)))
      if (width && height) {
        for (const petal of petals) {
          petal.x *= nextWidth / width
          petal.y *= nextHeight / height
        }
      }
      width = nextWidth
      height = nextHeight
      sparkCount = 0
      pointerKnown = false
      petals = petals.slice(0, total)
      while (petals.length < total) petals.push(newPetal())
    },

    render({ time, delta, burst, cursor, journey }) {
      if (!width || !height) return
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'source-over'

      const journeyTime = journey?.time ?? -1
      const travelling = journeyTime >= 0
      const strength = travelling ? 0 : cursor.strength
      const dwell = travelling ? 0 : cursor.dwell
      const damping = 1 - Math.exp(-delta * 3.2)
      const steer = 1 - Math.exp(-delta * 6)
      const influenceRate = 1 - Math.exp(-delta * 9)
      const fieldRadius = cursor.fieldRadius * height
      const coreRadius = cursor.coreRadius * height
      const pointerX = cursor.x * width
      const pointerY = cursor.y * height
      const targetX = (journey?.originX ?? 0.5) * width
      const targetY = (journey?.originY ?? 0.5) * height
      const edge = Math.max(10, (journey?.radius ?? 0.06) * height)

      if (!travelling) {
        absorbedCount = 0
        for (const petal of petals) {
          petal.engaged = false
          petal.absorbed = false
          petal.brightness = 1
          petal.life = 1
        }
        emitWake(cursor, strength)
        emitRippleRing(cursor)
      } else {
        pointerKnown = false
      }

      for (const petal of petals) {
        const mode = modeOf(petal, journeyTime, strength)
        if (mode === 'finished') continue

        if (!travelling || journeyTime <= petal.delay) {
          const side = (petal.x / width - 0.5) * 2
          const vertical = Math.min(1, Math.max(-1, (petal.y / height - 0.5) * 2))
          const depth = 0.38 + petal.z * 0.62
          petal.gustX += (side * 245 * depth * burst - petal.gustX) * damping
          petal.gustY += (vertical * petal.speed * 0.8 * depth * burst - petal.gustY) * damping
          petal.x += petal.gustX * delta
          petal.y += (petal.speed * (1 + burst * 0.62) + petal.gustY) * delta
          petal.angle += petal.spin * delta

          if (petal.y > height + 70 || petal.x < -94 || petal.x > width + 94) {
            reset(petal, false)
          }

          // The cursor only ever steers an offset on top of the drift, so the petal keeps
          // its own trajectory and settles back onto it once the field lets go.
          const dx = petal.x + petal.ox - pointerX
          const dy = petal.y + petal.oy - pointerY
          const distance = Math.hypot(dx, dy) || 1
          const reach = strength * (1 - smooth(distance / fieldRadius))
          petal.influence += (reach - petal.influence) * influenceRate
          const core = 1 - smooth((distance - coreRadius * 0.55) / (coreRadius * 0.45))
          const vortex = 1 - smooth(distance / (fieldRadius * 0.55))
          const inward = petal.influence * Math.max(0, distance - coreRadius * 0.85) * 2.2 * (1 - 0.75 * core)
          const orbit =
            petal.influence *
            (30 + 78 * dwell * vortex) *
            (0.35 + 0.65 * (1 - core)) *
            petal.spiralDirection
          const nx = dx / distance
          const ny = dy / distance
          let wantX = -nx * inward - ny * orbit - petal.ox * 1.3
          let wantY = -ny * inward + nx * orbit - petal.oy * 1.3

          for (const ripple of cursor.ripples) {
            const rx = petal.x + petal.ox - ripple.x * width
            const ry = petal.y + petal.oy - ripple.y * height
            const rd = Math.hypot(rx, ry) || 1
            const band = Math.exp(-(((rd - ripple.age * cursor.rippleReach * height) / (20 + 26 * ripple.age)) ** 2))
            const kick = band * (1 - ripple.age) ** 2 * ripple.strength * 2400 * delta
            wantX += (rx / rd) * kick
            wantY += (ry / rd) * kick
          }

          petal.ivx += (wantX - petal.ivx) * steer
          petal.ivy += (wantY - petal.ivy) * steer
          petal.ox += petal.ivx * delta
          petal.oy += petal.ivy * delta

          const sway = Math.sin(time * petal.swayRate + petal.phase) * petal.sway * sizeScale
          const parallax = 3 + 9 * petal.z
          const x = petal.x + sway + petal.ox - cursor.parallaxX * 2 * parallax
          const y = petal.y + petal.oy - cursor.parallaxY * 2 * parallax

          const flip = Math.abs(Math.cos(time * petal.flip + petal.phase))
          const centerDistance = Math.hypot((x / width - 0.5) * 2.9, (y / height - 0.5) * 3.5)
          const centralFade = 0.25 + 0.75 * Math.min(1, centerDistance)
          const opacity =
            (0.51 + 0.28 * petal.z) * (0.49 + 0.51 * flip) * centralFade * (1 + 0.35 * petal.influence)
          stamp(petal, x, y, 1, opacity, flip)
          petal.trailX = x
          petal.trailY = y
          continue
        }

        if (!petal.engaged) {
          // Take over from the live ambient state so the handover never jumps.
          petal.engaged = true
          petal.baseX = petal.trailX
          petal.baseY = petal.trailY
          petal.x = petal.trailX
          petal.y = petal.trailY
          petal.vx = petal.gustX
          petal.vy = petal.speed + petal.gustY
        }

        petal.targetX = targetX
        petal.targetY = targetY
        const dx = targetX - petal.x
        const dy = targetY - petal.y
        const distance = Math.hypot(dx, dy) || 1
        const nx = dx / distance
        const ny = dy / distance
        const progress = Math.min(1, (journeyTime - petal.delay) / (gatherEnd - petal.delay))
        const orbit = petal.orbitRadius * edge * 3
        const inside = 1 - Math.min(1, distance / orbit)
        const dive = Math.max(0, Math.min(1, (progress - 0.55) / 0.45))
        const diveEase = dive * dive * (3 - 2 * dive)
        const radial =
          petal.attractionStrength * distance * (0.8 + 3.4 * progress * progress) * (1 - 0.5 * inside) +
          diveEase * distance * 5.5
        // The swirl fades out close to the button so the last stretch is a dive, not an orbit.
        const swirl = Math.min(1, distance / (edge * 4)) * (1 - 0.9 * diveEase)
        const tangential =
          petal.angularVelocity *
          (distance * 0.85 + 70) *
          (0.3 + 1.5 * progress) *
          swirl *
          (1 + 0.25 * Math.sin(time * 5 + petal.phaseOffset))
        const transitionSteer = 1 - Math.exp(-(2.4 + 5 * progress) * delta)
        petal.vx += (nx * radial - ny * tangential * petal.spiralDirection - petal.vx) * transitionSteer
        petal.vy += (ny * radial + nx * tangential * petal.spiralDirection - petal.vy) * transitionSteer
        petal.trailX = petal.x
        petal.trailY = petal.y
        petal.x += petal.vx * delta
        petal.y += petal.vy * delta
        petal.angle += petal.spin * delta * (1 + 3 * progress)

        const near = 1 - Math.min(1, distance / (edge * 1.6))
        petal.life = Math.min(1, distance / edge)
        petal.brightness = 1 + 1.8 * near * near

        if (distance < edge * 0.8 || journeyTime >= failsafeAt) {
          petal.absorbed = true
          absorbedCount++
          continue
        }

        const fade = 0.35 + 0.65 * Math.min(1, petal.life * 1.4)
        const scale = 0.35 + 0.65 * petal.life
        const opacity = (0.55 + 0.35 * petal.z) * fade
        const flip = Math.abs(Math.cos(time * petal.flip + petal.phase))
        ctx.globalCompositeOperation = petal.brightness > 1.15 ? 'lighter' : 'source-over'
        if (mode !== 'converging') {
          stamp(petal, petal.trailX, petal.trailY, scale * 0.86, opacity * 0.34, flip)
        }
        stamp(petal, petal.x, petal.y, scale, opacity * Math.min(1.5, petal.brightness), flip)
      }

      drawSparks(delta)
      if (!travelling) drawRippleRings(cursor)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },

    dispose() {
      ctx.clearRect(0, 0, width, height)
      atlas.width = 0
      sparkAtlas.width = 0
      petals.length = 0
      sparks.length = 0
      sparkCount = 0
      absorbedCount = 0
      width = 0
      height = 0
    },
  }
}
