<script setup lang="ts">
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ChartNoAxesColumn,
  ChevronDown,
  ListFilter,
  Search,
  X,
} from '@lucide/vue'
import { computed, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import ToastNotice from '../components/ToastNotice.vue'
import WorkCard from '../components/WorkCard.vue'
import WorkNameDialog from '../components/WorkNameDialog.vue'
import { useNotice } from '../composables/useNotice'
import { scenes } from '../data/scenes'
import { useFocusEntry } from '../composables/useFocusEntry'
import { writeDraft } from '../works/drafts'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import type { Work } from '../types/work'
import { cleanWorkName, selectWorks, type WorkSort } from '../works/works'

const router = useRouter()
const { focus, enterFromWork } = useFocusEntry()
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

function focusWork(work: Work) {
  if (enterFromWork(work)) void router.push({ name: 'focus' })
}

function currentVersion(target: Work) {
  works.refresh()
  const latest = works.getWork(target.id)
  if (!latest || latest.updatedAt !== target.updatedAt || latest.name !== target.name) {
    notify('这份作品已在其他页面变化，请核对列表后重试。', 'error')
    return false
  }
  return true
}

function renameWork(name: string) {
  const target = editing.value
  if (!target) return
  editing.value = null
  if (cleanWorkName(target.name) === name || !currentVersion(target)) return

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
  if (!currentVersion(target)) return
  if (!works.removeWork(target.id)) {
    notify('这个作品已经不存在了。', 'error')
    return
  }
  if (works.storageFailed) {
    notify('作品已删除，但浏览器存储不可用，刷新后可能仍然存在。', 'error')
  } else {
    writeDraft(target.sceneId, target.id, null)
    notify(`已删除《${target.name}》。`)
  }
}
</script>

<template>
  <div class="collection">
    <div
      class="collection__backdrop"
      aria-hidden="true"
      :style="{ backgroundImage: 'url(' + sceneStore.currentScene.cover + ')' }"
    ></div>
    <div class="container explore-page collection-page">
      <section class="explore-heading collection-heading">
        <div>
          <h1>我的声境</h1>
          <p class="explore-count" aria-live="polite">
            {{
              filtersActive
                ? `找到 ${visibleWorks.length} 个作品`
                : works.count
                  ? `已保存 ${works.count} 个作品`
                  : '还没有保存的作品，从一个场景开始创作吧。'
            }}
          </p>
        </div>
        <div class="collection-links">
          <RouterLink :to="{ name: 'analytics' }" class="text-link">
            <ChartNoAxesColumn :size="17" aria-hidden="true" />专注统计
          </RouterLink>
          <RouterLink :to="{ name: 'explore' }" class="text-link create-link">
            继续探索场景 <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
        </div>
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

        <section v-if="visibleWorks.length" class="work-grid" aria-labelledby="work-list-title">
          <h2 id="work-list-title" class="visually-hidden">作品列表</h2>
          <WorkCard
            v-for="work in visibleWorks"
            :key="work.id"
            :work="work"
            :timer-active="!!focus.timer"
            :current="focus.timer?.workId === work.id"
            @focus="focusWork"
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

      <section v-else class="work-grid starting-scenes" aria-label="选择创作场景">
        <RouterLink
          v-for="preset in scenes"
          :key="preset.id"
          class="starting-scene"
          :to="preset.route"
          :aria-label="'进入' + preset.title + '工作台'"
        >
          <img :src="preset.cover" :style="{ objectPosition: preset.coverPosition }" alt="" />
          <span
            >{{ preset.title }}<small lang="en">{{ preset.englishTitle }}</small></span
          >
          <ArrowRight :size="20" aria-hidden="true" />
        </RouterLink>
      </section>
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
.collection {
  isolation: isolate;
  position: relative;
  background: #0a0d14;
}
.collection__backdrop {
  position: absolute;
  inset: 0 0 auto;
  height: min(68vh, 620px);
  background-size: cover;
  background-position: 50% 34%;
  z-index: -1;
  opacity: 0.35;
  mask-image: linear-gradient(180deg, #000, transparent);
}
.collection__backdrop::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #0a0d14d9, #0a0d1440 68%, transparent);
}
.collection-heading,
.collection-links {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
}
.collection-heading {
  margin-bottom: 32px;
}
.collection-heading h1 {
  font-size: clamp(36px, 4vw, 54px);
}
.explore-count {
  color: #d4d7e1;
  margin-top: 12px;
  font-size: 14px;
}
.collection-links {
  gap: 26px;
}
.collection-links .text-link {
  color: #f2f3fa;
  min-height: 44px;
}
.create-link {
  padding: 0 19px;
  border-radius: 30px;
  border: 1px solid #ffffff42;
  background: #ffffff0f;
}
.collection-links a:hover {
  color: white;
  text-shadow: 0 0 14px #ffffffaa;
}
.create-link:hover {
  background: #ffffff20;
}
.collection-toolbar {
  margin-bottom: 26px;
  padding-top: 25px;
  border-top: 1px solid #ffffff28;
}
.collection-toolbar :is(.search-field, .sort-field) {
  background: #10141e99;
  border-color: #ffffff30;
  border-radius: 28px;
  color: #d8dce9;
  backdrop-filter: blur(15px);
}
.collection-toolbar :is(.search-field, .sort-field):focus-within {
  border-color: #ffffff9c;
}
.starting-scene {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  align-items: end;
  justify-content: space-between;
  padding: clamp(20px, 2vw, 32px);
  aspect-ratio: 1.06;
  border: 1px solid #ffffff38;
  border-radius: 20px;
  font: 500 clamp(25px, 2.4vw, 36px)/1.2 var(--font-display);
}
.starting-scene img,
.starting-scene::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -2;
  transition: transform 1s ease;
}
.starting-scene::after {
  content: '';
  z-index: -1;
  background: linear-gradient(transparent 25%, #080d1699 75%, #070912ef);
}
.starting-scene:hover img {
  transform: scale(1.05);
}
.starting-scene small {
  display: block;
  font-size: 21px;
  font-style: italic;
  color: #eeeff5bf;
  margin-top: 7px;
}
.starting-scene svg {
  border: 1px solid #ffffff57;
  background: #ffffff17;
  border-radius: 50%;
  padding: 10px;
  width: 44px;
  height: 44px;
}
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
  .collection-heading {
    margin-bottom: 20px;
  }
  .collection-links {
    width: 100%;
    gap: 10px;
    justify-content: flex-start;
  }
  .collection-links .text-link {
    font-size: 14px;
  }
  .create-link {
    margin-left: auto;
    padding: 0 13px;
  }
  .collection-toolbar {
    padding-top: 18px;
    margin-bottom: 18px;
  }
  .starting-scene {
    aspect-ratio: 1.8;
  }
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
