<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ToastNotice from '../components/ToastNotice.vue'
import ScenePlayback from '../components/ScenePlayback.vue'
import WorkNameDialog from '../components/WorkNameDialog.vue'
import StudioControls from '../components/studio/StudioControls.vue'
import { useNotice } from '../composables/useNotice'
import SceneTitle from '../components/SceneTitle.vue'
import SceneCanvas from '../components/studio/SceneCanvas.vue'
import SettingPearls from '../components/studio/SettingPearls.vue'
import { getSceneById } from '../data/scenes'
import { periodLabel, sameSettings } from '../data/settings'
import { writeDraft } from '../works/drafts'
import type { Work } from '../types/work'
import { createTitleStage, titleStageKey } from '../effects/title/titleStage'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import StatusView from './StatusView.vue'

const props = defineProps<{ id: string }>()
const page = ref<HTMLElement>()
const light = ref<HTMLCanvasElement>()
const titles = createTitleStage({ reach: 1.2 })
provide(titleStageKey, titles)
const route = useRoute()
const router = useRouter()
const sceneStore = useSceneStore()
const works = useWorksStore()
const { notice, notify } = useNotice()

const scene = computed(() => getSceneById(props.id))
const saving = ref<'create' | 'update' | 'copy' | null>(null)
const newerWork = ref(false)
let target: Work | undefined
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
    sceneStore.clearWork()
    sceneStore.resetSettings()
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

// Reconcile a saved work changed in another tab without replacing a local edit.
watch(activeWork, (next, previous) => {
  if (route.name !== 'studio' || !previous || previous.id !== sceneStore.activeWorkId) {
    newerWork.value = false
    return
  }
  if (!next) {
    if (saving.value === 'update') saving.value = null
    sceneStore.clearWork()
    writeDraft(previous.sceneId, previous.id, null)
    writeDraft(previous.sceneId, null, sceneStore.settings)
    void router.replace({ name: 'studio', params: { id: previous.sceneId } })
    notify('原作品已在其他页面删除，当前调整仍可另存。')
    newerWork.value = false
    return
  }
  if (sameSettings(next.settings, sceneStore.settings)) {
    newerWork.value = false
  } else if (!sameSettings(next.settings, previous.settings)) {
    if (sameSettings(previous.settings, sceneStore.settings)) {
      sceneStore.loadWork(next.id, next.settings)
      notify('已同步其他页面保存的参数。')
    } else {
      newerWork.value = true
      notify('其他页面已更新原作品，当前调整可另存为新作品。')
    }
  }
})

function loadLatest() {
  if (!activeWork.value) return
  sceneStore.loadWork(activeWork.value.id, activeWork.value.settings)
  writeDraft(activeWork.value.sceneId, activeWork.value.id, null)
  newerWork.value = false
}

const saveSummary = computed(() => {
  const preset = scene.value
  if (!preset) return ''
  const rain = Math.round(sceneStore.settings.rainIntensity * 100)
  const wind = Math.round(sceneStore.settings.windIntensity * 100)
  const light = Math.round(sceneStore.settings.lightIntensity * 100)
  const rainLabel = preset.visualConfig.effect === 'snow' ? '降雪' : '降雨'
  return `${preset.title} · ${periodLabel(preset.id, sceneStore.settings)} · ${rainLabel} ${rain}% · 风力 ${wind}% · 光照 ${light}%`
})

const saveHeading = computed(() =>
  saving.value === 'copy' ? '另存为新作品' : saving.value === 'update' ? '保存修改' : '保存作品',
)
const saveConfirmText = computed(() => (saving.value === 'update' ? '更新作品' : '保存作品'))
const initialName = computed(() => {
  const name = target?.name ?? ''
  if (saving.value !== 'copy') return name
  // Avoid cutting a surrogate pair in the middle of a long name.
  const prefix = name
    .slice(0, 25)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd()
  return prefix + ' · 副本'
})

function openSaveDialog(asCopy: boolean) {
  target = activeWork.value
  saving.value = !target ? 'create' : asCopy || newerWork.value ? 'copy' : 'update'
}

