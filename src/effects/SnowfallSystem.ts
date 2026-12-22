import type { AtmosphereFrame, AtmosphereSystem } from './atmosphereTypes'
import { between, environmentConfig } from './environmentConfig'
import { buildGlyphMask, type GlyphMask } from './typographyMask'

const config = environmentConfig.snow
const tile = 40
const rippleDuration = 0.7
const tints = [
  { core: '#ffffff', mid: '246,250,255', edge: '214,232,252' },
  { core: '#f6faff', mid: '234,243,255', edge: '204,224,250' },
  { core: '#eaf3ff', mid: '224,240,255', edge: '192,216,246' },
  { core: '#dcebff', mid: '214,232,255', edge: '182,208,244' },
] as const

interface Flake {
  x: number
  y: number
  size: number
  alpha: number
  fall: number
  drift: number
  phase: number
  flutter: number
  wind: number
  tint: number
  soft: number
  collide: boolean
  bounce: number
  kickX: number
  kickY: number
}

interface SnowPile {
  x: number
  y: number
  size: number
  tint: number
  alpha: number
  age: number
  life: number
}

interface Shed {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  tint: number
  age: number
  life: number
}

function createAtlas() {
  const atlas = document.createElement('canvas')
  atlas.width = tile * tints.length * 2
  atlas.height = tile
  const drawing = atlas.getContext('2d')
  if (!drawing) return

  tints.forEach((tint, tintIndex) => {
    for (let soft = 0; soft < 2; soft++) {
      const index = tintIndex * 2 + soft
      const cx = (index + 0.5) * tile
      const cy = tile / 2
      const radius = tile * (soft ? 0.44 : 0.34)
      const gradient = drawing.createRadialGradient(cx - 1, cy - 1.4, 0, cx, cy, radius)
      gradient.addColorStop(0, tint.core)
      gradient.addColorStop(soft ? 0.34 : 0.42, `rgba(${tint.mid}, 0.9)`)
      gradient.addColorStop(soft ? 0.7 : 0.64, `rgba(${tint.edge}, ${soft ? 0.4 : 0.48})`)
      gradient.addColorStop(1, `rgba(${tint.edge}, 0)`)
      drawing.fillStyle = gradient
      drawing.filter = soft ? 'blur(1.6px)' : 'none'
      drawing.beginPath()
      drawing.arc(cx, cy, radius, 0, Math.PI * 2)
      drawing.fill()
      drawing.filter = 'none'
    }
  })

  return atlas
}

