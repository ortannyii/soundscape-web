import type { SceneSettings } from '../types/scene'

export interface FocusScene {
  sceneId: string
  workId?: string
  workName?: string
  settings?: SceneSettings
}
export interface FocusPlan extends FocusScene {
  minutes: number
  goal?: string
  pomodoro?: boolean
}
export interface Session extends FocusPlan {
  round?: number
  id: string
  startedAt: number
}
export interface FocusRecord extends Session {
  completedAt: number
}
export interface Timer extends Session {
  resting?: boolean
  deadline: number | null
  remaining: number
}
export interface Snapshot {
  selection?: FocusScene
  dailyGoal?: number
  countdownMinutes?: number
  goal?: string
  pomodoro?: boolean
  minutes: number
  timer: Timer | null
  records: FocusRecord[]
}
export const validMinutes = (value: number) => Number.isInteger(value) && value >= 1 && value <= 180
export const validDailyGoal = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= 1440

// Only keep the three normalized values. A studio slider must not mutate past sessions.
export function snapshotScene({ sceneId, workId, workName, settings }: FocusScene): FocusScene {
  const scene: FocusScene = { sceneId }
  if (typeof workId === 'string' && workId.trim()) scene.workId = workId.trim()
  if (typeof workName === 'string' && workName.trim()) scene.workName = workName.trim()
  if (settings) {
    const { rainIntensity, windIntensity, lightIntensity } = settings
    if (
      [rainIntensity, windIntensity, lightIntensity].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 1,
      )
    )
      scene.settings = { rainIntensity, windIntensity, lightIntensity }
  }
  return scene
}
export const pomodoro = { rounds: 4, minutes: 25, rest: 5 }
export function cleanGoal(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 60) : ''
}
export function durationOf(timer: Timer) {
  return (timer.resting ? pomodoro.rest : timer.minutes) * 60000
}
export function nextRound(t: Timer, now: number) {
  const duration = pomodoro.minutes * 60000
  return {
    ...t,
    round: (t.round ?? 1) + 1,
    resting: false,
    id: t.id + '-next',
    startedAt: now,
    deadline: now + duration,
    remaining: duration,
  }
}

// A paused timer has no deadline. A running timer never depends on the number of ticks.
export function timeLeft(timer: Timer, now: number) {
  return timer.deadline === null
    ? timer.remaining
    : Math.max(0, Math.min(timer.remaining, timer.deadline - now))
}
export function finishIfDue(state: Snapshot, now: number) {
  const timer = state.timer
  if (!timer || timer.deadline === null || timer.deadline > now) return
  // Never award missed rounds after the machine sleeps. Start a fresh period on wake.
  if (timer.resting) {
    state.timer = nextRound(timer, now)
    return
  }
  const { id, minutes, startedAt, deadline, goal, pomodoro: cycle, round } = timer
  const record = {
    id,
    ...snapshotScene(timer),
    minutes,
    startedAt,
    goal,
    pomodoro: cycle,
    round,
    completedAt: deadline,
  }
  if (!state.records.some((r) => r.id === id)) state.records.unshift(record)
  state.timer = null
  if (cycle && (round ?? 1) < pomodoro.rounds) {
    const rest = pomodoro.rest * 60000
    const pause = {
      ...timer,
      id: id + '-rest',
      resting: true,
      startedAt: deadline,
      deadline: deadline + rest,
      remaining: rest,
    }
    state.timer = pause.deadline > now ? pause : nextRound(pause, now)
  }
  return record
}

