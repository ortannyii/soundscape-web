<script setup lang="ts">
import { ArrowLeft, AudioLines, CloudRain, Sun, Wind } from '@lucide/vue'
import { computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { categoryLabels, getSceneById } from '../data/scenes'
import { useSceneStore } from '../stores/scene'
import { useFocusStore } from '../stores/focus'
import StatusView from './StatusView.vue'

const props = defineProps<{ id: string }>()
const scene = computed(() => getSceneById(props.id))
const sceneStore = useSceneStore()
const focus = useFocusStore()

watch(
  scene,
  (selected) => {
    if (selected) sceneStore.selectScene(selected.id)
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="scene" class="studio-page">
    <img
      class="studio-page__image"
      :src="scene.cover"
      :style="{ objectPosition: scene.coverPosition }"
      alt=""
    />
    <div class="studio-page__shade"></div>
    <div class="studio-page__inner container">
      <RouterLink :to="{ name: 'explore' }" class="text-link studio-page__back">
        <ArrowLeft :size="17" aria-hidden="true" /> 返回场景探索
      </RouterLink>
      <div class="studio-page__content">
        <div>
          <p class="studio-page__category">{{ categoryLabels[scene.category] }} · 创作工作台</p>
          <h1>{{ scene.title }}</h1>
          <p class="studio-page__description">{{ scene.description }}</p>
          <RouterLink
            class="primary-button studio-focus"
            :to="{ name: 'focus' }"
            @click="
              focus.prepare({
                sceneId: scene.id,
                minutes: focus.minutes,
                goal: focus.goal,
                pomodoro: focus.cycle,
              })
            "
          >
            {{ focus.timer ? '返回专注 · ' + focus.scene.title : '进入专注' }}
          </RouterLink>
        </div>
        <section class="studio-settings" aria-labelledby="defaults-title">
          <h2 id="defaults-title"><AudioLines :size="18" aria-hidden="true" /> 场景初始值</h2>
          <dl>
            <div>
              <dt><CloudRain :size="17" aria-hidden="true" /> 降雨</dt>
              <dd>{{ Math.round(scene.defaultSettings.rainIntensity * 100) }}%</dd>
            </div>
            <div>
              <dt><Wind :size="17" aria-hidden="true" /> 风力</dt>
              <dd>{{ Math.round(scene.defaultSettings.windIntensity * 100) }}%</dd>
            </div>
            <div>
              <dt><Sun :size="17" aria-hidden="true" /> 光照</dt>
              <dd>{{ Math.round(scene.defaultSettings.lightIntensity * 100) }}%</dd>
            </div>
          </dl>
          <p>场景预览 · 调节功能待接入</p>
        </section>
      </div>
    </div>
  </div>
  <StatusView v-else title="场景未找到" message="此场景可能已移除，请重新选择一个场景。" />
</template>
<style scoped>
.studio-focus {
  margin-top: 24px;
}
</style>