export function createSnowfallSystem(title: HTMLElement | null): AtmosphereSystem {
  const atlas = createAtlas()
  const pools: Flake[][] = [[], [], []]
  const piles: SnowPile[] = []
  const sheds: Shed[] = []
  let mask: GlyphMask | undefined
  let width = 0
  let height = 0
  let gustAt = 0
  let gustStart = -1
  let gustDuration = 1
  let gustStrength = 0
  let gustDirection = 1
  let initialized = false

  function recycle(flake: Flake) {
    flake.x = Math.random() * width
    flake.y = -8 - Math.random() * 90
    flake.kickX = 0
    flake.kickY = 0
    flake.bounce = 0
  }

  function spawnShed(pile: SnowPile, vx: number, vy: number) {
    if (sheds.length >= 80) return
    sheds.push({
      x: pile.x,
      y: pile.y,
      vx,
      vy,
      size: Math.max(1.6, pile.size * 1.5),
      alpha: Math.min(1, pile.alpha * 1.3),
      tint: pile.tint,
      age: 0,
      life: between([1.4, 2.6]),
    })
  }

  function resize(nextWidth: number, nextHeight: number) {
    if (nextWidth < 1 || nextHeight < 1) return

    const density =
      Math.min(
        1.3,
        Math.max(0.6, Math.sqrt((nextWidth * nextHeight) / config.referenceArea)),
      ) * config.snowDensity
    const scaleX = width ? nextWidth / width : 1
    const scaleY = height ? nextHeight / height : 1
    width = nextWidth
    height = nextHeight

    config.strata.forEach((layer, index) => {
      const flakes = pools[index]
      const count = Math.round(layer.count * density)
      if (flakes.length > count) flakes.length = count
      for (const flake of flakes) {
        flake.x *= scaleX
        flake.y *= scaleY
      }
      while (flakes.length < count) {
        flakes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: between(layer.size) * config.snowSize,
          alpha: between(layer.alpha) * config.snowBrightness,
          fall: between(layer.fall),
          drift: layer.drift * (0.3 + Math.random() * 0.7),
          phase: Math.random() * Math.PI * 2,
          flutter: 0.4 + Math.random() * 1.5,
          wind: 0.7 + Math.random() * 0.6,
          tint: Math.floor(Math.random() * tints.length),
          soft: layer.softness > 0 && Math.random() < layer.softness ? 1 : 0,
          collide: Math.random() < layer.collide,
          bounce: 0,
          kickX: 0,
          kickY: 0,
        })
      }
    })

    mask = buildGlyphMask(title)
  }

  function render(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    frame: AtmosphereFrame,
  ) {
    if (!atlas || !width || !height) return

    const { pointer, ripple, time, dt } = frame
    if (!initialized) {
      initialized = true
      gustAt = time + between(config.gust.every)
    }
    if (time >= gustAt && gustStart < 0) {
      gustStart = time
      gustDuration = between(config.gust.duration)
      gustStrength = between(config.gust.strength) * config.snowWindStrength
      gustDirection = Math.random() < 0.5 ? -1 : 1
      gustAt = time + between(config.gust.every)
    }
    let gustWind = 0
    if (gustStart >= 0) {
      const progress = (time - gustStart) / gustDuration
      if (progress >= 1) {
        gustStart = -1
      } else {
        gustWind = gustDirection * gustStrength * Math.sin(Math.PI * progress) ** 2
      }
    }
    const heading =
      Math.sin(time * 0.29) * config.sway.heading +
      Math.sin(time * 0.77 + 0.5) * config.sway.amplitude * 0.42
    const wind = (heading + gustWind) * config.snowWindStrength
    const damping = Math.exp(-dt * 3.5)
    const radius = Math.max(120, Math.min(180, width * 0.13)) * config.snowInteractionRadius
    const wakeRadius = radius * 0.56
    const pointerActive = pointer.strength > 0.01
    const pointerVX = Math.max(-1400, Math.min(1400, pointer.vx))
    const pointerVY = Math.max(-1400, Math.min(1400, pointer.vy))
    const spin = Math.max(-1, Math.min(1, pointer.spin))
    const trailX = pointer.x - pointer.wakeX
    const trailY = pointer.y - pointer.wakeY
    const trailLengthSquared = trailX * trailX + trailY * trailY
    const wakeForce = Math.min(1, Math.sqrt(trailLengthSquared) / 50)
    const ringTime = ripple ? Math.max(0, Math.min(1, ripple.age / rippleDuration)) : 1
    const ringRadius = (radius + 47) * ringTime ** 0.76
    const ringFade = 1 - ringTime
    const sizeScale = width < 640 ? 0.88 : 1

    for (const [index, layer] of config.strata.entries()) {
      const drawing = layer.canvas === 'front' ? front : back
      const response = index === 0 ? 0.35 : index === 1 ? 0.75 : 1.2

      for (const flake of pools[index]) {
        flake.kickX *= damping
        flake.kickY *= damping
        if (flake.bounce > 0) flake.bounce -= dt

        if (pointerActive) {
          const dx = flake.x - pointer.x
          const dy = flake.y - pointer.y
          const distance = Math.hypot(dx, dy)
          if (distance < radius) {
            const push = (1 - distance / radius) ** 2 * pointer.strength * response * dt
            const nx = dx / Math.max(1, distance)
            const ny = dy / Math.max(1, distance)
            flake.kickX += (nx * 1040 + pointerVX * 0.57 - ny * spin * 770) * push
            flake.kickY += (ny * 1040 + pointerVY * 0.57 + nx * spin * 770) * push
          }

          if (trailLengthSquared > 25) {
            const progress = Math.max(
              0,
              Math.min(
                1,
                ((flake.x - pointer.wakeX) * trailX + (flake.y - pointer.wakeY) * trailY) /
                  trailLengthSquared,
              ),
            )
            const tailDistance = Math.hypot(
              flake.x - pointer.wakeX - trailX * progress,
              flake.y - pointer.wakeY - trailY * progress,
            )
            if (tailDistance < wakeRadius) {
              const wake =
                (1 - tailDistance / wakeRadius) ** 2 * wakeForce * pointer.strength * response * dt
              flake.kickX += pointerVX * wake * 0.63
              flake.kickY += pointerVY * wake * 0.63
            }
          }
        }

        if (ripple && ringFade > 0) {
          const dx = flake.x - ripple.x
          const dy = flake.y - ripple.y
          const distance = Math.hypot(dx, dy)
          const frontDistance = Math.abs(distance - ringRadius)
          if (distance > 0 && frontDistance < 37) {
            const push =
              ((1 - frontDistance / 37) ** 2 * ringFade * 1660 * response * dt) / distance
            flake.kickX += dx * push
            flake.kickY += dy * push
          }
        }

        flake.x +=
          (wind * flake.wind +
            Math.sin(time * flake.flutter + flake.phase) * flake.drift +
            flake.kickX) *
          dt
        flake.y += (flake.fall + flake.kickY) * dt

        if (
          mask &&
          flake.collide &&
          flake.bounce <= 0 &&
          flake.y > mask.bounds.top - 30 &&
          flake.y < mask.bounds.bottom &&
          flake.x > mask.bounds.left - 6 &&
          flake.x < mask.bounds.right + 6
        ) {
          const top = mask.topAt(flake.x)
          if (top >= 0 && flake.y >= top - flake.size * 0.4 && flake.y <= top + 26) {
            const capacity = config.accumulation.cap * config.snowAccumulation
            if (Math.random() < 0.62 && piles.length < capacity) {
              const amount = 1 + Math.floor(Math.random() * 2)
              for (let count = 0; count < amount; count++) {
                if (piles.length >= capacity) break
                piles.push({
                  x: flake.x + between([-1.8, 1.8]),
                  y: top + between([0, 1.4]),
                  size: between(config.accumulation.size) * sizeScale,
                  tint: Math.floor(Math.random() * tints.length),
                  alpha: between(config.accumulation.alpha) * config.snowBrightness,
                  age: 0,
                  life: between(config.accumulation.life),
                })
              }
              recycle(flake)
            } else {
              flake.bounce = 0.5
              flake.y = top - flake.size * 0.6
              flake.x += (Math.random() < 0.5 ? -1 : 1) * between([4, 10])
              flake.kickX += (wind >= 0 ? 1 : -1) * between([20, 60])
            }
            continue
          }
        }

        if (flake.y > height + 16) recycle(flake)
        if (flake.x < -20) flake.x = width + 20
        if (flake.x > width + 20) flake.x = -20

        const alpha = flake.alpha * (0.9 + Math.sin(time * 1.35 + flake.phase) * 0.1)
        drawing.globalAlpha = Math.min(1, alpha)
        const size = flake.size
        drawing.drawImage(
          atlas,
          (flake.tint * 2 + flake.soft) * tile,
          0,
          tile,
          tile,
          flake.x - size / 2,
          flake.y - size / 2,
          size,
          size,
        )
      }
      drawing.globalAlpha = 1
    }

    if (pointerActive || (ripple && ringFade > 0)) {
      const detachRadius = config.pointer.detachmentRadius * config.snowInteractionRadius
      for (let index = piles.length - 1; index >= 0; index--) {
        const pile = piles[index]
        let detached = false
        if (pointerActive) {
          const dx = pile.x - pointer.x
          const dy = pile.y - pointer.y
          const distance = Math.hypot(dx, dy)
          if (distance < detachRadius) {
            const push = 60 + (1 - distance / detachRadius) * 120
            spawnShed(
              pile,
              (dx / Math.max(1, distance)) * push + pointerVX * 0.12,
              -between([10, 70]) + pointerVY * 0.08,
            )
            detached = true
          }
        }
        if (!detached && ripple && ringFade > 0) {
          const dx = pile.x - ripple.x
          const dy = pile.y - ripple.y
          const distance = Math.hypot(dx, dy)
          if (Math.abs(distance - ringRadius) < 34) {
            spawnShed(pile, (dx / Math.max(1, distance)) * 90, -between([20, 60]))
            detached = true
          }
        }
        if (detached) piles.splice(index, 1)
      }
    }

    // When the title breaks up, the snow that lay on it comes down.
    if (mask && !mask.solid && piles.length) {
      for (const pile of piles) spawnShed(pile, between([-46, 46]), between([-34, 18]))
      piles.length = 0
    }

    for (let index = piles.length - 1; index >= 0; index--) {
      const pile = piles[index]
      pile.age += dt
      if (pile.age >= pile.life) {
        piles.splice(index, 1)
        continue
      }
      const fade = Math.min(1, (pile.life - pile.age) / 1.5) * Math.min(1, pile.age / 0.4)
      front.globalAlpha = Math.max(0, pile.alpha * fade)
      front.drawImage(
        atlas,
        pile.tint * 2 * tile,
        0,
        tile,
        tile,
        pile.x - pile.size,
        pile.y - pile.size * 0.7,
        pile.size * 2,
        pile.size * 1.4,
      )
    }
    front.globalAlpha = 1

    for (let index = sheds.length - 1; index >= 0; index--) {
      const shed = sheds[index]
      shed.age += dt
      if (shed.age >= shed.life || shed.y > height + 20) {
        sheds.splice(index, 1)
        continue
      }
      shed.vy += config.pointer.shedGravity * dt
      shed.vx *= Math.exp(-dt * 1.4)
      shed.x += shed.vx * dt
      shed.y += shed.vy * dt
      const fade = Math.min(1, (shed.life - shed.age) / 0.5)
      front.globalAlpha = shed.alpha * fade
      front.drawImage(
        atlas,
        shed.tint * 2 * tile,
        0,
        tile,
        tile,
        shed.x - shed.size / 2,
        shed.y - shed.size / 2,
        shed.size,
        shed.size,
      )
    }
    front.globalAlpha = 1

    if (ripple && ringFade > 0) {
      front.globalAlpha = Math.min(1, ringTime * 6) * ringFade ** 1.5 * 0.52
      for (let index = 0; index < 20; index++) {
        const angle = index * 2.39996 + ringTime * 0.29
        const distance = ringRadius + Math.sin(index * 4.41) * 10 * ringTime
        const x = ripple.x + Math.cos(angle) * distance
        const y = ripple.y + Math.sin(angle) * distance
        const size = 1.5 + (index % 4) * 0.46
        front.drawImage(
          atlas,
          (index % 3) * tile,
          0,
          tile,
          tile,
          x - size / 2,
          y - size / 2,
          size,
          size,
        )
      }
      front.globalAlpha = 1
    }
  }

  return {
    resize,
    render,
  }
}
