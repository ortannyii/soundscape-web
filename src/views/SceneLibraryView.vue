<script setup lang="ts">
import { ArrowDownWideNarrow, ArrowRight, Bookmark, ChevronDown, Search, X } from '@lucide/vue'
import { computed, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import SceneCard from '../components/SceneCard.vue'
import ScenePreview from '../components/ScenePreview.vue'
import { categoryLabels, scenes } from '../data/scenes'
import { useFavoritesStore } from '../stores/favorites'
import type { SceneCategory, ScenePreset } from '../types/scene'

const route = useRoute()
const favorites = useFavoritesStore()
const search = ref('')
const category = ref<SceneCategory | 'all'>('all')
const sortOrder = ref<'featured' | 'title'>('featured')
const preview = shallowRef<ScenePreset>()

const filters: { value: SceneCategory | 'all'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'urban', label: categoryLabels.urban },
  { value: 'cozy', label: categoryLabels.cozy },
  { value: 'nature', label: categoryLabels.nature },
]

const favoritesOnly = computed(() => route.query.view === 'favorites')
const filtersActive = computed(() => Boolean(search.value.trim()) || category.value !== 'all')
const visibleScenes = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  const filtered = scenes.filter((scene) => {
    if (favoritesOnly.value && !favorites.ids.includes(scene.id)) return false
    if (category.value !== 'all' && scene.category !== category.value) return false
    const searchableText = [scene.title, scene.englishTitle, scene.description, ...scene.keywords]
    return searchableText.some((item) => item.toLocaleLowerCase().includes(query))
  })

  if (sortOrder.value === 'title') filtered.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  return filtered
})

function resetFilters() {
  search.value = ''
  category.value = 'all'
}

watch(favoritesOnly, () => {
  resetFilters()
  preview.value = undefined
})
</script>

<template>
  <div class="explore-page container">
    <section class="explore-heading">
      <h1>{{ favoritesOnly ? '我的收藏' : '场景列表' }}</h1>
      <p>
        {{
          favoritesOnly ? '再次回到喜欢的声境。' : '从城市夜雨到林间溪流，找一处适合当下的声境。'
        }}
      </p>
      <RouterLink :to="{ name: 'explore' }" class="text-link">
        返回沉浸选景 <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </section>

    <div class="explore-toolbar">
      <div class="search-field" role="search" aria-label="场景搜索">
        <Search :size="20" aria-hidden="true" />
        <input v-model="search" type="search" aria-label="搜索场景" placeholder="搜索场景" />
        <button v-if="search" type="button" aria-label="清除搜索" @click="search = ''">
          <X :size="17" aria-hidden="true" />
        </button>
      </div>

      <div class="category-filters" role="group" aria-label="场景分类">
        <button
          v-for="filter in filters"
          :key="filter.value"
          type="button"
          :aria-pressed="category === filter.value"
          @click="category = filter.value"
        >
          {{ filter.label }}
        </button>
      </div>

      <label class="sort-field">
        <ArrowDownWideNarrow :size="17" aria-hidden="true" />
        <select v-model="sortOrder" aria-label="场景排序">
          <option value="featured">推荐顺序</option>
          <option value="title">按名称排序</option>
        </select>
        <ChevronDown :size="15" aria-hidden="true" />
      </label>
    </div>

    <p class="explore-count" aria-live="polite">{{ visibleScenes.length }} 个场景</p>

    <section v-if="visibleScenes.length" class="scene-grid" aria-labelledby="scene-list-title">
      <h2 id="scene-list-title" class="visually-hidden">场景列表</h2>
      <SceneCard
        v-for="scene in visibleScenes"
        :key="scene.id"
        :scene="scene"
        @preview="preview = $event"
      />
    </section>
    <div v-else class="empty-state">
      <component
        :is="favoritesOnly && !filtersActive ? Bookmark : Search"
        :size="26"
        aria-hidden="true"
      />
      <h2>{{ favoritesOnly && !filtersActive ? '还没有收藏场景' : '没有符合条件的场景' }}</h2>
      <p>
        {{
          filtersActive ? '试试其他关键词，或者清除筛选条件。' : '收藏喜欢的场景，方便下次回来。'
        }}
      </p>
      <button v-if="filtersActive" type="button" class="secondary-button" @click="resetFilters">
        清除筛选
      </button>
      <RouterLink v-else :to="{ name: 'explore' }" class="secondary-button">
        探索场景 <ArrowRight :size="17" aria-hidden="true" />
      </RouterLink>
    </div>

    <ScenePreview v-if="preview" :scene="preview" @close="preview = undefined" />
  </div>
</template>
