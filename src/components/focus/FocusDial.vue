<script setup lang="ts">
import { motionPreference } from '../../composables/motion'
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { gsap } from 'gsap'
import { useFocusStore } from '../../stores/focus'
import { formatTime, pomodoro } from '../../focus/session'
import { dissolve } from './dissolve'

defineProps<{ minimal: boolean; quiet: boolean }>()
defineEmits<{ edit: [] }>()
const focus = useFocusStore()
const fraction = computed(
  () => focus.remaining / (60000 * (focus.resting ? pomodoro.rest : focus.minutes)),
)
const canvas = ref<HTMLCanvasElement>()
const bursting = ref(false)
let stopBurst: (() => void) | undefined
watch(
  () => focus.timer?.id,
  (_, previous) => {
    stopBurst?.()
    bursting.value = false
    if (
      !previous ||
      focus.records[0]?.id !== previous ||
      !canvas.value ||
      !dial.value ||
      document.hidden ||
      motionPreference.matches
    )
      return
    bursting.value = true
    stopBurst = dissolve(
      canvas.value,
      dial.value.clientWidth * 0.25,
      focus.scene.theme.accent,
      () => {
        bursting.value = false
      },
    )
  },
)
const dial = ref<HTMLElement>()
let motion: gsap.MatchMedia | undefined
onMounted(() => {
  if (motionPreference.matches) return
  motion = gsap.matchMedia()
  motion.add(
    '(prefers-reduced-motion: no-preference)',
    () => {
      const tl = gsap.timeline()
      tl.from('.orbit', {
        opacity: 0,
        scale: 0.9,
        rotate: -135,
        duration: 0.95,
        clearProps: 'opacity,transform',
        ease: 'power3.out',
      }).from(
        '.readout',
        { opacity: 0, filter: 'blur(12px)', duration: 0.68, clearProps: 'opacity,filter' },
        0.22,
      )
    },
    dial.value,
  )
})
onBeforeUnmount(() => {
  stopBurst?.()
  motion?.revert()
})
</script>
<template>
  <div
    ref="dial"
    class="dial"
    :class="{ minimal, done: focus.completed, running: focus.running, bursting }"
  >
    <canvas ref="canvas" class="particles" aria-hidden="true"></canvas>
    <div :key="focus.timer?.id" class="orbit">
      <div class="aura"></div>
      <div
        v-if="focus.timer"
        class="tail"
        :style="{ transform: 'rotate(' + fraction * 360 + 'deg)' }"
      ></div>
      <div class="marks"></div>
      <svg viewBox="0 0 320 320" aria-hidden="true">
        <circle cx="160" cy="160" r="156" class="track" />
        <circle
          cx="160"
          cy="160"
          r="156"
          pathLength="100"
          stroke-dasharray="100"
          :stroke-dashoffset="100 * (1 - fraction)"
        />
        <circle
          v-if="!focus.completed"
          r="3.3"
          cx="316"
          cy="160"
          class="point"
          :style="{ transform: 'rotate(' + fraction * 360 + 'deg)' }"
        />
      </svg>
    </div>
    <div class="readout">
      <div v-if="!quiet" class="mode">
        {{
          focus.completed
            ? 'Complete'
            : focus.timer && !focus.running
              ? 'Paused'
              : focus.resting
                ? 'Break'
                : 'Focus'
        }}
      </div>
      <div v-if="focus.completed" class="congrats" role="status">
        {{ focus.cycle ? '四轮完成' : '专注完成' }}
      </div>
      <div v-else role="timer" class="digits" :class="{ long: focus.remaining > 5999000 }">
        {{ formatTime(focus.remaining) }}
      </div>
      <div v-if="!quiet" class="subtitle">
        <button
          v-if="focus.completed"
          type="button"
          aria-label="调整下轮时长"
          aria-haspopup="dialog"
          @click="$emit('edit')"
        >
          {{ focus.minutes * (focus.cycle ? pomodoro.rounds : 1) }} 分钟 · {{ focus.scene.title
          }}<ChevronDown :size="15" />
        </button>
        <button v-else-if="focus.resting" @click="focus.skipRest">跳过休息</button>
        <span v-else-if="focus.timer">{{ focus.running ? '专注中' : '已暂停' }}</span>
        <span v-else-if="focus.cycle" class="cycle-label"
          >专注 25 分钟 · 休息 5 分钟<br />共 4 轮</span
        >
        <button v-else type="button" aria-haspopup="dialog" @click="$emit('edit')">
          调整时长<ChevronDown :size="15" />
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.dial {
  position: relative;
  isolation: isolate;
  aspect-ratio: 1;
  width: min(79vw, 55svh, 520px, max(210px, calc(100svh - 310px)));
  container-type: inline-size;
  text-align: center;
}
.orbit,
.readout,
.marks,
svg:not(.lucide) {
  position: absolute;
  inset: 0;
}
.minimal .readout,
.minimal .orbit,
.done .orbit {
  transition: opacity 0.55s;
}
.orbit {
  pointer-events: none;
  transform: rotate(-90deg);
}
.marks {
  inset: 5.1%;
  mask: radial-gradient(closest-side, transparent 96.5%, black 97%, black 99%, transparent 99.5%);
  background: repeating-conic-gradient(
    from -0.18deg,
    #ffffff98 0 0.36deg,
    transparent 0.36deg 6deg
  );
}
circle {
  fill: none;
  stroke: var(--tint);
  stroke-width: 1.25;
  stroke-linecap: round;
}
.track {
  stroke: #ffffff55;
  stroke-width: 0.9;
}
.point {
  transform-origin: 160px 160px;
  fill: var(--tint);
  filter: drop-shadow(0 0 4px var(--tint));
}
.aura,
.tail,
.particles {
  position: absolute;
  pointer-events: none;
}
.aura {
  inset: 1.25%;
  border-radius: 50%;
  box-shadow:
    0 0 28px var(--tint),
    inset 0 0 26px var(--tint);
  opacity: 0.16;
}
.particles {
  width: 170%;
  height: 170%;
  top: -35%;
  left: -35%;
  z-index: 2;
}
.tail {
  inset: 0;
  mask: radial-gradient(closest-side, transparent 95.8%, black 97.5%, transparent 99%);
  background: conic-gradient(from 90deg, #fff 0deg, var(--tint) 6deg, transparent 47deg);
}
.cycle-label {
  font-size: clamp(11px, 3.8cqw, 16px);
  line-height: 1.65;
}
@media (prefers-reduced-motion: no-preference) {
  .running .aura {
    animation: breathe 6s ease-in-out infinite;
  }
  .running .point,
  .running .tail {
    transition: transform 0.95s linear;
  }
  .running circle:not(.point) {
    transition: stroke-dashoffset 0.95s linear;
  }
  .bursting .readout {
    animation: appear 1.55s both;
  }
}
@keyframes breathe {
  0%,
  100% {
    opacity: 0.15;
    transform: scale(0.99);
  }
  50% {
    opacity: 0.52;
    transform: scale(1.014);
  }
}
@keyframes appear {
  0%,
  40% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}
.readout {
  display: grid;
  place-items: center;
  text-shadow: 0 3px 32px #02090c60;
}
.mode {
  position: absolute;
  top: 25%;
  font-size: clamp(11px, 3.3cqw, 15px);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.34em;
  padding-left: 0.34em;
}
.digits {
  font-size: 25cqw;
  line-height: 1;
  letter-spacing: -0.065em;
  font-variant-numeric: tabular-nums;
  padding-right: 0.065em;
}
.long {
  font-size: 21cqw;
}
.subtitle {
  position: absolute;
  top: 63%;
  font-size: clamp(13px, 3.7cqw, 17px);
  display: flex;
  min-height: 44px;
  align-items: center;
}
.congrats {
  font:
    500 12cqw/1.3 'Songti SC',
    SimSun,
    serif;
  letter-spacing: 0.09em;
  animation: arrive 0.8s ease both;
}
.done .orbit {
  opacity: 0.27;
}
.minimal .readout {
  opacity: 0;
}
.minimal .orbit {
  opacity: 0.32;
}
@keyframes arrive {
  from {
    opacity: 0;
    filter: blur(10px);
    transform: translateY(8px);
  }
}
@media (max-height: 560px) and (min-width: 500px) {
  .dial {
    width: min(52svh, 46vw);
  }
  .mode {
    top: 19%;
  }
  .subtitle {
    top: 59%;
    font-size: 12px;
  }
  .cycle-label {
    font-size: 10px;
    line-height: 1.3;
  }
}
@media (prefers-reduced-motion: reduce) {
  .congrats {
    animation: none;
  }
  .orbit,
  .readout {
    transition: none;
  }
}
</style>
