<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { paintSnow, pearlPainters } from '../../effects/studio/pearls'
import type { SceneSettings } from '../../types/scene'

/** A scene's settings as weather under glass. Change `settings` at any time and they follow. */
const props = defineProps<{ settings: Readonly<SceneSettings>; snow?: boolean }>()

const names = { rainIntensity: '雨', windIntensity: '风', lightIntensity: '光' } as const
const keys = Object.keys(names) as (keyof SceneSettings)[]
/** What a scene has none of is left out. */
const wanted = (key: (typeof keys)[number]) => (props.settings[key] > 0 ? 1 : 0)
/** Seconds for a pearl to cover most of the way to a new value. */
const FOLLOW_SECONDS = 0.45

const canvases = ref<HTMLCanvasElement[]>([])
const amounts = reactive<SceneSettings>({ rainIntensity: 0, windIntensity: 0, lightIntensity: 0 })
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let travel = 0
let time = 0
let previous: number | undefined
let raf = 0

/** Pearls come, go and make room on springs, so any of them can turn round at any moment. */
interface Spring {
  at: number
  speed: number
}

const pearls = reactive(
  keys.map((key) => ({
    key,
    /** How much of it is there. */
    there: { at: 0, speed: 0 },
    /** How far the row is open for it. */
    room: { at: wanted(key), speed: 0 },
    /** Seconds until it comes: with the page, one comes after the other. */
    wait: 0.42 + 0.13 * keys.filter(wanted).indexOf(key),
  })),
)

/** How each pearl looks: how much of it is there, and how far the row has closed on either side. */
const looks = computed(() =>
  pearls.map(({ there }, index) => {
    const closed = (row: typeof pearls) => row.reduce((sum, { room }) => sum + 1 - room.at, 0)
    return {
      '--there': there.at,
      '--before': closed(pearls.slice(0, index)),
      '--after': closed(pearls.slice(index + 1)),
      visibility: there.at > 0 ? undefined : ('hidden' as const),
      // The shadow of a pearl lies under the figure before it.
      zIndex: -index,
    }
  }),
)

/** Takes a spring towards `to`. Without a pace it is there at once. */
function swing(spring: Spring, to: number, pace: number, dt: number) {
  let { at, speed } = spring
  // Small steps keep it steady when a frame takes long.
  for (let i = 0; i < 4; i++) {
    speed += ((to - at) * pace - speed * 1.3) * pace * (dt / 4)
    at += speed * (dt / 4)
  }
  const rests = !pace || Math.abs(to - at) + Math.abs(speed) < 0.002
  Object.assign(spring, rests ? { at: to, speed: 0 } : { at, speed })
}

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
  for (const pearl of pearls) {
    const to = wanted(pearl.key)
    pearl.wait = still ? 0 : Math.max(0, pearl.wait - dt)
    // One that has gone does not swing any further.
    const gone = !to && pearl.there.at <= 0
    swing(pearl.room, to, still ? 0 : 7, dt)
    if (!pearl.wait) swing(pearl.there, to, still || gone ? 0 : 9, dt)
  }
  for (const canvas of canvases.value) {
    const context = canvas.getContext('2d')
    const key = pearls.find((item) => item.key === canvas.dataset.setting && item.there.at > 0)?.key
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

watch(() => ({ ...props.settings }), wake, { flush: 'post' })
onMounted(() => {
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
  <dl class="setting-pearls" aria-label="场景参数">
    <div v-for="(key, index) in keys" :key="key" :style="looks[index]">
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
  --gap: clamp(18px, 2vw, 30px);
  display: flex;
  gap: var(--gap);
  isolation: isolate;
}

/* Every pearl keeps its place in the row, so nothing around the row ever moves. When one goes, the
   others glide together over the place it leaves. */
.setting-pearls > div {
  --glide: calc((var(--after) - var(--before)) / 2);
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
  opacity: var(--there);
  translate: calc(var(--glide) * (100% + var(--gap))) calc((1 - var(--there)) * 16px);
  scale: calc(0.72 + 0.28 * var(--there));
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

/* The studio puts the row at the left edge of a phone and closes it up to there. When the phone lies
   on its side, the row is at the right edge. */
@media (max-width: 720px) {
  .setting-pearls > div {
    --glide: calc(0 - var(--before));
  }
}

@media (max-height: 564px) and (orientation: landscape) {
  .setting-pearls > div {
    --glide: var(--after);
  }
}
</style>
