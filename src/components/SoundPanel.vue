<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Volume2, VolumeX, X } from '@lucide/vue'
import { motionPreference, reduceMotion, systemReduced } from '../composables/motion'
import { useAudioStore } from '../stores/audio'

const audioStore = useAudioStore()

const page = computed(() => audioStore.pageConfig)

const panel = ref<HTMLElement>()
let opener: HTMLElement | null = null
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Tab' && panel.value) {
    const controls = panel.value.querySelectorAll<HTMLElement>('button:enabled,input:enabled')
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
  if (event.key === 'Escape') audioStore.setPanelOpen(false)
}

function onVolumeInput(event: Event) {
  const input = event.target as HTMLInputElement
  audioStore.setVolume(Number(input.value) / 100)
}

watch(
  () => audioStore.panelOpen,
  (open) => {
    if (open) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
      window.addEventListener('keydown', onKeydown)
      void nextTick(() => panel.value?.querySelector('button')?.focus({ preventScroll: true }))
    } else {
      window.removeEventListener('keydown', onKeydown)
      opener?.focus({ preventScroll: true })
      opener = null
    }
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Transition name="sound-panel">
    <div v-if="audioStore.panelOpen">
      <div class="sound-panel__backdrop" @click="audioStore.setPanelOpen(false)"></div>
      <section
        ref="panel"
        class="sound-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Sound Preview 声音面板"
      >
        <header class="sound-panel__head">
          <p class="sound-panel__eyebrow">Sound Preview</p>
          <button
            type="button"
            class="sound-panel__close"
            aria-label="关闭声音面板"
            @click="audioStore.setPanelOpen(false)"
          >
            <X :size="16" aria-hidden="true" />
          </button>
        </header>

        <p class="sound-panel__scene">{{ page?.label ?? '当前页面无环境声' }}</p>
        <p class="sound-panel__sound">{{ page?.soundName ?? 'Silence' }}</p>
        <div v-if="page" class="sound-panel__tracks">
          <span v-for="track in page.tracks" :key="track.id">
            {{ track.label }}
            <template v-if="track.control">
              {{ Math.round(audioStore.mix[track.control] * 100) }}%
            </template>
          </span>
        </div>

        <div class="sound-panel__status" role="status">
          <span
            class="sound-panel__dot"
            :class="{
              'is-on': audioStore.sounding && !audioStore.error,
              'is-waiting': audioStore.error || audioStore.loading,
            }"
            aria-hidden="true"
          ></span>
          <span>{{ audioStore.statusText }}</span>
          <button
            v-if="audioStore.error"
            type="button"
            class="sound-panel__action"
            @click="audioStore.retry()"
          >
            重试
          </button>
        </div>

        <div class="sound-panel__row">
          <span id="sound-enabled-label">环境声播放</span>
          <button
            type="button"
            role="switch"
            class="sound-switch"
            :class="{ 'is-on': audioStore.active }"
            :aria-checked="audioStore.active"
            aria-labelledby="sound-enabled-label"
            @click="audioStore.toggleEnabled()"
          >
            <span class="sound-switch__thumb"></span>
          </button>
        </div>

        <div class="sound-panel__row">
          <span id="interface-sounds-label">界面音效</span>
          <button
            type="button"
            role="switch"
            class="sound-switch"
            :class="{ 'is-on': audioStore.uiSoundsEnabled }"
            :aria-checked="audioStore.uiSoundsEnabled"
            aria-labelledby="interface-sounds-label"
            @click="audioStore.toggleUISounds()"
          >
            <span class="sound-switch__thumb"></span>
          </button>
        </div>

        <div class="sound-panel__row">
          <span id="motion-label">减少动态效果<small v-if="systemReduced"> · 跟随系统</small></span>
          <button
            type="button"
            class="sound-switch"
            :class="{ 'is-on': motionPreference.matches }"
            :aria-checked="motionPreference.matches"
            aria-labelledby="motion-label"
            role="switch"
            :disabled="systemReduced"
            @click="reduceMotion(!motionPreference.matches)"
          >
            <span class="sound-switch__thumb"></span>
          </button>
        </div>

        <div class="sound-panel__row sound-panel__row--slider">
          <label for="sound-volume">主音量</label>
          <button
            type="button"
            class="sound-panel__action"
            :disabled="!audioStore.active"
            @click="audioStore.toggleMuted()"
          >
            <VolumeX v-if="audioStore.muted" :size="16" aria-hidden="true" />
            <Volume2 v-else :size="16" aria-hidden="true" />
            {{ audioStore.muted ? '取消静音' : '静音' }}
          </button>
          <span class="sound-panel__value" aria-hidden="true"
            >{{ Math.round(audioStore.volume * 100) }}%</span
          >
          <input
            id="sound-volume"
            type="range"
            min="0"
            max="100"
            step="1"
            :value="Math.round(audioStore.volume * 100)"
            :aria-valuetext="`${Math.round(audioStore.volume * 100)}%`"
            @input="onVolumeInput"
          />
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.sound-panel__tracks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 10px;
  color: #c7d9ce;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.sound-panel__action {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 4px 10px;
  background: #baf1d615;
  border: 1px solid #baf1d638;
  border-radius: 16px;
  color: #c8f7df;
  white-space: nowrap;
  font-size: 13px;
}

