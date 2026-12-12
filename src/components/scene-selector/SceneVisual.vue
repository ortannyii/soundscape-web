<script setup lang="ts">
import { computed } from 'vue'
import type { ScenePreset } from '../../types/scene'

const props = defineProps<{
  scene: ScenePreset
  active: boolean
  reducedMotion: boolean
  readTransitionProgress: () => number
}>()

const atmosphere = computed(() => props.scene.visualConfig.effect)
</script>

<template>
  <div
    class="scene-visual"
    :data-atmosphere="atmosphere"
    :data-playing="active && !reducedMotion"
    :style="{
      '--scenery-background': scene.theme.background,
      '--scenery-accent': scene.theme.accent,
      '--scenery-light': scene.theme.light,
      '--scenery-cover-position': scene.coverPosition,
    }"
    aria-hidden="true"
  >
    <slot
      v-if="$slots.renderer"
      name="renderer"
      v-bind="{ scene, active, reducedMotion, transitionProgress: readTransitionProgress() }"
    />
    <template v-else>
      <div class="scene-visual__layer scene-visual__backdrop" data-scene-depth="background">
        <img :src="scene.cover" alt="" draggable="false" />
      </div>
      <div class="scene-visual__layer scene-visual__distance" data-scene-depth="far">
        <div class="scene-visual__air"></div>
      </div>
      <div class="scene-visual__layer scene-visual__subject" data-scene-depth="midground">
        <img :src="scene.cover" alt="" draggable="false" />
        <div class="scene-visual__light"></div>
      </div>
      <div class="scene-visual__layer scene-visual__near" data-scene-depth="foreground">
        <div class="scene-visual__detail"></div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.scene-visual,
.scene-visual__layer,
.scene-visual__air,
.scene-visual__light,
.scene-visual__detail {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.scene-visual {
  overflow: hidden;
  background: var(--scenery-background);
}

.scene-visual__backdrop img,
.scene-visual__subject img {
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: cover;
  object-position: var(--scenery-focus, var(--scenery-cover-position));
  filter: var(--scenery-grade);
}

.scene-visual__subject img {
  position: absolute;
  inset: 0;
  mask-image: radial-gradient(ellipse 46% 76% at var(--subject-focus), black 27%, transparent 94%);
  filter: var(--scenery-subject-grade);
}

.scene-visual[data-atmosphere='rain'] {
  --scenery-grade: brightness(0.86) saturate(0.91);
  --scenery-subject-grade: brightness(0.99) saturate(1.03);
  --subject-focus: 76% 50%;
}

[data-atmosphere='rain'] .scene-visual__air {
  background:
    radial-gradient(
      ellipse 37% 22% at 71% 39%,
      color-mix(in srgb, var(--scenery-accent) 24%, transparent),
      transparent 90%
    ),
    linear-gradient(111deg, #081a24ba, transparent 52%, #0920322c);
}

[data-atmosphere='rain'] .scene-visual__light {
  background: radial-gradient(ellipse 24% 9% at 73% 63%, #b4c9f233, transparent 87%);
  mix-blend-mode: screen;
}

[data-atmosphere='rain'] .scene-visual__near {
  background:
    linear-gradient(90deg, #0a16235e, transparent 22%, transparent 78%, #050c1859),
    linear-gradient(135deg, transparent 68%, #6aa1bb12 68.15%, #a5bbde17 81%, transparent 81.15%);
}

[data-atmosphere='rain'] .scene-visual__detail {
  background:
    linear-gradient(166deg, transparent 48%, #acd4ee14 48.2%, transparent 49.2%) 4% 23% / 33% 71%
      no-repeat,
    radial-gradient(ellipse 25% 38% at 100% 48%, #98beea30, transparent 100%);
}

.scene-visual[data-atmosphere='snow'] {
  --scenery-grade: brightness(0.86) saturate(0.93);
  --scenery-subject-grade: brightness(1.01) saturate(1.03);
  --subject-focus: 74% 64%;
}

[data-atmosphere='snow'] .scene-visual__air {
  background:
    radial-gradient(ellipse 44% 33% at 38% 46%, #9faedb46, transparent 83%),
    linear-gradient(115deg, #101b3199, transparent 55%, #09203410);
}

[data-atmosphere='snow'] .scene-visual__light {
  background:
    radial-gradient(
      ellipse 18% 17% at 74% 59%,
      color-mix(in srgb, var(--scenery-light) 29%, transparent),
      transparent 94%
    ),
    radial-gradient(ellipse 21% 9% at 66% 69%, #fb953837, transparent 96%);
  mix-blend-mode: screen;
}

[data-atmosphere='snow'] .scene-visual__near {
  background: radial-gradient(ellipse at 66% 45%, transparent 45%, #07172377 110%);
}

.scene-visual[data-atmosphere='forest'] {
  --scenery-grade: brightness(0.88) saturate(0.86);
  --scenery-subject-grade: brightness(1.02) saturate(0.99);
  --subject-focus: 59% 59%;
}

[data-atmosphere='forest'] .scene-visual__air {
  background:
    radial-gradient(ellipse 35% 20% at 57% 51%, #b0c6ad3e, transparent 94%),
    radial-gradient(ellipse 22% 80% at 17% 50%, #122f2c74, transparent 94%);
}

[data-atmosphere='forest'] .scene-visual__light {
  background:
    conic-gradient(
      from 122deg at 25% -8%,
      transparent 12deg,
      #f2eabb21 25deg,
      transparent 35deg,
      #dbeeb42e 42deg,
      transparent 53deg
    ),
    radial-gradient(ellipse 32% 37% at 36% 32%, #e3e5b433, transparent 80%);
  mask-image: radial-gradient(ellipse 56% 77% at 42% 6%, black, transparent 96%);
  mix-blend-mode: screen;
}

[data-atmosphere='forest'] .scene-visual__near {
  background:
    radial-gradient(ellipse 26% 62% at 100% 46%, #0b1b13cf 4%, transparent 94%),
    radial-gradient(ellipse 26% 18% at 20% 100%, #0e211b90 14%, transparent 95%);
}

@media (max-width: 820px) and (orientation: portrait) {
  .scene-visual[data-atmosphere='rain'] {
    --scenery-focus: 67% 50%;
    --subject-focus: 75% 48%;
  }

  .scene-visual[data-atmosphere='snow'] {
    --scenery-focus: 69% 50%;
    --subject-focus: 67% 60%;
  }

  .scene-visual[data-atmosphere='forest'] {
    --scenery-focus: 42% 50%;
    --subject-focus: 57% 54%;
  }
}
</style>
