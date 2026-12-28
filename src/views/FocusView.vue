<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import {
  AudioLines,
  Volume2,
  VolumeX,
  ChartNoAxesColumn,
  Maximize,
  Minimize,
  EyeOff,
  Moon,
  Play,
  Pause,
  RotateCcw,
  ChevronUp,
  ArrowUpRight,
  ArrowLeft,
  Target,
  Pencil,
  Timer,
  Repeat2,
} from '@lucide/vue'
import SoundPanel from '../components/SoundPanel.vue'
import { useAudioStore } from '../stores/audio'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import { useFocusStore } from '../stores/focus'
import SceneEnvironment from '../components/scene-selector/SceneEnvironment.vue'
import SceneVisual from '../components/scene-selector/SceneVisual.vue'
import FocusDial from '../components/focus/FocusDial.vue'
import FocusSettings from '../components/focus/FocusSettings.vue'
import FocusConfirm from '../components/focus/FocusConfirm.vue'
import '../styles/focus.css'

// B's renderer is available in integrated builds. Keep the standalone E branch runnable.
const SceneCanvas = import.meta.glob<Component>('../components/studio/SceneCanvas*.vue', {
  eager: true,
  import: 'default',
})['../components/studio/SceneCanvas.vue']
const focus = useFocusStore()
const audio = useAudioStore()
const works = useWorksStore()
const scenes = useSceneStore()
const studioTarget = computed(() => {
  const { workId, sceneId } = focus.selection
  const work = workId ? works.getWork(workId) : undefined
  return {
    name: 'studio',
    params: { id: sceneId },
    query: work?.sceneId === sceneId ? { work: work.id } : {},
  }
})
function restoreDraft(e: MouseEvent) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  // A history snapshot is only a draft. Never write it to the saved work automatically.
  const { sceneId, settings } = focus.selection
  const work = studioTarget.value.query.work
  scenes.selectScene(sceneId)
  if (work) scenes.loadWork(work, settings)
  else {
    scenes.clearWork()
    scenes.applySettings(settings)
  }
}
const resetId = ref<string>()
const stage = ref<HTMLElement>()
const settings = ref<InstanceType<typeof FocusSettings>>()
const controls = ref<'normal' | 'quiet' | 'minimal'>('normal')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const reduced = ref(motion.matches)
const fullscreen = ref(false)
const fullscreenAvailable = document.fullscreenEnabled
const failed = ref(false)
const busy = ref(false)
let idle: number | undefined
function show() {
  controls.value = 'normal'
  window.clearTimeout(idle)
  if (focus.running && !busy.value && !audio.panelOpen) {
    idle = window.setTimeout(() => {
      if (!stage.value?.querySelector(':focus-visible')) hide('quiet')
    }, 3200)
  }
}
function hide(mode: 'quiet' | 'minimal') {
  window.clearTimeout(idle)
  controls.value = mode
}
function move(e: PointerEvent) {
  if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && !busy.value) show()
}
function switchMode(cycle: boolean) {
  if (focus.timer || focus.cycle === cycle) return
  focus.prepare({
    ...focus.selection,
    minutes: focus.state.countdownMinutes ?? 25,
    goal: focus.goal,
    pomodoro: cycle,
  })
}
function open(type: 'time' | 'scene' | 'goal') {
  if (focus.timer) return
  busy.value = true
  window.clearTimeout(idle)
  settings.value?.open(type)
}
function closeSettings() {
  busy.value = false
  show()
}
function askReset() {
  if (!focus.timer) return
  window.clearTimeout(idle)
  busy.value = true
  resetId.value = focus.timer.id
}
function closeReset() {
  resetId.value = undefined
  closeSettings()
}
function confirmReset() {
  if (resetId.value) focus.reset(resetId.value)
  closeReset()
}
watch(
  () => focus.timer?.id,
  (id) => {
    if (resetId.value && resetId.value !== id) closeReset()
  },
)
function key(e: KeyboardEvent) {
  if (audio.panelOpen || busy.value || e.altKey || e.ctrlKey || e.metaKey) return
  if (controls.value !== 'normal') {
    show()
    if (e.key !== 'Tab') e.preventDefault()
    return
  }
  if (e.code === 'Space' && !(e.target as Element)?.closest('a,button,input')) {
    e.preventDefault()
    if (!e.repeat) toggle()
  }
}
function toggle() {
  if (focus.running) focus.pause()
  else focus.start()
}
function syncFullscreen() {
  fullscreen.value = document.fullscreenElement === stage.value
  show()
}
async function expand() {
  try {
    if (fullscreen.value) await document.exitFullscreen()
    else await stage.value?.requestFullscreen()
  } catch {
    failed.value = true
  }
}
function updateMotion() {
  reduced.value = motion.matches
}
watch(() => audio.panelOpen, show)
watch(() => [focus.running, focus.completed, focus.timer?.id], show)
onMounted(() => {
  window.addEventListener('keydown', key)
  document.addEventListener('fullscreenchange', syncFullscreen)
  motion.addEventListener('change', updateMotion)
  show()
})
onBeforeUnmount(() => {
  window.clearTimeout(idle)
  window.removeEventListener('keydown', key)
  document.removeEventListener('fullscreenchange', syncFullscreen)
  motion.removeEventListener('change', updateMotion)
})
</script>
<template>
  <section
    ref="stage"
    class="focus-page"
    data-focus-stage
    :style="{ '--tint': focus.scene.theme.accent, backgroundColor: focus.scene.theme.background }"
    :class="{ quiet: controls !== 'normal', finished: focus.completed }"
    @pointermove="move"
  >
    <Transition name="landscape">
      <div :key="focus.scene.id" class="landscape">
        <SceneCanvas
          v-if="SceneCanvas"
          class="studio-scene"
          :scene-id="focus.scene.id"
          :cover="focus.scene.cover"
          :settings="focus.selection.settings"
        />
        <template v-else>
          <SceneVisual
            :scene="focus.scene"
            active
            :reduced-motion="reduced"
            :read-transition-progress="() => 1"
          />
          <SceneEnvironment v-if="!reduced" :scene-id="focus.scene.id" />
        </template>
      </div>
    </Transition>
    <div class="shade"></div>
    <header class="focus-top" :inert="controls !== 'normal'">
      <RouterLink class="wordmark" to="/" aria-label="SoundScape 首页"
        ><AudioLines :size="20" />SoundScape</RouterLink
      >
      <nav aria-label="专注导航">
        <RouterLink :to="studioTarget" @click="restoreDraft" aria-label="返回工作台"
          ><ArrowLeft :size="17" /><span>工作台</span></RouterLink
        >
        <RouterLink to="/analytics" aria-label="专注统计"
          ><ChartNoAxesColumn :size="18" /><span>专注统计</span></RouterLink
        >
        <button
          aria-label="声音面板"
          aria-haspopup="dialog"
          :aria-expanded="audio.panelOpen"
          :title="audio.statusText"
          @click="audio.setPanelOpen(true)"
        >
          <Volume2 v-if="audio.sounding" :size="18" /><VolumeX v-else :size="18" />
        </button>
        <button
          v-if="fullscreenAvailable"
          :aria-label="fullscreen ? '退出全屏' : '进入全屏'"
          :title="fullscreen ? '退出全屏' : '进入全屏'"
          @click="expand"
        >
          <Minimize v-if="fullscreen" :size="18" /><Maximize v-else :size="18" />
        </button>
      </nav>
    </header>
    <h1 class="visually-hidden">专注模式</h1>
    <p v-if="focus.storageError || failed" role="status" class="notice">
      {{
        focus.storageError
          ? '本地存储不可用，本次记录仅在当前页面保留。'
          : '浏览器未允许全屏，可使用隐藏面板。'
      }}
    </p>
    <div class="dial-wrap">
      <div class="mode-row" :inert="controls !== 'normal'">
        <div v-if="!focus.timer" class="mode-toggle" role="group" aria-label="计时模式">
          <button :aria-pressed="!focus.cycle" @click="switchMode(false)">
            <Timer :size="15" />倒计时
          </button>
          <button :aria-pressed="focus.cycle" @click="switchMode(true)">
            <Repeat2 :size="15" />番茄钟
          </button>
        </div>
        <span v-else-if="focus.cycle" role="status"
          >{{ focus.resting ? '短休息' : '专注' }} · 第 {{ focus.timer.round }} / 4 轮</span
        >
      </div>
      <FocusDial
        :minimal="controls === 'minimal'"
        :quiet="controls !== 'normal'"
        @edit="open('time')"
      />
      <div class="goal-row" :inert="controls !== 'normal'">
        <button
          v-if="!focus.timer"
          :title="focus.goal || '添加专注目标'"
          aria-label="编辑专注目标"
          @click="open('goal')"
        >
          <Target :size="16" /><span>{{ focus.goal || '添加专注目标' }}</span
          ><Pencil v-if="focus.goal" :size="14" />
        </button>
        <span v-else :title="focus.goal">{{ focus.goal }}</span>
      </div>
    </div>
    <footer :inert="controls !== 'normal'">
      <button
        class="scene"
        :disabled="!!focus.timer"
        aria-haspopup="dialog"
        :aria-label="focus.timer ? focus.scene.title : '选择场景，当前为' + focus.scene.title"
        @click="open('scene')"
      >
        <span
          >{{ focus.scene.title
          }}<small :title="focus.selection.workName">{{
            focus.selection.workName || focus.scene.englishTitle
          }}</small></span
        ><ChevronUp v-if="!focus.timer" :size="15" />
      </button>
      <div class="actions">
        <button class="action" @click="toggle">
          <Pause v-if="focus.running" :size="16" fill="currentColor" /><Play
            v-else
            :size="16"
            fill="currentColor"
          />
          {{
            focus.running
              ? '暂停'
              : focus.timer
                ? '继续'
                : focus.completed
                  ? '再来一轮'
                  : '开始专注'
          }}
        </button>
        <button
          v-if="focus.timer"
          class="reset"
          :title="focus.cycle ? '结束这组番茄钟' : '重置计时'"
          :aria-label="focus.cycle ? '结束这组番茄钟' : '重置计时'"
          aria-haspopup="dialog"
          @click="askReset"
        >
          <RotateCcw :size="17" />
        </button>
      </div>
      <RouterLink v-if="focus.completed" class="tools" to="/analytics"
        >查看记录<ArrowUpRight :size="16"
      /></RouterLink>
      <div v-else class="tools">
        <button aria-label="极简模式" title="极简模式，隐藏数字和面板" @click="hide('minimal')">
          <Moon :size="18" />
        </button>
        <button aria-label="隐藏面板" title="隐藏面板" @click="hide('quiet')">
          <EyeOff :size="18" /><span>隐藏面板</span>
        </button>
      </div>
    </footer>
    <button v-if="controls !== 'normal'" class="wake" aria-label="显示面板" @click="show">
      <span>轻触显示面板</span>
    </button>
    <SoundPanel />
    <FocusSettings ref="settings" @close="closeSettings" />
    <FocusConfirm
      v-if="resetId"
      :title="focus.cycle ? '结束这组番茄钟？' : '重置本次计时？'"
      :action="focus.cycle ? '确认结束' : '确认重置'"
      @cancel="closeReset"
      @confirm="confirmReset"
    >
      {{ focus.resting ? '将取消后续轮次。' : '本轮时间不计入统计。' }}已完成的记录会保留。
    </FocusConfirm>
  </section>
