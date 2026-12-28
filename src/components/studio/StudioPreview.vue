<script setup lang="ts">
import { computed } from 'vue'
import type { ScenePreset, SceneSettings } from '../../types/scene'

const props = defineProps<{ scene: ScenePreset; settings: SceneSettings }>()

const vars = computed(() => ({
  '--rain': props.settings.rainIntensity.toFixed(3),
  '--wind': props.settings.windIntensity.toFixed(3),
  '--light': props.settings.lightIntensity.toFixed(3),
  '--preview-light': props.scene.theme.light,
  '--preview-accent': props.scene.theme.accent,
}))
</script>

<template>
  <div
    class="studio-preview studio-page__image"
    :class="`studio-preview--${scene.visualConfig.effect}`"
    :style="vars"
    aria-hidden="true"
  >
    <img
      class="studio-preview__cover"
      :src="scene.cover"
      :style="{ objectPosition: scene.coverPosition }"
      alt=""
    />
    <div class="studio-preview__glow"></div>
    <div class="studio-preview__weather studio-preview__weather--far"></div>
    <div class="studio-preview__weather studio-preview__weather--near"></div>
  </div>
</template>

<style scoped>
.studio-preview {
  overflow: hidden;
}

.studio-preview__cover,
.studio-preview__glow {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.studio-preview__cover {
  object-fit: cover;
}

.studio-preview__glow {
  background:
    radial-gradient(
      ellipse 56% 52% at 78% 16%,
      color-mix(in srgb, var(--preview-light) 72%, transparent) 0%,
      transparent 68%
    ),
    radial-gradient(
      ellipse 50% 46% at 14% 78%,
      color-mix(in srgb, var(--preview-accent) 48%, transparent) 0%,
      transparent 72%
    );
  mix-blend-mode: screen;
  opacity: calc(0.08 + var(--light) * 0.6);
  transition: opacity 180ms linear;
}

.studio-preview__weather {
  position: absolute;
  inset: -32%;
  transition:
    opacity 180ms linear,
    transform 180ms ease-out;
  transform: rotate(calc(var(--wind) * 13deg));
  pointer-events: none;
}

.studio-preview--rain .studio-preview__weather,
.studio-preview--forest .studio-preview__weather {
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

.studio-preview--rain .studio-preview__weather--far,
.studio-preview--forest .studio-preview__weather--far {
  background-image: repeating-linear-gradient(
    104deg,
    transparent 0 37px,
    #dbe6ff29 37px 38px,
    transparent 38px 96px
  );
  background-size: 108px 172px;
  animation-name: preview-rain-far;
  animation-duration: 1.65s;
  opacity: calc(var(--rain) * 0.62);
}

.studio-preview--rain .studio-preview__weather--near,
.studio-preview--forest .studio-preview__weather--near {
  background-image: repeating-linear-gradient(
    104deg,
    transparent 0 58px,
    #e5eeff3d 58px 59.5px,
    transparent 59.5px 148px
  );
  background-size: 170px 246px;
  animation-name: preview-rain-near;
  animation-duration: 1.05s;
  opacity: calc(var(--rain) * 0.85);
}

.studio-preview--forest .studio-preview__weather--far {
  animation-duration: 1.9s;
}

.studio-preview--snow .studio-preview__weather {
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  transform: rotate(calc(var(--wind) * 7deg));
}

.studio-preview--snow .studio-preview__weather--far {
  background-image:
    radial-gradient(circle, #ffffffc9 0 1.3px, transparent 1.9px),
    radial-gradient(circle, #ffffffa6 0 1px, transparent 1.6px);
  background-size:
    148px 174px,
    96px 126px;
  animation-name: preview-snow-far;
  animation-duration: 15s;
  opacity: calc(0.18 + var(--rain) * 0.5);
}

.studio-preview--snow .studio-preview__weather--near {
  background-image:
    radial-gradient(circle, #ffffffeb 0 2px, transparent 2.8px),
    radial-gradient(circle, #ffffffcc 0 1.4px, transparent 2px);
  background-size:
    210px 258px,
    132px 168px;
  animation-name: preview-snow-near;
  animation-duration: 9s;
  opacity: calc(0.18 + var(--rain) * 0.82);
}

@keyframes preview-rain-far {
  to {
    background-position: -60px 172px;
  }
}

@keyframes preview-rain-near {
  to {
    background-position: -84px 246px;
  }
}

@keyframes preview-snow-far {
  to {
    background-position:
      0 174px,
      0 126px;
  }
}

@keyframes preview-snow-near {
  to {
    background-position:
      0 258px,
      0 168px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .studio-preview__weather {
    animation: none !important;
  }
}
</style>
