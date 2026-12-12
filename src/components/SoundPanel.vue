<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { X } from '@lucide/vue'
import { useAudioStore } from '../stores/audio'

const audioStore = useAudioStore()

const page = computed(() => audioStore.pageConfig)
const mixNote = computed(() => {
  if (audioStore.pageId === 'quiet-forest') return 'Rain 60% · Stream 40% · 双轨自然录音'
  if (audioStore.pageId === 'arctic-cabin') return '真实壁炉录音 · 无背景音乐'
  return '环境配乐 · 无缝循环'
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') audioStore.setPanelOpen(false)
}

function onVolumeInput(event: Event) {
  const input = event.target as HTMLInputElement
  audioStore.setVolume(Number(input.value) / 100)
}

watch(
  () => audioStore.panelOpen,
  (open) => {
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Transition name="sound-panel">
    <div v-if="audioStore.panelOpen">
      <div class="sound-panel__backdrop" @click="audioStore.setPanelOpen(false)"></div>
      <section class="sound-panel" role="dialog" aria-label="Sound Preview 声音面板">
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
        <p class="sound-panel__mix">{{ mixNote }}</p>

        <div class="sound-panel__status" role="status">
          <span
            class="sound-panel__dot"
            :class="{
              'is-on': audioStore.sounding,
              'is-waiting':
                audioStore.enabled && audioStore.volume > 0 && !audioStore.unlocked && page,
            }"
            aria-hidden="true"
          ></span>
          <span>{{ audioStore.statusText }}</span>
        </div>

        <div class="sound-panel__row">
          <span id="sound-enabled-label">Ambient Sound</span>
          <button
            type="button"
            role="switch"
            class="sound-switch"
            :class="{ 'is-on': audioStore.enabled }"
            :aria-checked="audioStore.enabled"
            aria-labelledby="sound-enabled-label"
            @click="audioStore.toggleEnabled()"
          >
            <span class="sound-switch__thumb"></span>
          </button>
        </div>

        <div class="sound-panel__row">
          <span id="interface-sounds-label">Interface Sounds</span>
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

        <div class="sound-panel__row sound-panel__row--slider">
          <label for="sound-volume">Master Volume</label>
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
.sound-panel__backdrop {
  position: fixed;
  inset: 0;
  z-index: 2;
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
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #b9c6c0a8;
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
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #a9b7b08f;
}

.sound-panel__sound {
  margin: 6px 0 0;
  font-family: 'Cormorant Garamond', Baskerville, 'Iowan Old Style', Georgia, serif;
  font-size: 26px;
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.15;
}

.sound-panel__mix {
  margin: 6px 0 0;
  font-size: 11px;
  color: #aebbb49e;
}

.sound-panel__status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 13px;
  font-size: 12px;
  color: #c8d4cda8;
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
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid rgba(236, 246, 240, 0.1);
  font-size: 12px;
  color: #d3ddd7cc;
}

.sound-switch {
  position: relative;
  width: 44px;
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
  grid-template-columns: 1fr auto;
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
