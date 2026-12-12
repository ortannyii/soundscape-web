export interface CursorRipple {
  id: number
  x: number
  y: number
  age: number
  strength: number
  peak: number
}

/**
 * One cursor state shared by every Home particle layer, so the mouse interaction and the
 * page transition never drive the same particle through two different motion logics.
 * Positions and radii are normalised to the stage; radii are expressed in stage heights.
 */
export interface CursorField {
  x: number
  y: number
  velocityX: number
  velocityY: number
  strength: number
  dwell: number
  parallaxX: number
  parallaxY: number
  fieldRadius: number
  coreRadius: number
  rippleReach: number
  motion: number
  ripples: readonly CursorRipple[]
}

export interface CursorController {
  readonly field: CursorField
  readonly presence: number
  readonly pointerStrength: number
  readonly rippleCount: number
  resize(width: number, height: number): void
  movePointer(x: number, y: number, strength: number): void
  releasePointer(): void
  addRipple(x: number, y: number, peak: number): void
  update(delta: number, travelling: boolean, reducedMotion: boolean): void
}

const rippleSpan = 0.8
const maxRipples = 3

function approach(value: number, target: number, speed: number, delta: number) {
  return value + (target - value) * (1 - Math.exp(-speed * delta))
}

export function createCursorController(): CursorController {
  const ripples: CursorRipple[] = []
  const field: CursorField = {
    x: 0.5,
    y: 0.5,
    velocityX: 0,
    velocityY: 0,
    strength: 0,
    dwell: 0,
    parallaxX: 0,
    parallaxY: 0,
    fieldRadius: 0.4,
    coreRadius: 0.15,
    rippleReach: 0.5,
    motion: 1,
    ripples,
  }
  const pointer = { x: 0.5, y: 0.5, rawX: 0.5, rawY: 0.5, strength: 0, known: false }
  const velocity = { x: 0, y: 0 }
  const parallax = { x: 0, y: 0 }
  const anchor = { x: 0.5, y: 0.5 }
  let presence = 0
  let free = 1
  let dwell = 0
  let stillTime = 0
  let rippleId = 0
  let width = 1
  let height = 1

  return {
    field,
    get presence() {
      return presence
    },
    get pointerStrength() {
      return pointer.strength
    },
    get rippleCount() {
      return ripples.length
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth
      height = nextHeight
      const fieldPx = Math.min(260, Math.max(180, Math.min(width, height) * 0.42))
      field.fieldRadius = fieldPx / height
      field.coreRadius = Math.min(100, Math.max(60, fieldPx * 0.36)) / height
      field.rippleReach = Math.min(340, Math.max(180, Math.min(width, height) * 0.55)) / height
    },

    movePointer(x, y, strength) {
      pointer.rawX = x
      pointer.rawY = y
      if (!pointer.known) {
        pointer.known = true
        pointer.x = x
        pointer.y = y
        anchor.x = x
        anchor.y = y
      }
      pointer.strength = strength
    },

    releasePointer() {
      pointer.strength = 0
    },

    addRipple(x, y, peak) {
      if (ripples.length >= maxRipples) ripples.shift()
      ripples.push({ id: ++rippleId, x, y, age: 0, strength: peak, peak })
    },

    update(delta, travelling, reducedMotion) {
      free = approach(free, travelling ? 0 : 1, 6, delta)
      presence = approach(presence, travelling ? 0 : pointer.strength, 8, delta)

      // Velocity comes from the raw pointer target, so it stays valid between events.
      const stepX = pointer.rawX - pointer.x
      const stepY = pointer.rawY - pointer.y
      velocity.x = approach(velocity.x, delta > 0 ? stepX / delta : 0, 20, delta)
      velocity.y = approach(velocity.y, delta > 0 ? stepY / delta : 0, 20, delta)
      pointer.x = approach(pointer.x, pointer.rawX, 16, delta)
      pointer.y = approach(pointer.y, pointer.rawY, 16, delta)

      // Dwell builds a small vortex once the cursor rests in one area for half a second.
      const drift = Math.hypot(pointer.rawX - anchor.x, pointer.rawY - anchor.y) * height
      if (drift > 6 || travelling || presence < 0.3) {
        anchor.x = pointer.rawX
        anchor.y = pointer.rawY
        stillTime = 0
      } else {
        stillTime += delta
      }
      const dwelling = stillTime > 0.5 && !reducedMotion
      dwell = approach(dwell, dwelling ? 1 : 0, dwelling ? 2.4 : 7, delta)

      const parallaxTarget = presence > 0.02 ? 1 : 0
      parallax.x = approach(parallax.x, (pointer.rawX - 0.5) * parallaxTarget, 3.5, delta)
      parallax.y = approach(parallax.y, (pointer.rawY - 0.5) * parallaxTarget, 3.5, delta)

      for (let index = ripples.length - 1; index >= 0; index--) {
        const ripple = ripples[index]
        ripple.age += delta / rippleSpan
        if (ripple.age >= 1) {
          ripples.splice(index, 1)
          continue
        }
        ripple.strength = ripple.peak * free
      }

      field.x = pointer.x
      field.y = pointer.y
      field.velocityX = velocity.x
      field.velocityY = velocity.y
      field.strength = presence * free
      field.dwell = dwell * free
      field.parallaxX = parallax.x * free
      field.parallaxY = parallax.y * free
      field.motion = reducedMotion ? 0.35 : 1
    },
  }
}
