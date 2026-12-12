<script setup lang="ts">
import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'
import SceneSlider from '../components/scene-selector/SceneSlider.vue'
import { pageJourneyKey } from '../engines/pageJourney'
import SceneLibraryView from './SceneLibraryView.vue'

const route = useRoute()
const journey = inject(pageJourneyKey)
const showLibrary = computed(
  () => route.query.view === 'library' || route.query.view === 'favorites',
)
</script>

<template>
  <Transition name="selector-page" mode="out-in" :css="!journey?.active.value">
    <SceneLibraryView v-if="showLibrary" />
    <SceneSlider v-else />
  </Transition>
</template>
