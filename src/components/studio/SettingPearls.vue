<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { paintSnow, pearlPainters } from '../../effects/studio/pearls'
import type { SceneSettings } from '../../types/scene'

/** A scene's settings as weather under glass. Change `settings` at any time and they follow. */
const props = defineProps<{ settings: Readonly<SceneSettings>; snow?: boolean }>()

const names = { rainIntensity: '雨', windIntensity: '风', lightIntensity: '光' } as const
const keys = Object.keys(names) as (keyof SceneSettings)[]
/** What a scene has none of is left out. */
const present = computed<typeof keys>((before) => {
  const now = keys.filter((key) => props.settings[key] > 0)
  // The same list as before, unless a pearl comes or goes: a new one would draw the whole row anew.
  return before?.join() === now.join() ? before : now
})
/** Seconds for a pearl to cover most of the way to a new value. */
const FOLLOW_SECONDS = 0.45

const canvases = ref<HTMLCanvasElement[]>([])
/** With the page the pearls come one after the other. Later ones come at once. */
let arriving = true
const amounts = reactive<SceneSettings>({ rainIntensity: 0, windIntensity: 0, lightIntensity: 0 })
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let travel = 0
let time = 0
let previous: number | undefined
let raf = 0

/** A running number draws itself, and leaves the row alone. */
const PearlFigure = ({ of }: { of: (typeof keys)[number] }) => Math.round(amounts[of] * 100)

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
    const paint = key === 'rainIntensity' && props.snow ? paintSnow : pearlPainters[key]
    paint(context, { amount: amounts[key], time: still ? 2.4 : time, travel })
  }
  if (!still) raf = requestAnimationFrame(draw)
}

function wake() {
  if (raf) return
  previous = undefined
  raf = requestAnimationFrame(draw)
}

/** A pearl that goes is pinned to the page where it stands, so the others can close up. */
function letGo(item: Element) {
  if (item instanceof HTMLElement) item.style.left = `${item.offsetLeft}px`
}

watch(() => ({ ...props.settings }), wake, { flush: 'post' })
onMounted(() => {
  arriving = false
  reducedMotion.addEventListener('change', wake)
  // Zooming in asks for a finer picture, also of pearls that stand still.
  addEventListener('resize', wake)
  wake()
})
onBeforeUnmount(() => {
  reducedMotion.removeEventListener('change', wake)
  removeEventListener('resize', wake)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <TransitionGroup
    tag="dl"
    name="pearl"
    appear
    class="setting-pearls"
    aria-label="场景参数"
    @before-leave="letGo"
  >
    <div
      v-for="(key, index) in present"
      :key="key"
      :style="{ '--wait': arriving ? `${420 + index * 130}ms` : '0ms' }"
    >
      <dt>
        <span class="glass-pearl"><canvas ref="canvases" :data-setting="key"></canvas></span>
        <span>{{ key === 'rainIntensity' && snow ? '雪' : names[key] }}</span>
      </dt>
      <dd><PearlFigure :of="key" /></dd>
    </div>
    <!-- Without any pearl the row keeps its height, and what stands around it keeps its place. -->
    <div v-if="!present.length" key="none" class="setting-pearls__none" aria-hidden="true">
      <dt><span class="glass-pearl"></span><span>光</span></dt>
      <dd>0</dd>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.setting-pearls {
  display: flex;
  gap: clamp(18px, 2vw, 30px);
}

/* A pearl comes and goes by `translate` and `scale`, and glides to a new place by `transform`.
   Neither cuts the other off. */
.setting-pearls > div {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: baseline;
  gap: 11px 6px;
  font-family: var(--font-display);
  font-weight: 500;
  text-shadow:
    0 0 3px #05070dcc,
    0 1px 12px #000a;
  transition:
    opacity 600ms ease-out var(--wait),
    translate 900ms cubic-bezier(0.22, 1.3, 0.36, 1) var(--wait),
    scale 900ms cubic-bezier(0.22, 1.3, 0.36, 1) var(--wait),
    transform 620ms cubic-bezier(0.22, 1.2, 0.36, 1);
}

/* A soft shadow under the figures, for the bright windows behind them. */
.setting-pearls > div::before {
  position: absolute;
  z-index: -1;
  right: -16px;
  bottom: -12px;
  left: -16px;
  height: 46px;
  background: radial-gradient(closest-side, #05070dbf, #05070d80 55%, transparent);
  content: '';
}

.setting-pearls > .setting-pearls__none {
  visibility: hidden;
}

.setting-pearls > .pearl-enter-from {
  opacity: 0;
  translate: 0 16px;
  scale: 0.72;
}

.setting-pearls > .pearl-leave-active {
  position: absolute;
  transition: 420ms ease-in;
}

.setting-pearls > .pearl-leave-to {
  opacity: 0;
  translate: 0 12px;
  scale: 0.7;
}

.setting-pearls dt {
  display: contents;
}

.setting-pearls dt > span:last-child {
  justify-self: end;
  margin-right: 2px;
  font-size: 17px;
}

/* A figure takes no room: however many digits it gets, the pearls stay where they are. */
.setting-pearls dd {
  width: 0;
  margin-left: -2px;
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

@media (prefers-reduced-motion: reduce) {
  .setting-pearls > div,
  .setting-pearls > .pearl-leave-active {
    transition: none;
  }
}
</style>
