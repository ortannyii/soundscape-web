<script setup lang="ts">
import type { ScenePreset } from '../../types/scene'
import SceneEnvironment from './SceneEnvironment.vue'
import SceneVisual from './SceneVisual.vue'

defineProps<{
  scene: ScenePreset
  active: boolean
  prepared: boolean
  reducedMotion: boolean
  readTransitionProgress: () => number
}>()
</script>

<template>
  <div
    class="selector-slide"
    :class="{ 'selector-slide--current': active }"
    :data-scene-slide="scene.id"
    aria-hidden="true"
  >
    <SceneVisual
      :scene="scene"
      :active="active"
      :reduced-motion="reducedMotion"
      :read-transition-progress="readTransitionProgress"
    />
    <div class="selector-slide__scrim"></div>
    <div class="selector-slide__type" data-scene-depth="typography">
      <p class="selector-scene-title" :style="{ '--title-length': scene.englishTitle.length }">
        <span v-for="word in scene.englishTitle.split(' ')" :key="word">{{ word }}</span>
      </p>
    </div>
    <SceneEnvironment
      v-if="(active || prepared) && !reducedMotion"
      :scene-id="scene.id"
    />
  </div>
</template>
