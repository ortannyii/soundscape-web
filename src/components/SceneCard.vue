<script setup lang="ts">
import { ArrowUpRight, Bookmark, ScanLine } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { categoryLabels } from '../data/scenes'
import { useFavoritesStore } from '../stores/favorites'
import type { ScenePreset } from '../types/scene'

const props = defineProps<{ scene: ScenePreset }>()
const emit = defineEmits<{ preview: [scene: ScenePreset] }>()
const favorites = useFavoritesStore()
const isFavorite = computed(() => favorites.ids.includes(props.scene.id))
</script>

<template>
  <article class="scene-card">
    <div class="scene-card__cover">
      <button
        type="button"
        class="scene-card__preview"
        :aria-label="`预览${scene.title}`"
        @click="emit('preview', scene)"
      >
        <img :src="scene.cover" :style="{ objectPosition: scene.coverPosition }" alt="" />
        <span class="scene-card__preview-icon" aria-hidden="true"><ScanLine :size="20" /></span>
      </button>
      <span class="scene-card__category">{{ categoryLabels[scene.category] }}</span>
      <button
        type="button"
        :class="['scene-card__bookmark', { 'is-favorite': isFavorite }]"
        :aria-label="`收藏${scene.title}`"
        :aria-pressed="isFavorite"
        :title="isFavorite ? '取消收藏' : '收藏场景'"
        @click="favorites.toggle(scene.id)"
      >
        <Bookmark :size="17" aria-hidden="true" />
      </button>
    </div>
    <div class="scene-card__content">
      <div class="scene-card__name">
        <h3>{{ scene.title }}</h3>
        <p lang="en">{{ scene.englishTitle }}</p>
      </div>
      <RouterLink
        :to="{ name: 'studio', params: { id: scene.id } }"
        class="scene-card__enter"
        :aria-label="`进入${scene.title}工作台`"
        title="进入工作台"
      >
        <ArrowUpRight :size="19" aria-hidden="true" />
      </RouterLink>
    </div>
  </article>
</template>
