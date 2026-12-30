<script setup lang="ts">
import { ChevronUp, CloudRain, CloudSnow, RotateCcw, Save, Sun, Wind } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useSceneStore } from '../../stores/scene'
import { useWorksStore } from '../../stores/works'
import type { SceneSettings } from '../../types/scene'

type SettingKey = keyof SceneSettings

const emit = defineEmits<{ save: [] }>()

const sceneStore = useSceneStore()
const works = useWorksStore()

const fields: { key: SettingKey; label: string }[] = [
  { key: 'rainIntensity', label: '降雨强度' },
  { key: 'windIntensity', label: '风力强度' },
  { key: 'lightIntensity', label: '光照强度' },
]

const expanded = ref(false)
const scene = computed(() => sceneStore.currentScene)
const settings = computed(() => sceneStore.settings)
const activeWork = computed(() =>
  sceneStore.activeWorkId ? works.getWork(sceneStore.activeWorkId) : undefined,
)

function equals(a: SceneSettings, b: SceneSettings) {
  return (
    a.rainIntensity === b.rainIntensity &&
    a.windIntensity === b.windIntensity &&
    a.lightIntensity === b.lightIntensity
  )
}

const isDefault = computed(() => equals(settings.value, scene.value.defaultSettings))
const dirty = computed(() =>
  activeWork.value ? !equals(settings.value, activeWork.value.settings) : !isDefault.value,
)

function labelFor(field: { key: SettingKey; label: string }) {
  if (field.key === 'rainIntensity' && scene.value.visualConfig.effect === 'snow') return '降雪强度'
  return field.label
}

function iconFor(key: SettingKey) {
  if (key === 'rainIntensity') {
    return scene.value.visualConfig.effect === 'snow' ? CloudSnow : CloudRain
  }
  return key === 'windIntensity' ? Wind : Sun
}

function percent(key: SettingKey) {
  return Math.round(settings.value[key] * 100)
}

function onInput(key: SettingKey, event: Event) {
  const input = event.target as HTMLInputElement
  sceneStore.setSetting(key, Number(input.value) / 100)
}

function reset() {
  sceneStore.resetSettings()
}
</script>

<template>
  <section
    class="studio-controls"
    :class="{ 'is-open': expanded }"
    :style="{ '--scene-accent': scene.theme.accent }"
    aria-labelledby="studio-controls-title"
  >
    <header class="studio-controls__head">
      <div class="studio-controls__heading">
        <p class="studio-controls__eyebrow">Atmosphere Mixer</p>
        <h2 id="studio-controls-title">场景调节</h2>
      </div>
      <button
        type="button"
        class="studio-controls__toggle"
        :aria-expanded="expanded"
        aria-controls="studio-controls-body"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : '展开' }}
        <ChevronUp :size="17" aria-hidden="true" />
      </button>
    </header>

    <div id="studio-controls-body" class="studio-controls__body">
      <div class="studio-controls__fields">
        <label v-for="field in fields" :key="field.key" class="studio-slider">
          <span class="studio-slider__head">
            <span class="studio-slider__name">
              <component :is="iconFor(field.key)" :size="16" aria-hidden="true" />
              {{ labelFor(field) }}
            </span>
            <output class="studio-slider__value" :for="`setting-${field.key}`">
              {{ percent(field.key) }}%
            </output>
          </span>
          <input
            :id="`setting-${field.key}`"
            type="range"
            min="0"
            max="100"
            step="1"
            :value="percent(field.key)"
            :style="{ '--fill': `${percent(field.key)}%` }"
            :aria-label="labelFor(field)"
            :aria-valuetext="`${percent(field.key)}%`"
            @input="onInput(field.key, $event)"
          />
        </label>
      </div>

      <div class="studio-controls__actions">
        <button
          type="button"
          class="secondary-button studio-controls__reset"
          :disabled="isDefault"
          @click="reset"
        >
          <RotateCcw :size="15" aria-hidden="true" /> 恢复默认
        </button>
        <button type="button" class="primary-button studio-controls__save" @click="emit('save')">
          <Save :size="16" aria-hidden="true" />
          {{ activeWork ? '保存修改' : '保存作品' }}
        </button>
      </div>

      <p class="studio-controls__note">
        <span class="studio-controls__dot" :class="{ 'is-dirty': dirty }" aria-hidden="true"></span>
        <span v-if="activeWork && dirty">《{{ activeWork.name }}》有未保存的更改</span>
        <span v-else-if="activeWork">正在编辑《{{ activeWork.name }}》</span>
        <span v-else-if="dirty">参数已调整，尚未保存</span>
        <span v-else>保存后可在「我的声境」中重新打开</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.studio-controls {
  width: min(100%, 344px);
  padding: 18px 20px 16px;
  color: #f4effc;
  background: linear-gradient(135deg, #11171dba, #0b0f17e0);
  border: 1px solid #ffffff38;
  border-radius: 18px;
  box-shadow: 0 24px 60px #05030b66;
  backdrop-filter: blur(15px) saturate(1.1);
}

.studio-controls__head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 14px;
}

