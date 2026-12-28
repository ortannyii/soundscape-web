<script setup lang="ts">
import { motionPreference as reducedMotion } from '../../composables/motion'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { pearlPainters } from '../../effects/studio/pearls'
import type { SceneSettings } from '../../types/scene'

/** A scene's settings as weather under glass. Change `settings` at any time and they follow. */
const props = defineProps<{ settings: Readonly<SceneSettings>; snow?: boolean }>()

const names = { rainIntensity: '雨', windIntensity: '风', lightIntensity: '光' } as const
const keys = Object.keys(names) as (keyof typeof names)[]
/** What a scene has none of is left out. */
const present = computed(() => keys.filter((key) => props.settings[key] > 0))
/** Seconds for a pearl to cover most of the way to a new value. */
const FOLLOW_SECONDS = 0.45

const canvases = ref<HTMLCanvasElement[]>([])
const amounts = reactive<SceneSettings>({ rainIntensity: 0, windIntensity: 0, lightIntensity: 0 })
let travel = 0
let time = 0
let previous: number | undefined
let raf = 0

function draw(now: number) {
  raf = 0
  const still = reducedMotion.matches
  const dt = previous === undefined ? 0 : Math.min(0.06, Math.max(0, (now - previous) / 1000))
  previous = now
  time += dt
  travel += dt * (0.4 + 2.2 * amounts.windIntensity)
  const follow = still ? 1 : 1 - Math.exp(-dt / FOLLOW_SECONDS)
  for (const key of keys) {
    const gap = props.settings[key] - amounts[key]
    if (gap)
      amounts[key] = Math.abs(gap) < 0.001 ? props.settings[key] : amounts[key] + gap * follow
  }
  for (const canvas of canvases.value) {
    const context = canvas.getContext('2d')
    const key = present.value.find((item) => item === canvas.dataset.setting)
    const side = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))
    if (!context || !key || !side) continue
    if (canvas.width !== side) canvas.width = canvas.height = side
    context.setTransform(side / 2, 0, 0, side / 2, side / 2, side / 2)
    context.clearRect(-1, -1, 2, 2)
    context.lineCap = 'round'
    pearlPainters[key](context, { amount: amounts[key], time: still ? 2.4 : time, travel })
  }
  if (!still) raf = requestAnimationFrame(draw)
}

function wake() {
  previous = undefined
  if (!raf) raf = requestAnimationFrame(draw)
}

watch(() => ({ ...props.settings }), wake, { flush: 'post' })
onMounted(() => {
  reducedMotion.addEventListener('change', wake)
  wake()
})
onBeforeUnmount(() => {
  reducedMotion.removeEventListener('change', wake)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <dl class="setting-pearls" aria-label="场景参数">
    <div v-for="(key, index) in present" :key="key" :style="{ '--order': index }">
      <dt>
        <span class="glass-pearl"><canvas ref="canvases" :data-setting="key"></canvas></span>
        <span>{{ key === 'rainIntensity' && snow ? '雪' : names[key] }}</span>
      </dt>
      <dd>{{ Math.round(amounts[key] * 100) }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.setting-pearls {
  display: flex;
  gap: clamp(18px, 2vw, 30px);
}

.setting-pearls > div {
  display: grid;
  grid-template-columns: 1fr auto auto 1fr;
  align-items: baseline;
  gap: 11px 6px;
  font-family: var(--font-display);
  font-weight: 500;
  text-shadow: 0 1px 12px #000a;
  animation: setting-arrive 900ms cubic-bezier(0.22, 1.3, 0.36, 1) both;
  animation-delay: calc(420ms + var(--order) * 130ms);
}

.setting-pearls dt {
  display: contents;
}

.setting-pearls dt > span:last-child {
  grid-column: 2;
  font-size: 17px;
}

.setting-pearls dd {
  grid-column: 3;
  font-size: 25px;
  line-height: 1;
  font-variant-numeric: lining-nums tabular-nums;
}

.glass-pearl {
  grid-column: 1 / -1;
  width: clamp(62px, 5.4vw, 80px);
  aspect-ratio: 1;
  justify-self: center;
  background: radial-gradient(circle at 50% 40%, #1c203c66, #060812b8);
  transition: transform 520ms cubic-bezier(0.22, 1.4, 0.36, 1);
}

.setting-pearls > div:hover .glass-pearl {
  transform: scale(1.1);
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

@keyframes setting-arrive {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.72);
  }
}

@media (prefers-reduced-motion: reduce) {
  .setting-pearls > div {
    animation: none;
  }
}
</style>
