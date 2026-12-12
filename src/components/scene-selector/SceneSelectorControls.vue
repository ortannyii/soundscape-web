<script setup lang="ts">
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, ChevronUp } from '@lucide/vue'
import { onBeforeUnmount } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { getAudioManager, type UISoundSequence } from '../../audio/AudioManager'
import { getAudioPage } from '../../audio/audioConfig'
import type { ScenePreset } from '../../types/scene'

const props = defineProps<{
  scene: ScenePreset
  scenes: readonly ScenePreset[]
  currentIndex: number
  favorite: boolean
  switching: boolean
  expanded: boolean
}>()

const emit = defineEmits<{
  step: [direction: -1 | 1]
  choose: [index: number]
  favorite: []
  details: []
}>()
const router = useRouter()
let openingSound: UISoundSequence | undefined
let entered = false

function number(index: number) {
  return String(index + 1).padStart(2, '0')
}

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
      if (openingSound === sound) {
        openingSound = undefined
        sound.cancel()
      }
    })
}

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

  <footer class="selector-footer">
    <div class="selector-footer__info">
      <p class="selector-count">
        <strong>{{ number(currentIndex) }}</strong>
        <span> / {{ String(scenes.length).padStart(2, '0') }}</span>
        <span class="selector-count__category">{{ scene.subtitle }}</span>
      </p>
      <div class="selector-footer__title">
        <h2>{{ scene.title }}</h2>
        <button
          type="button"
          class="selector-bookmark"
          :aria-label="`收藏${scene.title}`"
          :aria-pressed="favorite"
          @click="emit('favorite')"
        >
          <Bookmark :size="17" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="selector-info-toggle"
          aria-label="场景详情"
          :aria-expanded="expanded"
          aria-controls="selector-description"
          @click="emit('details')"
        >
          <ChevronUp :size="19" aria-hidden="true" />
        </button>
      </div>
      <div id="selector-description" :class="['selector-description', { 'is-expanded': expanded }]">
        <p>{{ scene.description }}</p>
        <ul class="selector-sound-tags" aria-label="场景声音元素">
          <li v-for="tag in scene.soundTags" :key="tag">{{ tag }}</li>
        </ul>
      </div>
    </div>

    <RouterLink v-slot="{ href, navigate }" :to="scene.route" custom>
      <a
        :href="href"
        class="selector-enter"
        :aria-disabled="switching"
        @click="enterWorld($event, navigate)"
      >
        Enter this world <ArrowUpRight :size="20" :stroke-width="1.7" aria-hidden="true" />
      </a>
    </RouterLink>

    <nav class="selector-progress" aria-label="选择场景">
      <button
        v-for="(item, index) in scenes"
        :key="item.id"
        type="button"
        :aria-label="`场景 ${number(index)} · ${item.title}`"
        :aria-current="index === currentIndex ? 'true' : undefined"
        :aria-disabled="switching"
        @click="select(index)"
      >
        <span aria-hidden="true"></span>
        <span aria-hidden="true">{{ item.englishTitle.split(' ').at(-1) }}</span>
      </button>
    </nav>

    <p class="visually-hidden" aria-live="polite">
      {{ number(currentIndex) }} / {{ scenes.length }} · {{ scene.title }}
    </p>
  </footer>
</template>