</template>
<style scoped>
.focus-page {
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-height: 100svh;
  min-height: 100dvh;
  position: relative;
  isolation: isolate;
  padding: env(safe-area-inset-top) clamp(24px, 5.7vw, 105px) env(safe-area-inset-bottom);
  overflow: hidden;
  color: #fafbf8;
}
.focus-page:fullscreen {
  overflow: auto;
}
.studio-scene,
.landscape,
.shade {
  position: absolute;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  overflow: hidden;
}
.shade {
  z-index: -1;
  background:
    linear-gradient(#04090cb0, transparent 28%, transparent 62%, #03080ad9),
    radial-gradient(ellipse 46% 60% at 50% 47%, #02070b80, #040a0d0a 90%), #050a0e29;
  transition: opacity 1.2s;
}
.finished .shade {
  opacity: 0.8;
}
.landscape-enter-active,
.landscape-leave-active {
  transition: opacity 0.65s ease;
}
.landscape-enter-from,
.landscape-leave-to {
  opacity: 0;
}
.focus-top,
footer {
  transition: opacity 0.48s;
}
.quiet header,
.quiet footer {
  opacity: 0;
}
.dial-wrap {
  display: grid;
  place-items: center;
  align-content: center;
  gap: clamp(8px, 1.8vh, 22px);
  min-width: 0;
}
.mode-row,
.goal-row {
  height: 46px;
  display: flex;
  align-items: center;
  font-size: 14px;
  transition: opacity 0.45s;
  max-width: min(80vw, 490px);
}
.goal-row button {
  max-width: 100%;
  border-radius: 24px;
  padding: 0 14px;
}
.goal-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 8px #030608;
}
.goal-row svg {
  flex: none;
}
.goal-row button:hover {
  background: #ffffff20;
}
.quiet .mode-row,
.quiet .goal-row {
  opacity: 0;
}
.mode-toggle {
  display: flex;
  align-items: center;
  border: 1px solid #ffffff38;
  border-radius: 26px;
  background: #07111566;
  backdrop-filter: blur(12px);
  padding: 3px;
}
.mode-toggle button {
  padding: 0 18px;
  min-height: 36px;
  font-size: 13px;
  border-radius: 22px;
}
.mode-toggle button[aria-pressed='true'] {
  background: var(--tint);
  color: #0c1715;
}
@media (max-height: 560px) and (min-width: 620px) {
  .dial-wrap {
    grid-template-columns: 1fr auto 1fr;
    gap: 0;
  }
  .mode-row,
  .goal-row {
    max-width: 22vw;
    font-size: 12px;
  }
  .mode-toggle {
    flex-direction: column;
  }
  .mode-toggle button {
    padding: 0 9px;
  }
}
@media (pointer: coarse) {
  .mode-toggle button {
    min-height: 44px;
  }
}
footer {
  border-top: 1px solid #ffffff40;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  min-height: clamp(96px, 14vh, 132px);
}
.scene {
  justify-self: start;
  text-align: left;
  font-size: clamp(16px, 1.42vw, 21px);
  letter-spacing: 0.06em;
  gap: 12px;
}
.scene:disabled {
  color: inherit;
  cursor: default;
  opacity: 1;
}
.scene small {
  max-width: min(26vw, 320px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
  margin-top: 6px;
  color: #ffffffc9;
  font-size: 11px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}
.actions,
.tools {
  display: flex;
  align-items: center;
  gap: 12px;
}
.reset {
  border-radius: 50%;
  width: 44px;
  border: 1px solid #ffffff60;
}
.tools {
  justify-self: end;
  font-size: 14px;
}
.tools button {
  min-width: 44px;
}
.wake {
  position: absolute;
  inset: 0;
  z-index: 1;
  align-items: end;
  cursor: none;
}
.wake span {
  padding: 12px 18px;
  border-radius: 30px;
  margin-bottom: 32px;
  background: #03070a99;
  animation: hint 2.5s both;
}
@keyframes hint {
  0%,
  50% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
.notice {
  position: absolute;
  top: 12%;
  left: 8%;
  right: 8%;
  font-size: 13px;
  text-align: center;
}
@media (max-width: 740px) {
  .focus-page {
    padding-inline: 16px;
  }
  footer {
    min-height: 88px;
  }
  .scene,
  .tools {
    font-size: 13px;
    letter-spacing: 0;
    gap: 3px;
  }
  .scene small,
  .tools span {
    display: none;
  }
  .actions {
    gap: 7px;
  }
}
@media (max-width: 380px) {
  .focus-page {
    padding-inline: 10px;
  }
  .scene svg,
  .tools svg.lucide-arrow-up-right {
    display: none;
  }
  .tools {
    gap: 0;
  }
  .actions {
    gap: 4px;
  }
}
@media (max-width: 330px) {
  .tools:not(a) {
    display: grid;
    grid-template-columns: 44px;
  }
}
@media (max-height: 460px) {
  .dial-wrap {
    padding: 0;
  }
  footer {
    min-height: 64px;
  }
  .scene small {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .wake span {
    animation: none;
  }
}
@media (max-width: 370px) {
  .focus-top .wordmark {
    font-size: 21px;
  }
  .focus-top {
    gap: 4px;
  }
}
</style>
