<script setup lang="ts">
import { motionPreference as reducedMotion } from '../../composables/motion'
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { canvasScale, type StudioScene } from '../../effects/studio/atmosphere'
import { createCabinSnow, FOCUS as cabinFocus } from '../../effects/studio/cabinSnow'
import { createCityRain, FOCUS as cityFocus } from '../../effects/studio/cityRain'
import { createQuietForest, FOCUS as forestFocus } from '../../effects/studio/quietForest'
import { pageJourneyKey } from '../../engines/pageJourney'
import type { SceneSettings } from '../../types/scene'
import SceneLighting from './SceneLighting.vue'

/** Draws a scene live. Change `settings` at any time: the picture follows without a jump. */
const props = defineProps<{
  sceneId: string
  cover: string
  settings: Readonly<SceneSettings>
}>()

const renderers: Record<string, { create: typeof createCityRain; focus: number }> = {
  'midnight-city': { create: createCityRain, focus: cityFocus },
  'arctic-cabin': { create: createCabinSnow, focus: cabinFocus },
  'quiet-forest': { create: createQuietForest, focus: forestFocus },
}

const journey = inject(pageJourneyKey, null)
const stage = ref<HTMLElement>()
const back = ref<HTMLCanvasElement>()
const front = ref<HTMLCanvasElement>()
/** Until the scene is drawn, and if it cannot be, the cover image shows instead. */
const ready = ref(false)
const focus = computed(() => `${(renderers[props.sceneId]?.focus ?? 0.5) * 100}%`)

let scene: StudioScene | undefined
let raf = 0
let previousTime: number | undefined
let teardown: (() => void) | undefined

const paused = () => document.hidden || (journey?.active.value ?? false)

function draw(now: number) {
  raf = 0
  const backContext = back.value?.getContext('2d')
  const frontContext = front.value?.getContext('2d')
  if (!scene || !backContext || !frontContext || paused()) return
  const elapsed = previousTime === undefined ? 0 : (now - previousTime) / 1000
  previousTime = now
  frontContext.save()
  frontContext.resetTransform()
  frontContext.clearRect(0, 0, frontContext.canvas.width, frontContext.canvas.height)
  frontContext.restore()
  scene.render(backContext, frontContext, { dt: Math.min(0.06, Math.max(0, elapsed)) })
  ready.value = true
  // With reduced motion the picture is still, so it is only drawn again when something changes.
  if (!reducedMotion.matches) raf = requestAnimationFrame(draw)
}

function wake() {
  if (!raf) raf = requestAnimationFrame(draw)
}

function resume() {
  previousTime = undefined
  if (!paused()) wake()
}

function followMotionPreference() {
  scene?.setReducedMotion(reducedMotion.matches)
  resume()
}

function resize() {
  const width = stage.value?.clientWidth
  const height = stage.value?.clientHeight
  if (!scene || !width || !height) return
  const scale = Math.min(devicePixelRatio, canvasScale(width, height))
  for (const canvas of [back.value, front.value]) {
    if (!canvas) return
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext('2d')?.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
  }
  scene.resize(width, height)
  // Resizing empties a canvas, so it is drawn again before the browser shows it.
  cancelAnimationFrame(raf)
  draw(performance.now())
}

async function load() {
  scene = undefined
  ready.value = false
  const { sceneId, cover } = props
  const renderer = renderers[sceneId]
  if (!renderer) return
  const image = new Image()
  image.src = cover
  try {
    await image.decode()
    // The scene may have changed, or the page been left, while the cover was loading.
    if (!stage.value || sceneId !== props.sceneId || cover !== props.cover) return
    scene = renderer.create(image, props.settings)
  } catch (error) {
    console.warn(`Scene "${sceneId}" cannot be drawn; showing its cover instead.`, error)
    return
  }
  scene.setReducedMotion(reducedMotion.matches)
  resize()
}

watch(() => [props.sceneId, props.cover], load)
watch(
  () => ({ ...props.settings }),
  (settings) => {
    scene?.setSettings(settings)
    wake()
  },
)

onMounted(() => {
  const observer = new ResizeObserver(resize)
  if (stage.value) observer.observe(stage.value)
  document.addEventListener('visibilitychange', resume)
  reducedMotion.addEventListener('change', followMotionPreference)
  const stopJourney = watch(() => journey?.active.value, resume)
  teardown = () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', resume)
    reducedMotion.removeEventListener('change', followMotionPreference)
    stopJourney()
    cancelAnimationFrame(raf)
    scene = undefined
  }
  void load()
})
onBeforeUnmount(() => teardown?.())
</script>

<template>
  <div ref="stage" class="scene-canvas" :style="{ '--focus': focus }" aria-hidden="true">
    <img class="scene-canvas__cover" :src="cover" alt="" />
    <canvas ref="back" :class="{ 'is-ready': ready }"></canvas>
    <SceneLighting :scene-id="sceneId" :settings="settings" />
    <canvas ref="front" :class="{ 'is-ready': ready }"></canvas>
  </div>
</template>

<style scoped>
.scene-canvas {
  isolation: isolate;
  overflow: hidden;
}

.scene-canvas__cover,
.scene-canvas canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.scene-canvas__cover {
  object-fit: cover;
}

.scene-canvas canvas {
  opacity: 0;
}

.scene-canvas canvas.is-ready {
  opacity: 1;
  transition: opacity 0.5s ease-out;
}

@media (orientation: portrait) {
  .scene-canvas__cover {
    object-position: var(--focus) 50%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scene-canvas canvas.is-ready {
    transition: none;
  }
}
</style>
