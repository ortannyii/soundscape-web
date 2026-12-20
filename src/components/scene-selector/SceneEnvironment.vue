<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { pageJourneyKey } from '../../engines/pageJourney'
import type { AtmosphereFrame } from '../../effects/atmosphereTypes'
import { createMeteorShowerSystem } from '../../effects/MeteorShowerSystem'
import { createRainMistSystem } from '../../effects/RainMistSystem'
import { createSnowfallSystem } from '../../effects/SnowfallSystem'

const props = defineProps<{ sceneId: string }>()
const journey = inject(pageJourneyKey, null)
const back = ref<HTMLCanvasElement>()
const front = ref<HTMLCanvasElement>()
let teardown: (() => void) | undefined

const clamp = (number: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(number, maximum))

onMounted(() => {
  const backCanvas = back.value
  const frontCanvas = front.value
  const slide = backCanvas?.parentElement
  const selector = slide?.closest<HTMLElement>('.scene-selector, [data-focus-stage]')
  const backContext = backCanvas?.getContext('2d')
  const frontContext = frontCanvas?.getContext('2d')
  if (!backCanvas || !frontCanvas || !slide || !selector || !backContext || !frontContext) return

  const snow = props.sceneId === 'arctic-cabin'
  const title = slide.querySelector<HTMLElement>('.selector-scene-title')
  const system =
    props.sceneId === 'midnight-city'
      ? createMeteorShowerSystem(title)
      : snow
        ? createSnowfallSystem(title)
        : props.sceneId === 'quiet-forest'
          ? createRainMistSystem(title)
          : undefined
  if (!system) return

  const frame: AtmosphereFrame = {
    width: 0,
    height: 0,
    time: 0,
    dt: 0,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, wakeX: 0, wakeY: 0, spin: 0, strength: 0 },
    ripple: null,
  }
  const pointer = frame.pointer
  let pixelScale = 0
  let raf = 0
  let previousTime: number | undefined
  let disposed = false
  let lastMove = 0
  let lastX = 0
  let lastY = 0
  let vx = 0
  let vy = 0
  let turn = 0
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }

  const resize = () => {
    const width = slide.clientWidth
    const height = slide.clientHeight
    if (!width || !height) return
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1_800_000 / (width * height)))
    if (width === frame.width && height === frame.height && scale === pixelScale) return
    frame.width = width
    frame.height = height
    pixelScale = scale
    for (const canvas of [backCanvas, frontCanvas]) {
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
    }
    const scaleX = backCanvas.width / width
    const scaleY = backCanvas.height / height
    backContext.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    frontContext.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    system.resize(width, height)
  }

  const paused = () => {
    return (journey?.active.value ?? false) || document.hidden
  }

  const track = (event: PointerEvent) => {
    if (paused() || !event.isPrimary) return
    const bounds = slide.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const now = performance.now()
    const elapsed = (now - lastMove) / 1000
    if (lastMove && elapsed < 0.14) {
      const seconds = Math.max(elapsed, 1 / 120)
      const nextX = clamp((x - lastX) / seconds, -2200, 2200)
      const nextY = clamp((y - lastY) / seconds, -2200, 2200)
      const cross = vx * nextY - vy * nextX
      const dot = vx * nextX + vy * nextY
      const turning = Math.atan2(cross, dot)
      const speed = Math.min(Math.hypot(vx, vy), Math.hypot(nextX, nextY))
      const curl = Math.abs(turning) < 2.1 ? turning * 1.65 * clamp(speed / 520, 0, 1) : 0
      turn += (clamp(curl, -1, 1) - turn) * 0.4
      vx = nextX
      vy = nextY
    } else {
      pointer.x = pointer.wakeX = x
      pointer.y = pointer.wakeY = y
      vx = vy = turn = 0
    }
    lastX = x
    lastY = y
    lastMove = now
  }

  const release = () => {
    lastMove = 0
    vx = vy = turn = 0
  }

  const ripple = (event: MouseEvent) => {
    if (
      paused() ||
      !event.detail ||
      !(event.target instanceof Element) ||
      event.target.closest('a, button, input, select, textarea, summary, [role="button"]')
    )
      return
    const bounds = slide.getBoundingClientRect()
    frame.ripple = { x: event.clientX - bounds.left, y: event.clientY - bounds.top, age: 0 }
  }

  const advance = (now: number) => {
    raf = 0
    if (paused()) return
    const dt = previousTime === undefined ? 0 : clamp((now - previousTime) / 1000, 0, 0.06)
    previousTime = now
    frame.dt = dt
    frame.time += dt

    if (snow) {
      const recent = lastMove > 0 && now - lastMove < 95
      const follow = 1 - Math.exp(-dt * 24)
      const wake = 1 - Math.exp(-dt * 8)
      pointer.x += (lastX - pointer.x) * follow
      pointer.y += (lastY - pointer.y) * follow
      pointer.wakeX += (pointer.x - pointer.wakeX) * wake
      pointer.wakeY += (pointer.y - pointer.wakeY) * wake
      pointer.vx += ((recent ? vx : 0) - pointer.vx) * wake
      pointer.vy += ((recent ? vy : 0) - pointer.vy) * wake
      pointer.spin += ((recent ? turn : 0) - pointer.spin) * wake
      pointer.strength += ((recent ? 1 : 0) - pointer.strength) * wake
      if (frame.ripple) {
        frame.ripple.age += dt
        if (frame.ripple.age >= 0.7) frame.ripple = null
      }
    }

    backContext.clearRect(0, 0, frame.width, frame.height)
    frontContext.clearRect(0, 0, frame.width, frame.height)
    system.render(backContext, frontContext, frame)
    raf = requestAnimationFrame(advance)
  }

  const syncPlayback = () => {
    if (paused()) {
      cancelAnimationFrame(raf)
      raf = 0
      previousTime = undefined
      release()
    } else if (!raf) {
      raf = requestAnimationFrame(advance)
    }
  }

  const observer = new ResizeObserver(resize)
  observer.observe(slide)
  window.addEventListener('resize', resize, options)
  document.addEventListener('visibilitychange', syncPlayback, options)
  if (snow) {
    selector.addEventListener('pointerdown', track, options)
    selector.addEventListener('pointermove', track, options)
    selector.addEventListener('pointerleave', release, options)
    selector.addEventListener('pointercancel', release, options)
    selector.addEventListener(
      'pointerup',
      (event) => {
        if (event.pointerType !== 'mouse') release()
      },
      options,
    )
    selector.addEventListener('click', ripple, options)
  }
  const stop = watch(() => journey?.active.value, syncPlayback, { flush: 'post' })
  if (document.fonts.status !== 'loaded')
    void document.fonts.ready.then(() => {
      if (!disposed) system.resize(frame.width, frame.height)
    })
  resize()
  syncPlayback()

  teardown = () => {
    disposed = true
    events.abort()
    observer.disconnect()
    stop()
    cancelAnimationFrame(raf)
  }
})

onBeforeUnmount(() => teardown?.())
</script>

<template>
  <canvas
    ref="back"
    class="environment-back"
    data-atmosphere-layer="back"
    data-scene-depth="particles"
    aria-hidden="true"
  />
  <canvas
    ref="front"
    class="environment-front"
    data-atmosphere-layer="front"
    data-scene-depth="particles"
    aria-hidden="true"
  />
</template>

<style scoped>
.environment-back,
.environment-front {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.environment-back {
  z-index: 1;
}

.environment-front {
  z-index: 3;
}
</style>
