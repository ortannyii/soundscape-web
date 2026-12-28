<script setup lang="ts">
import { motionPreference as motion } from '../composables/motion'
import { onMounted, onUnmounted, ref } from 'vue'
import { createArborCanopy, type CanopyFrame } from '../effects/arborCanopy'
import { createDriftingPetals } from '../effects/driftingPetals'
import { createCursorController } from '../effects/cursorField'
import type { PageJourneyFrame } from '../engines/pageJourney'

const props = defineProps<{ burst: boolean; journey?: Readonly<PageJourneyFrame> }>()
const stage = ref<HTMLDivElement | null>(null)
const canopyCanvas = ref<HTMLCanvasElement | null>(null)
const petalsCanvas = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
const reducedMotion = ref(false)
let dispose: (() => void) | undefined

function approach(value: number, target: number, speed: number, delta: number) {
  return value + (target - value) * (1 - Math.exp(-speed * delta))
}

onMounted(() => {
  const surface = stage.value
  const canopyElement = canopyCanvas.value
  const petalsElement = petalsCanvas.value
  const hero = surface?.parentElement
  if (!surface || !hero || !canopyElement || !petalsElement) return

  const petals = createDriftingPetals(petalsElement)
  const cursor = createCursorController()
  let canopy = createArborCanopy(canopyElement)
  let frameId = 0
  let previousTime: number | undefined
  let visible = true
  let scrollTarget = 0
  let scrollTravel = 0
  let idleTravel = 0
  let skipFrame = false
  let touching = false
  let pointerKind: 'mouse' | 'touch' = 'mouse'
  const bounds = { left: 0, top: 0, width: 1, height: 1, viewportWidth: 1, viewportHeight: 1 }
  const journey = { time: -1, gather: 0, originX: 0.5, originY: 0.5, radius: 0.06 }
  const frame: CanopyFrame = { time: 0, travel: 0, burst: 0, cursor: cursor.field, journey }

  function engaged() {
    return cursor.pointerStrength > 0.01 || cursor.rippleCount > 0 || cursor.presence > 0.02
  }

  function paint(delta: number) {
    const input = props.journey
    journey.time = motion.matches ? -1 : (input?.time ?? -1)
    if (input && journey.time >= 0) {
      // Convert the viewport-space button centre and radius into canvas space.
      journey.originX = (input.originX * bounds.viewportWidth - bounds.left) / bounds.width
      journey.originY = (input.originY * bounds.viewportHeight - bounds.top) / bounds.height
      journey.gather = input.gather
      journey.radius = input.radius / bounds.height
    }

    canopy?.render(frame)
    petals?.render({ time: frame.time, delta, burst: frame.burst, cursor: cursor.field, journey })
  }

  function measure() {
    if (!surface) return
    const { left, top, width, height } = surface.getBoundingClientRect()
    if (width < 1 || height < 1) return
    Object.assign(bounds, {
      left,
      top,
      width,
      height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    })
    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      1.6,
      Math.sqrt(2_200_000 / (width * height)),
    )
    cursor.resize(width, height)
    canopy?.resize(width, height, pixelRatio)
    petals?.resize(width, height, pixelRatio)
    paint(0)
  }

  function animate(now: number) {
    const delta = previousTime === undefined ? 0 : Math.min(0.05, (now - previousTime) / 1000)
    previousTime = now
    // An unfocused window renders at half rate; the field keeps its own clock.
    skipFrame = !document.hasFocus() && skipFrame
    if (skipFrame) {
      frameId = window.requestAnimationFrame(animate)
      return
    }

    frame.time += delta
    const travelling = (props.journey?.time ?? -1) >= 0
    const bursting = !travelling && props.burst
    frame.burst = approach(
      frame.burst,
      Number(bursting),
      travelling ? 1.7 : bursting ? 3.3 : 4.0,
      delta,
    )
    scrollTravel = approach(scrollTravel, scrollTarget, 5, delta)
    idleTravel += delta * 0.02 * (1 - frame.burst) ** 2
    frame.travel = scrollTravel + idleTravel
    cursor.update(delta, travelling, motion.matches)
    paint(delta)

    if (motion.matches && !engaged()) {
      frameId = 0
      previousTime = undefined
      return
    }
    frameId = window.requestAnimationFrame(animate)
  }

  function syncAnimation() {
    const playing =
      visible && !document.hidden && Boolean(canopy || petals) && (!motion.matches || engaged())
    if (playing) {
      if (!frameId) frameId = window.requestAnimationFrame(animate)
      return
    }

    window.cancelAnimationFrame(frameId)
    frameId = 0
    previousTime = undefined
  }

  function updateMotion() {
    reducedMotion.value = motion.matches
    if (motion.matches) {
      frame.burst = 0
      cursor.releasePointer()
      paint(0)
    }
    syncAnimation()
  }

  function trackPointer(event: PointerEvent) {
    if ((props.journey?.time ?? -1) >= 0) return
    // Cached stage bounds, so a pointer event never forces a layout read.
    cursor.movePointer(
      (event.clientX - bounds.left) / bounds.width,
      (event.clientY - bounds.top) / bounds.height,
      event.pointerType === 'touch' ? 0.55 : 1,
    )
  }

  function movePointer(event: PointerEvent) {
    if (event.pointerType === 'touch' && !touching) return
    pointerKind = event.pointerType === 'touch' ? 'touch' : 'mouse'
    trackPointer(event)
    if (motion.matches) syncAnimation()
  }

  function pressPointer(event: PointerEvent) {
    if (event.pointerType !== 'touch') return
    touching = true
    pointerKind = 'touch'
    trackPointer(event)
    if (motion.matches) syncAnimation()
  }

  function releasePointer(event: PointerEvent) {
    if (event.pointerType !== 'touch') return
    touching = false
    cursor.releasePointer()
  }

  function clearPointer() {
    cursor.releasePointer()
  }

  function addRipple(event: MouseEvent) {
    if ((props.journey?.time ?? -1) >= 0) return
    // Keyboard activation carries no coordinates, so use the element centre.
    const target =
      event.detail === 0 && event.target instanceof Element
        ? event.target.getBoundingClientRect()
        : null
    const clientX = target ? target.left + target.width / 2 : event.clientX
    const clientY = target ? target.top + target.height / 2 : event.clientY
    cursor.addRipple(
      (clientX - bounds.left) / bounds.width,
      (clientY - bounds.top) / bounds.height,
      motion.matches ? 0.6 : pointerKind === 'touch' ? 0.7 : 1,
    )
    if (motion.matches) syncAnimation()
  }

  function updateScroll() {
    if (!hero) return
    const rect = hero.getBoundingClientRect()
    bounds.top = rect.top
    if (rect.height) scrollTarget = Math.max(0, Math.min(1.4, (-rect.top / rect.height) * 1.4))
  }

  function loseContext(event: Event) {
    event.preventDefault()
    canopy?.dispose()
    canopy = undefined
    ready.value = false
    syncAnimation()
  }

  function restoreContext() {
    if (!canopyElement) return
    canopy = createArborCanopy(canopyElement)
    ready.value = Boolean(canopy)
    measure()
    syncAnimation()
  }

  const resizeObserver = new ResizeObserver(measure)
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false
    if (!visible) cursor.releasePointer()
    syncAnimation()
  })

  ready.value = Boolean(canopy)
  measure()
  updateScroll()
  updateMotion()
  resizeObserver.observe(surface)
  intersectionObserver.observe(surface)
  motion.addEventListener('change', updateMotion)
  window.addEventListener('scroll', updateScroll, { passive: true })
  document.addEventListener('visibilitychange', syncAnimation)
  hero.addEventListener('pointermove', movePointer, { passive: true })
  hero.addEventListener('pointerdown', pressPointer, { passive: true })
  hero.addEventListener('pointerup', releasePointer, { passive: true })
  hero.addEventListener('pointercancel', releasePointer, { passive: true })
  hero.addEventListener('pointerleave', clearPointer)
  hero.addEventListener('click', addRipple)
  canopyElement.addEventListener('webglcontextlost', loseContext)
  canopyElement.addEventListener('webglcontextrestored', restoreContext)

  dispose = () => {
    window.cancelAnimationFrame(frameId)
    resizeObserver.disconnect()
    intersectionObserver.disconnect()
    motion.removeEventListener('change', updateMotion)
    window.removeEventListener('scroll', updateScroll)
    document.removeEventListener('visibilitychange', syncAnimation)
    hero.removeEventListener('pointermove', movePointer)
    hero.removeEventListener('pointerdown', pressPointer)
    hero.removeEventListener('pointerup', releasePointer)
    hero.removeEventListener('pointercancel', releasePointer)
    hero.removeEventListener('pointerleave', clearPointer)
    hero.removeEventListener('click', addRipple)
    canopyElement.removeEventListener('webglcontextlost', loseContext)
    canopyElement.removeEventListener('webglcontextrestored', restoreContext)
    canopy?.dispose()
    petals?.dispose()
  }
})

onUnmounted(() => dispose?.())
</script>

<template>
  <div
    ref="stage"
    class="hero__atmosphere"
    :data-ready="ready"
    :data-burst="burst && !reducedMotion"
    aria-hidden="true"
  >
    <canvas ref="canopyCanvas" data-effect="canopy"></canvas>
    <canvas ref="petalsCanvas" data-effect="petals"></canvas>
  </div>
</template>