function saveWork(name: string) {
  const preset = scene.value
  if (!preset || !saving.value) return

  if (saving.value === 'update' && target) {
    works.refresh()
    const current = works.getWork(target.id)
    if (
      !current ||
      current.name !== target.name ||
      !sameSettings(current.settings, target.settings)
    ) {
      saving.value = null
      notify('原作品已变化，请核对最新版本后再保存。', 'error')
      return
    }
    const updated = works.updateWork(current.id, { name, settings: sceneStore.settings })
    saving.value = null
    if (updated && !works.storageFailed) writeDraft(preset.id, current.id, null)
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
    saving.value = null
    notify('保存失败，请稍后再试。', 'error')
    return
  }

  if (!works.storageFailed) writeDraft(preset.id, sceneStore.activeWorkId, null)
  sceneStore.loadWork(created.id, created.settings)
  saving.value = null
  if (works.storageFailed) {
    notify('作品已保存，但浏览器存储不可用，刷新后可能丢失。', 'error')
  } else {
    notify('已保存到「我的声境」。')
  }
  void router.replace({ name: 'studio', params: { id: preset.id }, query: { work: created.id } })
}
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
      :settings="sceneStore.settings"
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
        <div class="studio-page__intro">
          <div class="studio-page__title">
            <h1 class="visually-hidden">{{ scene.title }}</h1>
            <SceneTitle :scene="scene" upright="never" />
          </div>
          <ScenePlayback />
        </div>
        <div class="studio-mixer">
          <SettingPearls
            :settings="sceneStore.settings"
            :snow="scene.visualConfig.effect === 'snow'"
          />
          <StudioControls :newer-work="newerWork" @save="openSaveDialog" @reload="loadLatest" />
        </div>
      </div>
    </div>
    <canvas ref="light" class="studio-page__light" aria-hidden="true"></canvas>
    <WorkNameDialog
      v-if="saving"
      :heading="saveHeading"
      :hint="saveSummary"
      :initial-name="initialName"
      :confirm-text="saveConfirmText"
      @submit="saveWork"
      @close="saving = null"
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
.studio-page__content {
  padding-top: 32px;
}
.studio-page__intro {
  min-width: 0;
}
.studio-mixer {
  display: grid;
  justify-items: center;
  gap: 18px;
  width: min(344px, 100%);
}
.studio-mixer :deep(.glass-pearl) {
  width: 48px;
}
.studio-mixer :deep(.setting-pearls dd) {
  font-size: 19px;
}
.studio-mixer :deep(.setting-pearls dt > span:last-child) {
  font-size: 14px;
}
.studio-mixer :deep(.setting-pearls > div) {
  row-gap: 6px;
}
@media (max-width: 960px) {
  .studio-page__title {
    font-size: clamp(42px, 5.6vw, 54px);
  }
  .studio-page__content {
    gap: 16px;
  }
  .studio-mixer {
    width: min(310px, 100%);
  }
}
@media (max-width: 720px) {
  .studio-page__inner {
    padding: 80px 0 calc(106px + env(safe-area-inset-bottom));
  }
  .studio-page__content {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .studio-page__title {
    font-size: clamp(44px, 12vw, 66px);
  }
  .studio-mixer {
    justify-items: start;
  }
  .studio-mixer :deep(.glass-pearl) {
    width: 38px;
  }
  .studio-mixer :deep(.setting-pearls > div) {
    column-gap: 3px;
  }
  .studio-page__intro :deep(.scene-playback) {
    margin-top: 16px;
    min-height: 60px;
  }
}
@media (max-height: 750px) and (min-width: 721px) {
  .studio-page__inner {
    padding: 78px 0 16px;
  }
  .studio-page__content {
    padding-top: 0;
    margin-top: -34px;
  }
  .studio-page__back {
    z-index: 1;
  }
}
@media (max-height: 615px) and (min-width: 721px) {
  .studio-mixer {
    gap: 8px;
  }
  .studio-mixer :deep(.glass-pearl) {
    width: 34px;
  }
  .studio-mixer :deep(.setting-pearls > div) {
    row-gap: 0;
  }
}
@media (max-height: 564px) and (orientation: landscape) {
  .studio-page__inner {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: end;
    column-gap: 14px;
    padding: 76px 0 calc(82px + env(safe-area-inset-bottom));
  }
  .studio-page__back {
    align-self: end;
    margin-bottom: 94px;
  }
  .studio-page__content {
    flex-direction: row;
    align-items: end;
    gap: 12px;
    padding-top: 0;
    margin: 0;
  }
  .studio-page__intro :deep(.scene-playback) {
    margin-top: 8px;
    min-height: 84px;
  }
  .studio-mixer {
    width: auto;
  }
  .studio-page__title {
    font-size: clamp(34px, 10svh, 48px);
  }
}
</style>
