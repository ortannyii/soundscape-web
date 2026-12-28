<script setup lang="ts">
import { computed } from 'vue'
import { originalPeriod } from '../../data/settings'
import type { SceneSettings } from '../../types/scene'

const props = defineProps<{ sceneId: string; settings: Readonly<SceneSettings> }>()
const period = computed(() =>
  props.settings.period === originalPeriod(props.sceneId) ? undefined : props.settings.period,
)
</script>

<template>
  <span
    aria-hidden="true"
    class="sky"
    :data-period="period"
    :data-scene="sceneId"
    :style="{ '--light': settings.lightIntensity, '--haze': settings.rainIntensity }"
  >
    <span class="dawn"></span>
    <span class="dusk"></span>
    <span class="night"></span>
  </span>
</template>

<style scoped>
/* All layers stay below the foreground precipitation. The original grade is transparent. */
.sky,
.sky > span {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.sky {
  --source: 68% 28%;
}
.sky[data-scene='arctic-cabin'] {
  --source: 27% 15%;
}
.sky[data-scene='quiet-forest'] {
  --source: 44% 11%;
}
.sky > span {
  opacity: 0;
  transition: opacity 1.15s ease;
}
.dawn {
  background:
    radial-gradient(ellipse 39% 40% at var(--source), #fff3cdbd, #ffc88e56 39%, transparent 88%),
    linear-gradient(#a6d4f3b5, #ffc29f80 34%, #95cdda38 61%, #72abb615);
  mix-blend-mode: screen;
}
.dusk {
  background:
    radial-gradient(ellipse 58% 42% at var(--source), #ffc474aa, #fd825348 49%, transparent 88%),
    linear-gradient(#342147bf, #da666653 32%, #853a4233 55%, #1c122d85);
}
.night {
  background:
    radial-gradient(ellipse 39% 45% at var(--source), #26487b87, #081931bb 60%, #030d20e8),
    linear-gradient(#12192bc4, #143e753f 72%, #090b28);
}
.sky[data-period='dawn'] .dawn {
  opacity: calc(0.62 + var(--light) * 0.32 - var(--haze) * 0.14);
}
.sky[data-period='dusk'] .dusk {
  opacity: calc(0.74 + var(--light) * 0.22 - var(--haze) * 0.11);
}
.sky[data-period='night'] .night {
  opacity: calc(0.97 - var(--light) * 0.22);
}
@media (prefers-reduced-motion: reduce) {
  .sky > span {
    transition: none;
  }
}
</style>
