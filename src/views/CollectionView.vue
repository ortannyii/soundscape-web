<script setup lang="ts">
import {
  ArrowDownWideNarrow,
  ArrowRight,
  AudioLines,
  ChevronDown,
  ListFilter,
  Search,
  X,
} from '@lucide/vue'
import { computed, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import ToastNotice from '../components/ToastNotice.vue'
import WorkCard from '../components/WorkCard.vue'
import WorkNameDialog from '../components/WorkNameDialog.vue'
import { useNotice } from '../composables/useNotice'
import { scenes } from '../data/scenes'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import type { Work } from '../types/work'
import { cleanWorkName, selectWorks, type WorkSort } from '../works/works'

const works = useWorksStore()
const sceneStore = useSceneStore()

// Reopening a card should load its saved values, even if the same work has a draft.
// Returning from focus takes a different route and keeps the session snapshot.
onBeforeRouteLeave((to) => {
  if (to.name === 'studio' && to.query.work) sceneStore.clearWork()
})

const { notice, notify } = useNotice()

const query = ref('')
const sceneId = ref('all')
const sort = ref<WorkSort>('updated')
const editing = shallowRef<Work | null>(null)
const deleting = shallowRef<Work | null>(null)

const sceneOptions = scenes.map((scene) => ({ id: scene.id, title: scene.title }))

const visibleWorks = computed(() =>
  selectWorks(works.works, { query: query.value, sceneId: sceneId.value, sort: sort.value }),
)
const filtersActive = computed(() => query.value.trim() !== '' || sceneId.value !== 'all')

function resetFilters() {
  query.value = ''
  sceneId.value = 'all'
}

function sceneTitle(id: string) {
  return scenes.find((scene) => scene.id === id)?.title ?? '未知场景'
}

function renameWork(name: string) {
  const target = editing.value
  if (!target) return
  editing.value = null
  if (cleanWorkName(target.name) === name) return

  const updated = works.updateWork(target.id, { name })
  if (!updated) {
    notify('重命名失败，请稍后再试。', 'error')
  } else if (works.storageFailed) {
    notify('名称已更新，但浏览器存储不可用，刷新后可能丢失。', 'error')
  } else {
    notify('作品已重命名。')
  }
}

function deleteWork() {
  const target = deleting.value
  if (!target) return
  deleting.value = null
  if (!works.removeWork(target.id)) {
    notify('这个作品已经不存在了。', 'error')
    return
  }
  if (works.storageFailed) {
    notify('作品已删除，但浏览器存储不可用，刷新后可能仍然存在。', 'error')
  } else {
    notify(`已删除《${target.name}》。`)
  }
}
</script>

<template>
  <div class="explore-page container collection-page">
    <section class="explore-heading collection-heading">
      <h1>我的声境</h1>
      <p>保存过的声境都在这里，可以重新打开、改名或删除。</p>
      <RouterLink :to="{ name: 'explore' }" class="text-link">
        继续探索场景 <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </section>

    <template v-if="works.works.length">
      <div class="explore-toolbar collection-toolbar">
        <div class="search-field" role="search" aria-label="作品搜索">
          <Search :size="20" aria-hidden="true" />
          <input
            v-model="query"
            type="search"
            aria-label="搜索作品名称"
            placeholder="搜索作品名称"
          />
          <button v-if="query" type="button" aria-label="清除搜索" @click="query = ''">
            <X :size="17" aria-hidden="true" />
          </button>
        </div>

        <label class="sort-field collection-toolbar__field">
          <ListFilter :size="17" aria-hidden="true" />
          <select v-model="sceneId" aria-label="按场景筛选">
            <option value="all">全部场景</option>
            <option v-for="scene in sceneOptions" :key="scene.id" :value="scene.id">
              {{ scene.title }}
            </option>
          </select>
          <ChevronDown :size="15" aria-hidden="true" />
        </label>

        <label class="sort-field collection-toolbar__field collection-toolbar__sort">
          <ArrowDownWideNarrow :size="17" aria-hidden="true" />
          <select v-model="sort" aria-label="作品排序">
            <option value="updated">最近更新</option>
            <option value="created">最近创建</option>
            <option value="name">按名称排序</option>
          </select>
          <ChevronDown :size="15" aria-hidden="true" />
        </label>
      </div>

      <p class="explore-count" aria-live="polite">
        {{ filtersActive ? `筛选出 ${visibleWorks.length} 个作品` : `共 ${works.count} 个作品` }}
      </p>

      <section v-if="visibleWorks.length" class="work-grid" aria-labelledby="work-list-title">
        <h2 id="work-list-title" class="visually-hidden">作品列表</h2>
        <WorkCard
          v-for="work in visibleWorks"
          :key="work.id"
          :work="work"
          @edit="editing = $event"
          @remove="deleting = $event"
        />
      </section>

      <div v-else class="empty-state">
        <Search :size="26" aria-hidden="true" />
        <h2>没有符合条件的作品</h2>
        <p>换个关键词或场景试试，或者清除筛选条件。</p>
        <button type="button" class="secondary-button" @click="resetFilters">清除筛选</button>
      </div>
    </template>

    <div v-else class="empty-state">
      <AudioLines :size="26" aria-hidden="true" />
      <h2>还没有保存的作品</h2>
      <p>去工作台调好画面参数，给它起个名字，它就会出现在这里。</p>
      <RouterLink :to="{ name: 'explore' }" class="secondary-button">
        探索场景 <ArrowRight :size="17" aria-hidden="true" />
      </RouterLink>
    </div>

    <WorkNameDialog
      v-if="editing"
      heading="重命名作品"
      :hint="`来自${sceneTitle(editing.sceneId)}，只修改名称，场景与参数保持不变。`"
      :initial-name="editing.name"
      confirm-text="保存名称"
      @submit="renameWork"
      @close="editing = null"
    />
    <ConfirmDialog
      v-if="deleting"
      heading="删除这个作品？"
      :message="`《${deleting.name}》将从「我的声境」中移除，删除后无法恢复。`"
      confirm-text="删除作品"
      @confirm="deleteWork"
      @cancel="deleting = null"
    />
    <ToastNotice
      v-if="notice"
      :key="notice.id"
      :text="notice.text"
      :tone="notice.tone"
      @close="notice = null"
    />
  </div>
</template>

<style scoped>
.collection-toolbar .collection-toolbar__field {
  margin-inline-start: 0;
}

.collection-toolbar .collection-toolbar__sort {
  margin-inline-start: auto;
}

.work-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 20px;
}

@media (max-width: 720px) {
  .collection-toolbar .collection-toolbar__field {
    flex: 1;
    min-width: 0;
  }

  .collection-toolbar .collection-toolbar__sort {
    margin-inline-start: 0;
  }

  .collection-toolbar select {
    min-width: 0;
    flex: 1;
  }

  .work-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
}
</style>