.sound-panel__action:disabled {
  opacity: 0.5;
}

.sound-panel__backdrop {
  position: fixed;
  inset: 0;
  z-index: 59;
}

.sound-panel {
  --sound-panel-top: 96px;
  position: fixed;
  z-index: 60;
  top: var(--sound-panel-top);
  right: max(24px, calc((100vw - 1256px) / 2));
  width: min(336px, calc(100vw - 32px));
  max-height: calc(100dvh - var(--sound-panel-top) - 16px);
  overflow-y: auto;
  padding: 20px 22px 22px;
  color: #edf3ee;
  background: linear-gradient(158deg, rgba(20, 26, 31, 0.78), rgba(11, 15, 19, 0.88));
  border: 1px solid rgba(236, 246, 240, 0.14);
  border-radius: 18px;
  box-shadow:
    0 26px 64px rgba(2, 5, 8, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px) saturate(1.12);
}

.sound-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sound-panel__eyebrow {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 500;
  color: #b9c6c0d9;
}

.sound-panel__close {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  margin-right: -6px;
  color: #d5dfd9b5;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 50%;
  transition:
    color 240ms ease,
    border-color 240ms ease,
    background 240ms ease;
}

.sound-panel__close:hover {
  color: #f4f9f5;
  background: rgba(240, 250, 244, 0.06);
  border-color: rgba(240, 250, 244, 0.16);
}

.sound-panel__scene {
  margin: 16px 0 0;
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 500;
  color: #a9b7b0c4;
}

.sound-panel__sound {
  margin: 6px 0 0;
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.15;
}

.sound-panel__status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 13px;
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 500;
  color: #c8d4cdc9;
}

.sound-panel__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(200, 214, 205, 0.32);
  transition:
    background 300ms ease,
    box-shadow 300ms ease;
}

.sound-panel__dot.is-on {
  background: #9fe8c4;
  box-shadow: 0 0 10px rgba(159, 232, 196, 0.55);
}

.sound-panel__dot.is-waiting {
  background: #e8d39a;
  box-shadow: 0 0 9px rgba(232, 211, 154, 0.4);
}

.sound-panel__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  padding-top: 13px;
  border-top: 1px solid rgba(236, 246, 240, 0.1);
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 500;
  font-variant-numeric: lining-nums;
  color: #d3ddd7e0;
}

.sound-switch {
  position: relative;
  width: 44px;
  min-height: 25px;
  height: 25px;
  padding: 0;
  background: rgba(220, 232, 224, 0.14);
  border: 1px solid rgba(236, 246, 240, 0.2);
  border-radius: 999px;
  transition:
    background 320ms ease,
    border-color 320ms ease;
}

.sound-switch.is-on {
  background: rgba(159, 232, 196, 0.28);
  border-color: rgba(159, 232, 196, 0.55);
}

.sound-switch:disabled {
  cursor: default;
  opacity: 0.7;
}
#motion-label small {
  font-size: 11px;
  opacity: 0.75;
}
.sound-switch__thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #e9f2ec;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.sound-switch.is-on .sound-switch__thumb {
  transform: translateX(19px);
}

.sound-panel__row--slider {
  display: grid;
  grid-template-columns: 1fr auto auto;
  column-gap: 14px;
  row-gap: 10px;
}

.sound-panel__value {
  font-variant-numeric: tabular-nums;
  color: #a9b7b0a8;
}

.sound-panel__row--slider input[type='range'] {
  grid-column: 1 / -1;
  width: 100%;
  height: 18px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.sound-panel__row--slider input[type='range']::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(220, 232, 224, 0.22);
}

.sound-panel__row--slider input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 13px;
  height: 13px;
  margin-top: -5px;
  border-radius: 50%;
  background: #d7eee0;
  border: 0;
  box-shadow: 0 0 0 4px rgba(215, 238, 224, 0.14);
  transition: box-shadow 240ms ease;
}

.sound-panel__row--slider input[type='range']:hover::-webkit-slider-thumb {
  box-shadow: 0 0 0 6px rgba(215, 238, 224, 0.18);
}

.sound-panel__row--slider input[type='range']::-moz-range-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(220, 232, 224, 0.22);
}

.sound-panel__row--slider input[type='range']::-moz-range-thumb {
  width: 13px;
  height: 13px;
  border: 0;
  border-radius: 50%;
  background: #d7eee0;
}

.sound-panel-enter-active,
.sound-panel-leave-active {
  transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.sound-panel-enter-active .sound-panel,
.sound-panel-leave-active .sound-panel {
  transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.sound-panel-enter-from,
.sound-panel-leave-to {
  opacity: 0;
}

.sound-panel-enter-from .sound-panel,
.sound-panel-leave-to .sound-panel {
  transform: translateY(-8px);
}

@media (max-width: 720px) {
  .sound-panel {
    --sound-panel-top: 78px;
    right: 16px;
  }
}
</style>
