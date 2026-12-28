<script setup lang="ts">
import { ArrowLeft, LibraryBig } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ToastNotice from '../components/ToastNotice.vue'
import ScenePlayback from '../components/ScenePlayback.vue'
import WorkNameDialog from '../components/WorkNameDialog.vue'
import StudioControls from '../components/studio/StudioControls.vue'
import StudioPreview from '../components/studio/StudioPreview.vue'
import { useNotice } from '../composables/useNotice'
import { categoryLabels, getSceneById } from '../data/scenes'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import StatusView from './StatusView.vue'

const props = defineProps<{ id: string }>()

const route = useRoute()
const router = useRouter()
const sceneStore = useSceneStore()
const works = useWorksStore()
const { notice, notify } = useNotice()

const scene = computed(() => getSceneById(props.id))
const saving = ref(false)
const activeWork = computed(() =>
  sceneStore.activeWorkId ? works.getWork(sceneStore.activeWorkId) : undefined,
)

function syncStudio() {
  const preset = scene.value
  if (!preset || route.name !== 'studio') return

  const workParam = typeof route.query.work === 'string' ? route.query.work : null
  const requested = workParam ? works.getWork(workParam) : undefined

  if (requested && requested.sceneId !== preset.id) {
    void router.replace({
      name: 'studio',
      params: { id: requested.sceneId },
      query: { work: requested.id },
    })
    return
  }

  const sceneChanged = sceneStore.currentSceneId !== preset.id
  sceneStore.selectScene(preset.id)

  if (requested) {
    if (sceneChanged || sceneStore.activeWorkId !== requested.id) {
      sceneStore.loadWork(requested.id, requested.settings)
    }
    return
  }

  if (workParam) {
    notify('这个作品已经不在了，已按场景默认值打开。', 'error')
    void router.replace({ name: 'studio', params: { id: preset.id } })
    return
  }

  if (!sceneChanged && sceneStore.activeWorkId) {
    sceneStore.clearWork()
    sceneStore.resetSettings()
  }
}

watch([() => props.id, () => route.query.work], syncStudio, { immediate: true })

const saveSummary = computed(() => {
  const preset = scene.value
  if (!preset) return ''
  const rain = Math.round(sceneStore.settings.rainIntensity * 100)
  const wind = Math.round(sceneStore.settings.windIntensity * 100)
  const light = Math.round(sceneStore.settings.lightIntensity * 100)
  const rainLabel = preset.visualConfig.effect === 'snow' ? '降雪' : '降雨'
  return `${preset.title} · ${rainLabel} ${rain}% · 风力 ${wind}% · 光照 ${light}%`
})

const saveHeading = computed(() => (activeWork.value ? '保存修改' : '保存作品'))
const saveConfirmText = computed(() => (activeWork.value ? '更新作品' : '保存作品'))

function openSaveDialog() {
  saving.value = true
}

function saveWork(name: string) {
  const preset = scene.value
  if (!preset) return

  const current = sceneStore.activeWorkId ? works.getWork(sceneStore.activeWorkId) : undefined
  if (current) {
    const updated = works.updateWork(current.id, { name, settings: sceneStore.settings })
    saving.value = false
    if (!updated) {
      notify('保存失败，请稍后再试。', 'error')
    } else if (works.storageFailed) {
      notify('作品已更新，但浏览器存储不可用，刷新后可能丢失。', 'error')
    } else {
      notify('作品已更新。')
    }
    return
  }

  const created = works.createWork({ name, sceneId: preset.id, settings: sceneStore.settings })
  if (!created) {
    saving.value = false
    notify('保存失败，请稍后再试。', 'error')
    return
  }

  sceneStore.loadWork(created.id, created.settings)
  saving.value = false
  if (works.storageFailed) {
    notify('作品已保存，但浏览器存储不可用，刷新后可能丢失。', 'error')
  } else {
    notify('已保存到「我的声境」。')
  }
  void router.replace({ name: 'studio', params: { id: preset.id }, query: { work: created.id } })
}
</script>

<template>
  <div v-if="scene" class="studio-page">
    <StudioPreview :scene="scene" :settings="sceneStore.settings" />
    <div class="studio-page__shade"></div>
    <div class="studio-page__inner container">
      <div class="studio-page__top">
        <RouterLink :to="{ name: 'explore' }" class="text-link studio-page__back">
          <ArrowLeft :size="17" aria-hidden="true" /> 返回场景探索
        </RouterLink>
        <RouterLink
          :to="{ name: 'collection' }"
          class="text-link studio-page__mine"
          :aria-label="works.count ? `我的声境，${works.count} 个作品` : '我的声境'"
        >
          <LibraryBig :size="16" aria-hidden="true" /> 我的声境
          <span v-if="works.count" class="studio-page__mine-count">{{ works.count }}</span>
        </RouterLink>
      </div>

      <div class="studio-page__content">
        <div class="studio-page__intro">
          <p class="studio-page__category">{{ categoryLabels[scene.category] }} · 创作工作台</p>
          <h1>{{ scene.title }}</h1>
          <p class="studio-page__description">{{ scene.description }}</p>
          <ScenePlayback />
        </div>
        <StudioControls @save="openSaveDialog" />
      </div>
    </div>

    <WorkNameDialog
      v-if="saving"
      :heading="saveHeading"
      :hint="saveSummary"
      :initial-name="activeWork?.name ?? ''"
      :confirm-text="saveConfirmText"
      @submit="saveWork"
      @close="saving = false"
    />
    <ToastNotice
      v-if="notice"
      :key="notice.id"
      :text="notice.text"
      :tone="notice.tone"
      @close="notice = null"
    />
  </div>
  <StatusView v-else title="场景未找到" message="此场景可能已移除，请重新选择一个场景。" />
</template>

<style scoped>
.studio-page__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.studio-page__mine {
  gap: 6px;
  padding: 0 12px;
  color: #f1e8ff;
  background: #20182eb5;
  border: 1px solid #fff4;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
}

.studio-page__mine:hover {
  color: #fff;
  background: #35294b;
}

.studio-page__mine-count {
  display: inline-grid;
  min-width: 20px;
  height: 20px;
  place-items: center;
  padding: 0 5px;
  color: #211633;
  background: #dac9ff;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.studio-page__intro {
  min-width: 0;
  max-width: 560px;
}

@media (max-width: 720px) {
  .studio-page__inner {
    padding-bottom: 104px;
  }
}
</style>
