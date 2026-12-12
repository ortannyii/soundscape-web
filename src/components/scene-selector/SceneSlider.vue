<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSceneById, scenes } from '../../data/scenes'
import { createSceneTransition, prepareSceneDefocus } from '../../engines/SceneTransition'
import { useAudioStore } from '../../stores/audio'
import { useFavoritesStore } from '../../stores/favorites'
import { type SceneDirection, useSceneStore } from '../../stores/scene'
import type { ScenePreset } from '../../types/scene'
import SceneSelectorControls from './SceneSelectorControls.vue'
import SceneSelectorHeader from './SceneSelectorHeader.vue'
import SceneSlide from './SceneSlide.vue'
import './selector.css'

const router = useRouter()
const store = useSceneStore()
const favorites = useFavoritesStore()
const audioStore = useAudioStore()
const header = ref<InstanceType<typeof SceneSelectorHeader> | null>(null)
const stage = ref<HTMLDivElement | null>(null)
const mist = ref<HTMLDivElement | null>(null)
const expanded = ref(false)
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const reducedMotion = ref(motionQuery.matches)
const progress = ref(0)
const readTransitionProgress = () => progress.value
const loadedCovers = new Map<string, Promise<void>>()
let transition: ReturnType<typeof createSceneTransition> | undefined
let swipe: { id: number; x: number; y: number } | undefined
let active = false

const currentIndex = computed(() => scenes.findIndex((scene) => scene.id === store.currentSceneId))
const pendingScene = computed(() =>
  store.pendingSceneId ? getSceneById(store.pendingSceneId) : undefined,
)
const theme = computed(() => ({
  '--selector-background': store.currentTheme.background,
  '--selector-accent': store.currentTheme.accent,
  '--selector-shade': store.currentTheme.shade,
  '--selector-mist-accent': pendingScene.value?.theme.accent ?? store.currentTheme.accent,
}))
const audioStatus = computed(() => audioStore.statusText)

function preload(scene: ScenePreset): Promise<void> {
  const loaded = loadedCovers.get(scene.id)
  if (loaded) return loaded

  const image = new Image()
  image.src = scene.cover
  const decoding = image
    .decode()
    .then(() => {
      prepareSceneDefocus(image)
    })
    .catch(() => {
      // The scene retains its depth layers if the cover cannot be decoded or prewarmed.
    })
  loadedCovers.set(scene.id, decoding)
  return decoding
}

function slideZIndex(id: string) {
  if (id === store.currentSceneId) return 2
  return id === store.pendingSceneId ? 1 : 0
}

function finishSelection() {
  progress.value = 0
  store.finishTransition()
}

async function select(index: number, direction: SceneDirection) {
  const scene = scenes[index]
  if (!scene || !store.beginTransition(scene.id, direction)) return

  progress.value = 0
  await preload(scene)
  await nextTick()

  if (!active || store.pendingSceneId !== scene.id) return
  const outgoing = stage.value?.querySelector<HTMLElement>('.selector-slide--current')
  const incoming = stage.value?.querySelector<HTMLElement>(`[data-scene-slide="${scene.id}"]`)

  if (!reducedMotion.value && outgoing && incoming && mist.value) {
    transition = createSceneTransition({
      outgoing,
      incoming,
      mist: mist.value,
      direction,
      onProgress: (value) => {
        progress.value = value
      },
      onComplete: () => {
        transition = undefined
        finishSelection()
      },
    })
  } else {
    finishSelection()
  }
}

function step(direction: SceneDirection) {
  const index = (currentIndex.value + direction + scenes.length) % scenes.length
  void select(index, direction)
}

function choose(index: number) {
  const distance = (index - currentIndex.value + scenes.length) % scenes.length
  if (distance) void select(index, distance <= scenes.length / 2 ? 1 : -1)
}

function openSoundPanel() {
  audioStore.setPanelOpen(!audioStore.panelOpen)
}

function interactiveTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    target.closest('a, button, input, select, textarea, summary, [contenteditable]')
  )
}

function startSwipe(event: PointerEvent) {
  if (event.pointerType === 'mouse' || !event.isPrimary || interactiveTarget(event.target)) return
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY }
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture(event.pointerId)
}

function finishSwipe(event: PointerEvent) {
  if (swipe?.id !== event.pointerId) return
  const dx = event.clientX - swipe.x
  const dy = event.clientY - swipe.y
  swipe = undefined
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
}

function cancelSwipe(event: PointerEvent) {
  if (swipe?.id === event.pointerId) swipe = undefined
}

function handleKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'Escape') {
    header.value?.closeMenu()
    expanded.value = false
    return
  }

  if (
    event.target instanceof HTMLElement &&
    event.target.closest('input, select, textarea, [contenteditable], details[open]')
  )
    return

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    if (!event.repeat) step(event.key === 'ArrowLeft' ? -1 : 1)
  } else if (
    event.key === 'Enter' &&
    !event.repeat &&
    !interactiveTarget(event.target) &&
    !store.isTransitioning
  ) {
    event.preventDefault()
    void router.push(store.currentScene.route)
  }
}

function updateMotion() {
  reducedMotion.value = motionQuery.matches
  if (reducedMotion.value && transition) {
    transition.kill()
    transition = undefined
    finishSelection()
  }
}

onMounted(() => {
  active = true
  const requested = new URLSearchParams(window.location.search).get('scene')
  if (requested && requested !== store.currentSceneId && getSceneById(requested)) {
    store.selectScene(requested)
  }
  motionQuery.addEventListener('change', updateMotion)
  updateMotion()
  window.addEventListener('keydown', handleKeydown)
  for (const scene of scenes) void preload(scene)
})

onBeforeUnmount(() => {
  active = false
  transition?.kill()
  store.cancelTransition()
  audioStore.setPanelOpen(false)
  motionQuery.removeEventListener('change', updateMotion)
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <section
    class="scene-selector"
    aria-labelledby="selector-label"
    :style="theme"
    :data-current-scene="store.currentSceneId"
    :data-transitioning="store.isTransitioning"
    @pointerdown="startSwipe"
    @pointerup="finishSwipe"
    @pointercancel="cancelSwipe"
    @lostpointercapture="cancelSwipe"
  >
    <h1 id="selector-label" class="visually-hidden">场景探索</h1>

    <div ref="stage" class="selector-stage">
      <SceneSlide
        v-for="scene in scenes"
        :key="scene.id"
        :scene="scene"
        :active="scene.id === store.currentSceneId"
        :prepared="scene.id === store.pendingSceneId"
        :reduced-motion="reducedMotion"
        :read-transition-progress="readTransitionProgress"
        :style="{ zIndex: slideZIndex(scene.id) }"
      />
      <div ref="mist" class="selector-dissolve-mist" aria-hidden="true"></div>
    </div>

    <SceneSelectorHeader
      ref="header"
      :studio-route="store.currentScene.route"
      :sounding="audioStore.sounding"
      :panel-open="audioStore.panelOpen"
      :audio-status="audioStatus"
      @open-panel="openSoundPanel"
    />

    <SceneSelectorControls
      :scene="store.currentScene"
      :scenes="scenes"
      :current-index="currentIndex"
      :favorite="favorites.ids.includes(store.currentSceneId)"
      :switching="store.isTransitioning"
      :expanded="expanded"
      @step="step"
      @choose="choose"
      @favorite="favorites.toggle(store.currentSceneId)"
      @details="expanded = !expanded"
    />
  </section>
</template>
