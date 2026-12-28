import type { SceneIntensities } from '../../types/scene'
import { hash, mod } from './atmosphere'

/** What a pearl shows: `travel` is how far its wind has blown, see atmosphere.ts. */
export interface PearlMoment {
  readonly amount: number
  readonly time: number
  readonly travel: number
}

type Painter = (context: CanvasRenderingContext2D, moment: PearlMoment) => void

/** How far the pearls are seen from above: the height of a level circle over its width. */
const TILT = 0.17

/** Rain collects in the pearl, so its water stands as high as the setting. */
const paintRain: Painter = (context, { amount, time }) => {
  const level = 0.86 - 1.42 * amount
  const wide = Math.sqrt(1 - level * level)
  const sway = 0.035 * Math.sin(time * 1.3) + 0.02 * Math.sin(time * 2.7)

  context.save()
  context.translate(0, level)
  context.rotate(sway)
  // The body of the water, from the near edge of its surface down to the glass.
  const water = context.createLinearGradient(0, 0, 0, 1 - level)
  water.addColorStop(0, 'rgba(128, 176, 255, 0.5)')
  water.addColorStop(0.45, 'rgba(74, 104, 226, 0.5)')
  water.addColorStop(1, 'rgba(38, 40, 128, 0.62)')
  context.fillStyle = water
  context.beginPath()
  context.ellipse(0, 0, wide * 1.04, wide * TILT, 0, Math.PI, 0, true)
  context.lineTo(1.2, 1.4 - level)
  context.lineTo(-1.2, 1.4 - level)
  context.fill()
  // Its surface, brighter towards the light.
  const surface = context.createLinearGradient(-wide, 0, wide, 0)
  surface.addColorStop(0, 'rgba(236, 246, 255, 0.62)')
  surface.addColorStop(0.4, 'rgba(156, 196, 255, 0.34)')
  surface.addColorStop(1, 'rgba(120, 150, 246, 0.2)')
  context.fillStyle = surface
  context.beginPath()
  context.ellipse(0, 0, wide * 1.04, wide * TILT, 0, 0, Math.PI * 2)
  context.fill()
  context.strokeStyle = 'rgba(232, 244, 255, 0.7)'
  context.lineWidth = 0.022
  context.stroke()
  context.restore()

  const drops = 4 + amount * 14
  for (let i = 0; i < drops; i++) {
    const cycle = time * (0.9 + 0.5 * hash(i, 1)) + hash(i, 2)
    const turn = Math.floor(cycle)
    const angle = hash(i, turn + 7) * 6.28
    const out = Math.sqrt(hash(i, turn + 31)) * 0.86 * wide
    const x = Math.cos(angle) * out
    const y = level + Math.sin(angle) * out * TILT + x * sway
    const fall = (cycle - turn) / 0.6
    const strength = Math.min(1, drops - i)
    context.beginPath()
    if (fall < 1) {
      const at = -1.2 + (y + 1.2) * fall
      context.moveTo(x + 0.035, at - 0.3)
      context.lineTo(x, at)
      context.strokeStyle = `rgba(220, 236, 255, ${0.85 * strength})`
      context.lineWidth = 0.032
    } else {
      const ring = (fall - 1) / 0.66
      const radius = 0.03 + 0.34 * ring
      context.ellipse(x, y, radius, radius * TILT * 1.4, 0, 0, Math.PI * 2)
      context.strokeStyle = `rgba(240, 248, 255, ${0.9 * strength * (1 - ring)})`
      context.lineWidth = 0.024
    }
    context.stroke()
  }
}

/** Threads of air. Gleams run along them, faster and longer in a strong wind. */
const paintWind: Painter = (context, { amount, travel }) => {
  const bend = 0.06 + 0.14 * amount
  const length = 0.7 + amount
  for (let i = 0; i < 8; i++) {
    const head = mod(travel * (0.8 + 0.6 * hash(i, 3)) + hash(i, 4) * 3.6, 3.6) - 1.1
    const gleam = context.createLinearGradient(head - length, 0, head, 0)
    gleam.addColorStop(0, 'rgba(196, 222, 236, 0.13)')
    gleam.addColorStop(0.9, 'rgba(236, 248, 255, 0.95)')
    gleam.addColorStop(1, 'rgba(196, 222, 236, 0.13)')
    context.beginPath()
    for (let x = -1; x <= 1.001; x += 0.08)
      context.lineTo(
        x,
        -0.7 +
          i * 0.2 +
          bend * Math.sin(x * 2.6 + i * 1.7 - travel * 1.3) +
          bend * 0.55 * Math.sin(x * 5.1 + i - travel * 2.1),
      )
    context.strokeStyle = gleam
    context.lineWidth = 0.026 + 0.026 * hash(i, 5)
    context.stroke()
  }
}

/** A flame that grows with the setting, and dust turning in its light. */
const paintLight: Painter = (context, { amount, time }) => {
  const flicker = 1 + 0.045 * Math.sin(time * 3.1) + 0.03 * Math.sin(time * 7.7 + 1)
  const reach = (0.62 + 0.95 * amount) * flicker
  const glow = context.createRadialGradient(0, 0.06, 0, 0, 0.06, reach)
  glow.addColorStop(0, `rgba(255, 250, 232, ${0.55 + 0.45 * amount})`)
  glow.addColorStop(0.2, `rgba(255, 214, 146, ${0.4 + 0.5 * amount})`)
  glow.addColorStop(0.55, `rgba(244, 156, 72, ${0.12 + 0.34 * amount})`)
  glow.addColorStop(1, 'rgba(226, 116, 48, 0)')
  context.fillStyle = glow
  context.fillRect(-1, -1, 2, 2)
  for (let i = 0; i < 9; i++) {
    const angle = time * (0.16 + 0.2 * hash(i, 1)) + hash(i, 2) * 6.28
    const distance = 0.34 + 0.5 * hash(i, 3)
    const twinkle = 0.5 + 0.5 * Math.sin(time * 1.9 + hash(i, 4) * 6.28)
    context.beginPath()
    context.arc(
      Math.cos(angle) * distance,
      0.06 + Math.sin(angle) * distance * 0.8,
      0.018 + 0.022 * hash(i, 5),
      0,
      Math.PI * 2,
    )
    context.fillStyle = `rgba(255, 240, 204, ${twinkle * (0.3 + 0.7 * amount)})`
    context.fill()
  }
}

/** Each draws into a circle with radius 1 around the origin. */
export const pearlPainters: Readonly<Record<keyof SceneIntensities, Painter>> = {
  rainIntensity: paintRain,
  windIntensity: paintWind,
  lightIntensity: paintLight,
}