export function restoreSnapshot(raw: string | null, known: (id: string) => boolean): Snapshot {
  const empty = { minutes: 25, timer: null, records: [] }
  if (!raw) return empty
  const saved = JSON.parse(raw) as Snapshot
  if (!saved || !Array.isArray(saved.records)) throw new Error('Invalid focus data')
  function valid(s: Session) {
    return (
      s &&
      typeof s.id === 'string' &&
      s.id.length > 0 &&
      validMinutes(s.minutes) &&
      typeof s.sceneId === 'string' &&
      known(s.sceneId) &&
      Number.isSafeInteger(s.startedAt) &&
      s.startedAt > 0 &&
      (s.goal === undefined || typeof s.goal === 'string') &&
      (s.pomodoro === undefined || typeof s.pomodoro === 'boolean') &&
      (!s.pomodoro ||
        (s.minutes === pomodoro.minutes &&
          Number.isInteger(s.round) &&
          s.round! >= 1 &&
          s.round! <= pomodoro.rounds)) &&
      (s.workName === undefined || typeof s.workName === 'string')
    )
  }
  const seen = new Set<string>()
  const records = saved.records
    .filter((r) => {
      if (
        !valid(r) ||
        seen.has(r.id) ||
        !Number.isSafeInteger(r.completedAt) ||
        r.completedAt < r.startedAt ||
        r.completedAt > 8.64e15
      )
        return false
      seen.add(r.id)
      return true
    })
    .map(({ sceneId, workId, workName, settings, ...session }) => ({
      ...session,
      ...snapshotScene({ sceneId, workId, workName, settings }),
    }))
    .sort((a, b) => b.completedAt - a.completedAt)
  const t = saved.timer
  const timer =
    t &&
    valid(t) &&
    !seen.has(t.id) &&
    Number.isSafeInteger(t.remaining) &&
    t.remaining > 0 &&
    (!t.resting || (t.resting === true && t.pomodoro && t.round! < pomodoro.rounds)) &&
    t.remaining <= durationOf(t) &&
    (t.deadline === null ||
      (Number.isSafeInteger(t.deadline) && t.deadline >= t.startedAt && t.deadline <= 8.64e15))
      ? { ...t, settings: snapshotScene(t).settings }
      : null
  const selection = timer ?? saved.selection
  return {
    selection:
      selection && typeof selection.sceneId === 'string' && known(selection.sceneId)
        ? snapshotScene(selection)
        : undefined,
    dailyGoal: saved.dailyGoal && validDailyGoal(saved.dailyGoal) ? saved.dailyGoal : undefined,
    goal: cleanGoal(timer?.goal ?? saved.goal),
    countdownMinutes:
      saved.countdownMinutes && validMinutes(saved.countdownMinutes)
        ? saved.countdownMinutes
        : undefined,
    pomodoro: timer ? timer.pomodoro === true : saved.pomodoro === true,
    minutes:
      timer?.minutes ??
      (saved.pomodoro === true
        ? pomodoro.minutes
        : validMinutes(saved.minutes)
          ? saved.minutes
          : 25),
    timer,
    records,
  }
}

export function formatTime(ms: number) {
  const s = Math.ceil(ms / 1000)
  return [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

export function localDay(time: number) {
  const d = new Date(time)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
export function totalsByDay(records: FocusRecord[]) {
  const sums = new Map<number, number>()
  for (const r of records) {
    const day = localDay(r.completedAt)
    sums.set(day, (sums.get(day) ?? 0) + r.minutes)
  }
  return sums
}

// Today's unfinished day does not break a streak that ran through yesterday.
export function focusStreak(sums: Map<number, number>, today: number) {
  const cursor = new Date(today)
  if (!sums.has(today)) cursor.setDate(cursor.getDate() - 1)
  let days = 0
  while (sums.has(cursor.getTime())) {
    days++
    cursor.setDate(cursor.getDate() - 1)
  }
  return days
}

export function dailyMinutes(records: FocusRecord[], today: number, count: number) {
  const sums = totalsByDay(records)
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today)
    d.setDate(d.getDate() - count + 1 + i)
    return {
      day: d.getTime(),
      label: d.getMonth() + 1 + '/' + d.getDate(),
      minutes: sums.get(d.getTime()) ?? 0,
    }
  })
}
