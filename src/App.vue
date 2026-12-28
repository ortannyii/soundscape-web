<script setup lang="ts">
import { computed, nextTick, provide, ref, watch, watchEffect } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { useLibrarySync } from './composables/useLibrarySync'
import PageTransition from './components/PageTransition.vue'
import SiteHeader from './components/SiteHeader.vue'
import SoundPanel from './components/SoundPanel.vue'
import { useAudioStore } from './stores/audio'
import { useSceneStore } from './stores/scene'
import { useFocusStore } from './stores/focus'
import { formatTime } from './focus/session'
import { getSceneById } from './data/scenes'
import { pageJourneyKey, type PageJourneyFrame } from './engines/pageJourney'

useLibrarySync()
const route = useRoute()
const audioStore = useAudioStore()
const sceneStore = useSceneStore()
const focus = useFocusStore()
watchEffect(() => {
  const title = route.meta.title
  const page = typeof title === 'string' ? title + ' · SoundScape 声境' : 'SoundScape 声境'
  const phase = focus.resting ? '休息' : '专注'
  document.title = focus.timer
    ? `${formatTime(focus.remaining)} ${phase}${focus.running ? '中' : '已暂停'} · ${page}`
    : page
})
audioStore.initialize()
const audioSelection = computed(() => {
  if (route.name === 'focus') return { id: focus.scene.id, settings: focus.selection.settings }
  if (route.name === 'home') return { id: 'home' }
  if (
    route.name === 'studio' &&
    getSceneById(String(route.params.id))?.id !== sceneStore.currentSceneId
  ) {
    // The incoming studio applies its preset or saved work after the route transition.
    return null
  }
  if (route.name === 'explore' || route.name === 'studio') {
    const { rainIntensity, windIntensity } = sceneStore.settings
    return { id: sceneStore.currentSceneId, settings: { rainIntensity, windIntensity } }
  }
  return null
})
watch(
  audioSelection,
  (selection) => audioStore.setPage(selection?.id ?? null, selection?.settings),
  {
    immediate: true,
  },
)
const mainContent = ref<HTMLElement | null>(null)
const pageTransition = ref<InstanceType<typeof PageTransition> | null>(null)
const journeyFrame: Readonly<PageJourneyFrame> = {
  get time() {
    return pageTransition.value?.frame.time ?? -1
  },
  get gather() {
    return pageTransition.value?.frame.gather ?? 0
  },
  get originX() {
    return pageTransition.value?.frame.originX ?? 0.5
  },
  get originY() {
    return pageTransition.value?.frame.originY ?? 0.5
  },
  get radius() {
    return pageTransition.value?.frame.radius ?? 0
  },
}
const journeyActive = computed(() => pageTransition.value?.active ?? false)
const showHeader = computed(
  () =>
    route.name !== 'focus' &&
    route.name !== 'analytics' &&
    (route.name !== 'explore' ||
      route.query.view === 'library' ||
      route.query.view === 'favorites'),
)

provide(pageJourneyKey, {
  active: journeyActive,
  frame: journeyFrame,
  start: (hero, button) => pageTransition.value?.start(hero, button) ?? false,
})

watch([() => route.path, journeyActive], async ([, active]) => {
  audioStore.setPanelOpen(false)
  if (active) return
  await nextTick()
  mainContent.value?.focus({ preventScroll: true })
})
</script>

<template>
  <a
    class="skip-link"
    href="#main-content"
    :inert="journeyActive"
    @click.prevent="mainContent?.focus()"
  >
    跳到主要内容
  </a>
  <SiteHeader v-if="showHeader" :inert="journeyActive" />
  <main id="main-content" ref="mainContent" tabindex="-1" :inert="journeyActive">
    <RouterView v-slot="{ Component, route: current }">
      <Transition name="page-soft" mode="out-in" :css="!journeyActive">
        <component :is="Component" :key="current.path" />
      </Transition>
    </RouterView>
  </main>
  <p v-if="journeyActive" class="visually-hidden" role="status">正在进入场景探索</p>
  <SoundPanel v-if="route.name !== 'focus'" />
  <PageTransition ref="pageTransition" />
</template>
