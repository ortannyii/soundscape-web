import test from 'node:test'
import assert from 'node:assert/strict'
import {
  restoreSnapshot,
  validMinutes,
  formatTime,
  finishIfDue,
  timeLeft,
  dailyMinutes,
  localDay,
  nextRound,
  cleanGoal,
  totalsByDay,
  focusStreak,
  validDailyGoal,
  snapshotScene,
} from '../src/focus/session.ts'

const sceneId = 'midnight-city'
const known = (id) => id === sceneId
const start = new Date(2026, 11, 31, 23, 59, 30).getTime()
const timer = {
  id: 's1',
  sceneId,
  minutes: 1,
  startedAt: start,
  deadline: start + 60000,
  remaining: 60000,
}
const completed = {
  id: timer.id,
  sceneId,
  minutes: 1,
  startedAt: start,
  completedAt: start + 60000,
}
const read = (active, records = []) =>
  restoreSnapshot(JSON.stringify({ minutes: 1, timer: active, records }), known)

const cycle = {
  ...timer,
  minutes: 25,
  pomodoro: true,
  round: 1,
  goal: '复习图论',
  remaining: 1500000,
  deadline: start + 1500000,
}

test('daily targets are bounded and old snapshots still load', () => {
  assert.equal(read(null).dailyGoal, undefined)
  for (const value of [1, 60, 1440]) {
    assert.equal(validDailyGoal(value), true)
    assert.equal(
      restoreSnapshot(JSON.stringify({ records: [], dailyGoal: value }), known).dailyGoal,
      value,
    )
  }
  for (const value of [0, -5, 1441, 1.25, '60', null]) {
    assert.equal(validDailyGoal(value), false)
    assert.equal(
      restoreSnapshot(JSON.stringify({ records: [], dailyGoal: value }), known).dailyGoal,
      undefined,
    )
  }
})
test('a streak counts local dates, tolerates an unfinished today, and ends at gaps', () => {
  const day = (n) => new Date(2026, 11, 31 + n).getTime()
  const data = [-3, -1, 0, 0, 1].map((offset) => ({ ...completed, completedAt: day(offset) }))
  const sums = totalsByDay(data)
  assert.equal(sums.get(day(0)), 2)
  assert.equal(focusStreak(sums, day(1)), 3)
  assert.equal(focusStreak(sums, day(2)), 3)
  assert.equal(focusStreak(sums, day(3)), 0)
  assert.equal(focusStreak(new Map(), day(1)), 0)
  sums.delete(day(0))
  assert.equal(focusStreak(sums, day(1)), 1)
})
test('studio settings survive a refresh, rest and replay independently of slider edits', () => {
  const settings = { rainIntensity: 0, windIntensity: 0.35, lightIntensity: 1 }
  const selection = snapshotScene({ sceneId, workId: 'work-A', workName: '  夜读  ', settings })
  settings.windIntensity = 0
  const state = read({ ...cycle, ...selection })
  assert.equal(state.selection.settings.windIntensity, 0.35)
  const record = finishIfDue(state, cycle.deadline)
  state.timer.settings.windIntensity = 1
  assert.equal(record.settings.windIntensity, 0.35)
  assert.equal(record.workName, '夜读')
  assert.equal(record.workId, 'work-A')
  assert.deepEqual(snapshotScene(read(null, [record]).records[0]), selection)
})
test('invalid visual parameters do not cost the user a valid record', () => {
  for (const rainIntensity of [-1, 1.1, '1', null]) {
    const settings = { rainIntensity, windIntensity: 0, lightIntensity: 1 }
    const state = read(null, [{ ...completed, settings }])
    assert.deepEqual(state.records, [completed])
  }
})
test('four rounds yield 100 minutes, with exactly three breaks', () => {
  let s = read(cycle)
  for (let i = 1; i <= 4; i++) {
    assert.equal(s.timer.round, i)
    const record = finishIfDue(s, s.timer.deadline)
    assert.equal(record.goal, cycle.goal)
    assert.equal(s.records.length, i)
    if (i < 4) {
      s = read(s.timer, s.records)
      assert.equal(s.timer.resting, true)
      assert.equal(s.timer.remaining, 300000)
      finishIfDue(s, s.timer.deadline)
      assert.equal(s.records.length, i)
      assert.equal(s.timer.resting, false)
      assert.equal(s.timer.remaining, 1500000)
    }
  }
  assert.equal(s.timer, null)
  assert.equal(
    s.records.reduce((sum, r) => r.minutes + sum, 0),
    100,
  )
})
test('skip or pause a break without logging more focus', () => {
  const s = read(cycle)
  finishIfDue(s, cycle.deadline)
  const restored = read({ ...s.timer, deadline: null, remaining: 60000 }, s.records)
  finishIfDue(restored, start + 9999999)
  assert.equal(restored.timer.deadline, null)
  assert.equal(nextRound(restored.timer, start + 2000000).round, 2)
  assert.equal(restored.records.length, 1)
})
test('sleep cannot generate phantom cycles, invalid rounds are ignored', () => {
  const s = read(cycle)
  const later = start + 86400000
  finishIfDue(s, later)
  assert.equal(s.records.length, 1)
  assert.equal(s.timer.round, 2)
  assert.equal(s.timer.deadline, later + 1500000)
  assert.equal(read({ ...cycle, round: 8 }).timer, null)
  assert.equal(cleanGoal('  a  '), 'a')
  assert.equal(cleanGoal('a'.repeat(90)).length, 60)
})

