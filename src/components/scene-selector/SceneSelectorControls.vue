<script setup lang="ts">
import { ArrowLeft, ArrowRight, Bookmark } from '@lucide/vue'
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { getAudioManager, type UISoundSequence } from '../../audio/AudioManager'
import { getAudioPage } from '../../audio/audioConfig'
import type { ScenePreset } from '../../types/scene'

const props = defineProps<{
  scene: ScenePreset
  scenes: readonly ScenePreset[]
  currentIndex: number
  /** The scene on its way in, or the current one. */
  nextIndex: number
  favorite: boolean
  switching: boolean
}>()

const emit = defineEmits<{
  step: [direction: -1 | 1]
  choose: [index: number]
  favorite: [event: MouseEvent]
  /** True as the visitor walks into the scene, false if the way was barred. */
  enter: [walking: boolean]
}>()
const router = useRouter()
const footer = useTemplateRef('footer')
let openingSound: UISoundSequence | undefined
let entered = false

function select(index: number) {
  if (!props.switching) emit('choose', index)
}

function enterWorld(event: MouseEvent, navigate: (event: MouseEvent) => Promise<unknown>) {
  if (props.switching || openingSound || entered) {
    event.preventDefault()
    return
  }
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    void navigate(event)
    return
  }

  const destination = router.resolve(props.scene.route).fullPath
  const origin = router.currentRoute.value.fullPath
  const scene = getAudioPage(props.scene.id)?.pageId
  const sound = getAudioManager().beginUISoundSequence()
  openingSound = sound
  sound.play('world-tap', scene)
  emit('enter', true)

  // The committed route starts the page fade and can already unmount this slide.
  const removeHook = router.afterEach((to, from, failure) => {
    if (
      failure ||
      to.fullPath !== destination ||
      from.fullPath !== origin ||
      openingSound !== sound
    )
      return
    openingSound = undefined
    entered = true
    sound.play('scene-whoosh', scene)
  })
  void navigate(event)
    .catch(() => undefined)
    .finally(() => {
      removeHook()
      if (!entered) emit('enter', false)
      if (openingSound === sound) {
        openingSound = undefined
        sound.cancel()
      }
    })
}

onMounted(() => {
  // The worlds in the pearls drift so slowly that small steps look the same. Without them, the
  // browser would work out the styles of the page anew in every frame.
  for (const { effect } of footer.value?.getAnimations({ subtree: true }) ?? []) {
    const duration = Number(effect?.getTiming().duration)
    if (duration > 1000) effect?.updateTiming({ easing: `steps(${Math.round(duration / 60)})` })
  }
})

onBeforeUnmount(() => {
  openingSound?.cancel()
  openingSound = undefined
})
</script>

<template>
  <div class="selector-arrows" aria-label="切换场景">
    <button
      type="button"
      class="selector-arrow"
      aria-label="上一场景"
      :aria-disabled="switching"
      @click="emit('step', -1)"
    >
      <ArrowLeft :size="22" :stroke-width="1.6" aria-hidden="true" />
    </button>
    <button
      type="button"
      class="selector-arrow"
      aria-label="下一场景"
      :aria-disabled="switching"
      @click="emit('step', 1)"
    >
      <ArrowRight :size="22" :stroke-width="1.6" aria-hidden="true" />
    </button>
  </div>

  <footer ref="footer" class="selector-footer">
    <nav class="selector-pearls" aria-label="选择场景">
      <button
        v-for="(item, index) in scenes"
        :key="item.id"
        type="button"
        class="selector-pearl"
        :aria-label="item.title"
        :aria-current="index === nextIndex ? 'true' : undefined"
        :aria-disabled="switching"
        @click="select(index)"
      >
        <span class="glass-pearl">
          <img
            :src="item.cover"
            :style="{ objectPosition: item.coverPosition }"
            alt=""
            draggable="false"
          />
        </span>
        <span class="selector-pearl__name" aria-hidden="true">{{ item.title }}</span>
      </button>
    </nav>

    <RouterLink v-slot="{ href, navigate }" :to="scene.route" custom>
      <a
        :href="href"
        class="selector-enter"
        :aria-label="`走进${scene.title}`"
        :aria-disabled="switching"
        @click="enterWorld($event, navigate)"
      >
        <!-- The same pearl as the button on the home page. -->
        <span class="hero__arrow">
          <ArrowRight :size="25" :stroke-width="1.6" aria-hidden="true" />
        </span>
        <span class="selector-enter__label">走进去</span>
      </a>
    </RouterLink>

    <button
      type="button"
      class="glass-button selector-bookmark"
      :aria-label="`收藏${scene.title}`"
      :aria-pressed="favorite"
      @click="emit('favorite', $event)"
    >
      <Bookmark :size="19" :stroke-width="1.6" aria-hidden="true" />
    </button>

    <!-- The pictures say this to everyone who can see them. -->
    <p class="visually-hidden">{{ scene.description }}</p>
    <p class="visually-hidden" aria-live="polite">
      {{ currentIndex + 1 }} / {{ scenes.length }} · {{ scene.title }}
    </p>
  </footer>
</template>
