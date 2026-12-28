<script setup lang="ts">
import { Play, Square, Volume2, VolumeX, RotateCw, SlidersHorizontal } from '@lucide/vue'
import { useAudioStore } from '../stores/audio'

const audio = useAudioStore()
</script>

<template>
  <div class="scene-playback">
    <div class="scene-playback__bar" role="group" aria-label="场景声音">
      <button type="button" class="scene-playback__play" @click="audio.toggleEnabled()">
        <Square v-if="audio.active" :size="13" fill="currentColor" aria-hidden="true" />
        <Play v-else :size="15" fill="currentColor" aria-hidden="true" />
        {{ audio.active ? '关闭声音' : '播放声音' }}
      </button>
      <button
        type="button"
        :disabled="!audio.active"
        :aria-label="audio.muted ? '取消静音' : '静音'"
        :title="audio.muted ? '取消静音' : '静音'"
        @click="audio.toggleMuted()"
      >
        <VolumeX v-if="audio.muted || !audio.volume" :size="18" aria-hidden="true" />
        <Volume2 v-else :size="18" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="调节主音量"
        aria-haspopup="dialog"
        :aria-expanded="audio.panelOpen"
        @click="audio.setPanelOpen(!audio.panelOpen)"
      >
        <SlidersHorizontal :size="16" aria-hidden="true" />
        {{ Math.round(audio.volume * 100) }}%
      </button>
    </div>
    <div v-if="audio.active" class="scene-playback__status" role="status">
      <span class="scene-playback__dot" :class="{ 'is-on': audio.sounding }"></span>
      {{ audio.statusText }}
      <button v-if="audio.error" type="button" @click="audio.retry()">
        <RotateCw :size="14" aria-hidden="true" />重试
      </button>
    </div>
  </div>
</template>

<style scoped>
.scene-playback {
  margin-top: 20px;
  min-height: 84px;
  color: #f8f6ff;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.scene-playback__bar,
.scene-playback__status,
.scene-playback button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.scene-playback__bar {
  padding: 4px;
  gap: 2px;
  background: #121320c9;
  border: 1px solid #ffffff40;
  box-shadow: 0 8px 24px #05030b40;
  border-radius: 28px;
  backdrop-filter: blur(12px);
}

.scene-playback button {
  justify-content: center;
  min-width: 40px;
  min-height: 40px;
  padding: 0 12px;
  color: inherit;
  background: transparent;
  border: 0;
  border-radius: 24px;
  font: inherit;
}

.scene-playback button:disabled {
  opacity: 0.5;
}

.scene-playback button:enabled:hover {
  background: #ffffff22;
}

.scene-playback button.scene-playback__play {
  padding: 0 16px;
  color: #18122a;
  background: var(--pearl-accent, #ded2ff);
  font-weight: 600;
}

.scene-playback button.scene-playback__play:hover {
  background: #fff;
}

.scene-playback__status {
  display: flex;
  min-height: 34px;
  padding-left: 12px;
  text-shadow: 0 1px 6px #000;
}

.scene-playback__status button {
  min-height: 32px;
  text-decoration: underline;
}

.scene-playback__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ffdb92;
}

.scene-playback__dot.is-on {
  background: #baf1d6;
  box-shadow: 0 0 10px #80f7be99;
}
</style>