.studio-controls__eyebrow {
  margin: 0;
  color: var(--scene-accent);
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.studio-controls__heading h2 {
  margin-top: 4px;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 500;
  letter-spacing: -0.02em;
}

.studio-controls__toggle {
  display: none;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 0 10px;
  color: var(--scene-accent);
  background: #ffffff0d;
  border: 1px solid #fff3;
  border-radius: 9px;
  font-size: 12px;
}

.studio-controls__toggle svg {
  transition: transform 220ms ease;
}

.studio-controls__fields {
  display: grid;
  gap: 14px;
  margin-top: 16px;
}

.studio-slider {
  display: grid;
  gap: 8px;
}

.studio-slider__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: #eadff7;
  font-size: 13px;
}

.studio-slider__name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.studio-slider__name svg {
  color: var(--scene-accent);
}

.studio-slider__value {
  color: var(--scene-accent);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.studio-slider input[type='range'] {
  width: 100%;
  height: 20px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.studio-slider input[type='range']::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--scene-accent) 0 var(--fill),
    #ffffff26 var(--fill) 100%
  );
}

.studio-slider input[type='range']::-webkit-slider-thumb {
  width: 15px;
  height: 15px;
  margin-top: -5.5px;
  appearance: none;
  border: 0;
  border-radius: 50%;
  background: #f8f4ff;
  box-shadow:
    0 0 0 4px #dac9ff2b,
    0 2px 6px #00000066;
}

.studio-slider input[type='range']::-moz-range-track {
  height: 4px;
  border-radius: 999px;
  background: #ffffff26;
}

.studio-slider input[type='range']::-moz-range-progress {
  height: 4px;
  border-radius: 999px;
  background: var(--scene-accent);
}

.studio-slider input[type='range']::-moz-range-thumb {
  width: 15px;
  height: 15px;
  border: 0;
  border-radius: 50%;
  background: #f8f4ff;
  box-shadow:
    0 0 0 4px #dac9ff2b,
    0 2px 6px #00000066;
}

.studio-controls__actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}

.studio-controls__actions button {
  flex: 1;
  min-height: 42px;
  gap: 7px;
  padding: 0 5px;
  font-size: 13px;
  border-radius: 24px;
  white-space: nowrap;
}

.studio-controls__reset:disabled {
  opacity: 0.45;
  cursor: default;
}

.studio-controls__reset:disabled:hover {
  background: #211b30;
  border-color: #514564;
}

.studio-controls__note {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 12px;
  padding-top: 12px;
  color: #d0d7dc;
  overflow-wrap: anywhere;
  border-top: 1px solid #e1d2fb28;
  font-size: 12px;
  line-height: 1.55;
}

.studio-controls__dot {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #8d7aa7;
}

.studio-controls__dot.is-dirty {
  background: var(--scene-accent);
  box-shadow: 0 0 8px var(--scene-accent);
}

@media (max-width: 720px), (max-height: 564px) and (orientation: landscape) {
  .studio-controls {
    position: fixed;
    z-index: 45;
    right: 12px;
    bottom: max(12px, env(safe-area-inset-bottom));
    left: 12px;
    width: auto;
    max-height: calc(100dvh - 96px);
    overflow-y: auto;
    padding: 13px 16px 15px;
    border-radius: 18px;
    box-shadow: 0 -18px 50px #04020a8c;
  }

  .studio-controls__toggle {
    display: inline-flex;
  }

  .studio-controls.is-open .studio-controls__toggle svg {
    transform: rotate(180deg);
  }

  .studio-controls__body {
    display: none;
  }

  .studio-controls.is-open .studio-controls__body {
    display: block;
  }
}
.studio-controls__save {
  background: var(--scene-accent);
  border-color: transparent;
}
.studio-controls__reset {
  background: #ffffff0d;
  border-color: #ffffff36;
}
@media (max-height: 564px) and (orientation: landscape) {
  .studio-controls {
    padding: 9px 16px;
    max-height: calc(100dvh - 88px - env(safe-area-inset-bottom));
  }
  .studio-controls__head {
    align-items: center;
  }
  .studio-controls__eyebrow {
    display: none;
  }
  .studio-controls__heading h2 {
    margin-top: 0;
    font-size: 18px;
  }
  .studio-controls__fields {
    margin-top: 10px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
  }
  .studio-slider input[type='range'] {
    min-width: 0;
  }
  .studio-controls__actions {
    margin-top: 12px;
  }
  .studio-controls__note {
    margin-top: 8px;
    padding-top: 8px;
  }
}
</style>