test('duration bounds and minute rollover', () => {
  for (const bad of [0, -1, 1.5, 181, Infinity, NaN, '25']) assert.equal(validMinutes(bad), false)
  assert.ok(validMinutes(180))
  assert.equal(formatTime(59999), '01:00')
  assert.equal(formatTime(1), '00:01')
  assert.equal(formatTime(0), '00:00')
  assert.equal(formatTime(10800000), '180:00')
})
test('restoring a running session uses elapsed wall time', () => {
  const state = read(timer)
  assert.equal(timeLeft(state.timer, start + 35789), 24211)
  assert.equal(timeLeft(state.timer, start - 100), 60000)
  assert.equal(finishIfDue(state, start + 59999), undefined)
  assert.equal(state.records.length, 0)
})
test('a paused session cannot expire, even on the next day', () => {
  const paused = { ...timer, deadline: null, remaining: 9010 }
  const state = read(paused)
  const later = start + 86400000
  assert.equal(timeLeft(state.timer, later), 9010)
  assert.equal(finishIfDue(state, later), undefined)
  state.timer.deadline = later + 9010
  assert.equal(timeLeft(state.timer, later + 6000), 3010)
  assert.equal(finishIfDue(state, later + 9010).completedAt, later + 9010)
})
test('late wakeup writes exactly one completion dated at the deadline', () => {
  const state = read(timer)
  finishIfDue(state, start + 172800000)
  finishIfDue(state, start + 180000000)
  assert.equal(state.records.length, 1)
  assert.equal(state.records[0].completedAt, completed.completedAt)
  assert.equal(state.timer, null)
  const stale = read(timer, [completed, completed])
  assert.equal(stale.timer, null)
  assert.equal(stale.records.length, 1)
})
test('invalid records cannot pollute statistics', () => {
  const state = read({ ...timer, remaining: -1 }, [
    null,
    { ...completed, minutes: -2 },
    { ...completed, sceneId: 'unknown' },
    completed,
  ])
  assert.equal(state.timer, null)
  assert.deepEqual(state.records, [completed])
  assert.throws(() => restoreSnapshot('{bad', known))
})
test('cross-year local dates and empty days are counted correctly', () => {
  const days = dailyMinutes([completed], localDay(start + 60000), 7)
  assert.equal(days.length, 7)
  assert.equal(days.at(-2).label, '12/31')
  assert.equal(days.at(-2).minutes, 0)
  assert.equal(days.at(-1).label, '1/1')
  assert.equal(days.at(-1).minutes, 1)
  assert.equal(dailyMinutes([], localDay(start), 30).length, 30)
})
