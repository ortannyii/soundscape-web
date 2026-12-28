import { computed, ref, onScopeDispose } from 'vue'
import { defineStore } from 'pinia'
import { getSceneById } from '../data/scenes'
import { useSceneStore } from './scene'
import {
  finishIfDue,
  pomodoro,
  nextRound,
  cleanGoal,
  restoreSnapshot,
  timeLeft,
  validMinutes,
  validDailyGoal,
  snapshotScene,
  localDay,
  type FocusPlan,
  type FocusRecord,
} from '../focus/session'

const key = 'soundscape:focus:v1'
const known = (id: string) => !!getSceneById(id)

export const useFocusStore = defineStore('focus', () => {
  const scenes = useSceneStore()
  const state = ref(restoreSnapshot(null, known))
  const storageError = ref(false)
  const completed = ref<FocusRecord>()
  const dailyGoal = computed(() => state.value.dailyGoal ?? 60)
  const now = ref(Date.now())
  const today = computed(() => localDay(now.value))
  const timer = computed(() => state.value.timer)
  const minutes = computed(() => state.value.minutes)
  const cycle = computed(() => !!state.value.pomodoro)
  const resting = computed(() => !!timer.value?.resting)
  const goal = computed(() => state.value.goal ?? '')
  const records = computed(() => state.value.records)
  const running = computed(() => !!timer.value && timer.value.deadline !== null)
  const remaining = computed(() =>
    timer.value ? timeLeft(timer.value, now.value) : completed.value ? 0 : minutes.value * 60000,
  )
  const scene = computed(
    () =>
      getSceneById(
        timer.value?.sceneId ?? completed.value?.sceneId ?? state.value.selection?.sceneId ?? '',
      ) ?? scenes.currentScene,
  )
  const selection = computed(() => {
    const current = timer.value ?? completed.value ?? state.value.selection
    const selected =
      current && getSceneById(current.sceneId)?.id === scene.value.id
        ? snapshotScene({ ...current, sceneId: scene.value.id })
        : { sceneId: scene.value.id }
    return { ...selected, settings: selected.settings ?? scene.value.defaultSettings }
  })
  let alarm: number | undefined
  let lastRaw: string | null = null

  function save() {
    if (storageError.value) return
    try {
      const raw = JSON.stringify(state.value)
      localStorage.setItem(key, raw)
      lastRaw = raw
    } catch {
      storageError.value = true
    }
  }
  function sync() {
    if (storageError.value) return
    try {
      const raw = localStorage.getItem(key)
      if (raw === lastRaw) return
      const id = timer.value?.id ?? completed.value?.id
      state.value = restoreSnapshot(raw, known)
      completed.value = id && !timer.value ? records.value.find((r) => r.id === id) : undefined
      lastRaw = raw
    } catch {
      storageError.value = true
    }
  }
  // Sleep until the next displayed second or local midnight. Reconcile tabs before writing.
  function tick() {
    window.clearTimeout(alarm)
    now.value = Date.now()
    if (running.value && !remaining.value) {
      sync()
      if (running.value && !remaining.value) {
        const record = finishIfDue(state.value, now.value)
        completed.value = timer.value ? undefined : record
        save()
      }
    }
    const midnight = new Date(now.value)
    midnight.setHours(24, 0, 0, 0)
    const wait = running.value ? ((remaining.value - 1) % 1000) + 1 : midnight.getTime() - now.value
    alarm = window.setTimeout(tick, Math.min(wait, midnight.getTime() - now.value))
  }
  function refresh() {
    sync()
    tick()
  }
  function change() {
    save()
    tick()
  }
  function prepare(plan: FocusPlan) {
    refresh()
    if (timer.value || !validMinutes(plan.minutes) || !known(plan.sceneId)) return false
    scenes.selectScene(plan.sceneId)
    state.value.selection = snapshotScene(plan)
    completed.value = undefined
    if (!cycle.value) state.value.countdownMinutes = minutes.value
    state.value.pomodoro = plan.pomodoro === true
    state.value.minutes = plan.pomodoro ? pomodoro.minutes : plan.minutes
    state.value.goal = cleanGoal(plan.goal)
    change()
    return true
  }
  function start() {
    refresh()
    if (running.value) return
    const current = timer.value
    if (current) current.deadline = now.value + current.remaining
    else {
      const duration = minutes.value * 60000
      scenes.selectScene(scene.value.id)
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
      state.value.timer = {
        goal: goal.value,
        pomodoro: cycle.value,
        round: cycle.value ? 1 : undefined,
        ...snapshotScene(selection.value),
        minutes: minutes.value,
        id,
        startedAt: now.value,
        remaining: duration,
        deadline: now.value + duration,
      }
      completed.value = undefined
    }
    change()
  }
  function pause() {
    refresh()
    const t = timer.value
    if (!t || !running.value) return
    t.remaining = remaining.value
    t.deadline = null
    change()
  }
  function skipRest() {
    refresh()
    if (!timer.value?.resting) return
    state.value.timer = nextRound(timer.value, now.value)
    change()
  }
  function reset(expectedId: string) {
    refresh()
    if (timer.value?.id !== expectedId) return
    scenes.selectScene(timer.value.sceneId)
    state.value.timer = null
    change()
  }
  function setDailyGoal(minutes: number) {
    if (!validDailyGoal(minutes)) return
    refresh()
    state.value.dailyGoal = minutes
    change()
  }
  function removeRecord(id: string) {
    refresh()
    const index = records.value.findIndex((record) => record.id === id)
    if (index === -1) return
    records.value.splice(index, 1)
    if (completed.value?.id === id) completed.value = undefined
    change()
  }
  function onStorage(event: StorageEvent) {
    if (!event.key || event.key === key) refresh()
  }
  refresh()
  window.addEventListener('storage', onStorage)
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
  onScopeDispose(() => {
    window.clearTimeout(alarm)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pageshow', refresh)
    document.removeEventListener('visibilitychange', refresh)
  })
  return {
    state,
    selection,
    dailyGoal,
    setDailyGoal,
    removeRecord,
    goal,
    cycle,
    resting,
    skipRest,
    minutes,
    timer,
    scene,
    records,
    remaining,
    running,
    completed,
    storageError,
    today,
    prepare,
    start,
    pause,
    reset,
  }
})
