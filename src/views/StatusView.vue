<script setup lang="ts">
import { ArrowRight, AudioLines } from '@lucide/vue'
import { RouterLink, useRoute } from 'vue-router'
import ScenePlayback from '../components/ScenePlayback.vue'
import { useSceneStore } from '../stores/scene'

const route = useRoute()
const scenes = useSceneStore()

defineProps<{ title: string; message: string }>()
</script>

<template>
  <section class="status-page container">
    <AudioLines :size="30" aria-hidden="true" />
    <h1>{{ title }}</h1>
    <p>{{ message }}</p>
    <template v-if="route.name === 'focus'">
      <span>{{ scenes.currentScene.title }}</span>
      <ScenePlayback />
    </template>
    <RouterLink :to="{ name: 'explore' }" class="primary-button">
      场景探索 <ArrowRight :size="17" aria-hidden="true" />
    </RouterLink>
  </section>
</template>
