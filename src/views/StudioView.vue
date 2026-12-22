<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import SceneTitle from '../components/SceneTitle.vue'
import SceneCanvas from '../components/studio/SceneCanvas.vue'
import SettingPearls from '../components/studio/SettingPearls.vue'
import { getSceneById } from '../data/scenes'
import { createTitleStage, titleStageKey } from '../effects/title/titleStage'
import { useSceneStore } from '../stores/scene'
import StatusView from './StatusView.vue'

const props = defineProps<{ id: string }>()
const scene = computed(() => getSceneById(props.id))
const sceneStore = useSceneStore()
const page = ref<HTMLElement>()
const light = ref<HTMLCanvasElement>()
const titles = createTitleStage({ reach: 1.2 })
provide(titleStageKey, titles)

watch(
  scene,
  (selected) => {
    if (selected) sceneStore.selectScene(selected.id)
  },
  { immediate: true },
)

onMounted(() => {
  if (!scene.value || !page.value || !light.value) return
  titles.attach(page.value, light.value)
  titles.open(scene.value.id)
})
onBeforeUnmount(() => titles.dispose())
</script>

<template>
  <div
    v-if="scene"
    ref="page"
    class="studio-page"
    :style="{ '--pearl-accent': scene.theme.accent, backgroundColor: scene.theme.background }"
  >
    <SceneCanvas
      class="studio-page__image"
      :scene-id="scene.id"
      :cover="scene.cover"
      :settings="scene.defaultSettings"
    />
    <div class="studio-page__shade"></div>
    <div class="studio-page__inner container">
      <RouterLink
        :to="{ name: 'explore' }"
        class="glass-button studio-page__back"
        aria-label="返回场景探索"
      >
        <ArrowLeft :size="20" :stroke-width="1.6" aria-hidden="true" />
      </RouterLink>
      <div class="studio-page__content">
        <div class="studio-page__title">
          <h1 class="visually-hidden">{{ scene.title }}</h1>
          <SceneTitle :scene="scene" upright="never" />
        </div>
        <SettingPearls :settings="scene.defaultSettings" />
      </div>
    </div>
    <canvas ref="light" class="studio-page__light" aria-hidden="true"></canvas>
  </div>
  <StatusView v-else title="场景未找到" message="此场景可能已移除，请重新选择一个场景。" />
</template>
