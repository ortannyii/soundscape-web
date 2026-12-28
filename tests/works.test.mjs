// node --test tests/works.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WORK_NAME_LIMIT,
  cleanWorkName,
  copySettings,
  formatTimestamp,
  parseWorks,
  selectWorks,
  validSettings,
  workNameError,
} from '../src/works/works.ts'

const resolveScene = (id) => {
  if (id === 'polar-cabin' || id === 'arctic-cabin') return 'arctic-cabin'
  if (id === 'midnight-city' || id === 'quiet-forest') return id
  return undefined
}

const settings = (rain, wind, light) => ({
  rainIntensity: rain,
  windIntensity: wind,
  lightIntensity: light,
})

const stored = (id, name, sceneId, overrides = {}) => ({
  id,
  name,
  sceneId,
  settings: settings(0.5, 0.25, 0.6),
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...overrides,
})

test('work names are trimmed, spaces collapsed and limited to 30 characters', () => {
  assert.equal(cleanWorkName('  雨夜\t 窗边  '), '雨夜 窗边')
  assert.equal(workNameError('   '), '请填写作品名称')
  assert.equal(workNameError(''), '请填写作品名称')
  assert.equal(workNameError('雨'.repeat(WORK_NAME_LIMIT)), null)
  assert.equal(
    workNameError('雨'.repeat(WORK_NAME_LIMIT + 1)),
    `作品名称不能超过 ${WORK_NAME_LIMIT} 个字`,
  )
  assert.equal(workNameError(`  ${'雨'.repeat(WORK_NAME_LIMIT)}  `), null)
})

test('settings are three finite values inside the normalized range', () => {
  assert.equal(validSettings(settings(0, 0.5, 1)), true)
  assert.equal(validSettings(settings(-0.01, 0.5, 0.5)), false)
  assert.equal(validSettings(settings(0.5, 1.01, 0.5)), false)
  assert.equal(validSettings(settings(0.5, Number.NaN, 0.5)), false)
  assert.equal(validSettings({ rainIntensity: 0.5, windIntensity: 0.5 }), false)
  assert.equal(validSettings(null), false)

  const source = settings(0.65, 0.25, 0.35)
  const copy = copySettings(source)
  source.rainIntensity = 1
  assert.equal(copy.rainIntensity, 0.65)
  assert.notEqual(copy, source)
})

test('unreadable storage gives an empty library instead of throwing', () => {
  assert.deepEqual(parseWorks(null, resolveScene), [])
  assert.deepEqual(parseWorks('{oops', resolveScene), [])
  assert.deepEqual(parseWorks('{"works": []}', resolveScene), [])
})

test('stored records are cleaned, clamped, normalised and deduplicated', () => {
  const raw = JSON.stringify([
    stored('a', '  雨夜  窗边 ', 'midnight-city', {
      settings: settings(1.4, -0.2, 0.5),
      createdAt: 100,
      updatedAt: 300,
    }),
    stored('a', '重复编号', 'midnight-city'),
    stored('b', '炉火', 'polar-cabin', { updatedAt: undefined }),
    stored('c', '   ', 'midnight-city'),
    stored('d', '未知场景', 'mars'),
    stored('e', '缺参数', 'quiet-forest', { settings: { rainIntensity: 0.2 } }),
    stored('f', '无时间', 'quiet-forest', { createdAt: undefined, updatedAt: undefined }),
    stored('g', '雨'.repeat(WORK_NAME_LIMIT + 5), 'quiet-forest'),
    stored('h', '时间倒挂', 'quiet-forest', { createdAt: 500, updatedAt: 100 }),
  ])

  const works = parseWorks(raw, resolveScene)
  assert.deepEqual(
    works.map((work) => work.id),
    ['a', 'b', 'g', 'h'],
  )
  assert.equal(works[0].name, '雨夜 窗边')
  assert.deepEqual(works[0].settings, settings(1, 0, 0.5))
  assert.equal(works[1].sceneId, 'arctic-cabin')
  assert.equal(works[1].createdAt, 1_700_000_000_000)
  assert.equal(works[1].updatedAt, 1_700_000_000_000)
  assert.equal(works[2].name.length, WORK_NAME_LIMIT)
  assert.equal(works[3].updatedAt, 500)
})

test('the collection filters, searches and sorts without touching its input', () => {
  const works = [
    {
      id: '1',
      name: '雨夜窗边',
      sceneId: 'midnight-city',
      settings: settings(0.5, 0.5, 0.5),
      createdAt: 300,
      updatedAt: 400,
    },
    {
      id: '2',
      name: '炉火与雪',
      sceneId: 'arctic-cabin',
      settings: settings(0.5, 0.5, 0.5),
      createdAt: 200,
      updatedAt: 500,
    },
    {
      id: '3',
      name: '林间清晨',
      sceneId: 'quiet-forest',
      settings: settings(0.5, 0.5, 0.5),
      createdAt: 100,
      updatedAt: 300,
    },
    {
      id: '4',
      name: 'Rain Notes',
      sceneId: 'midnight-city',
      settings: settings(0.5, 0.5, 0.5),
      createdAt: 400,
      updatedAt: 450,
    },
  ]
  const original = works.map((work) => work.id)

  assert.deepEqual(
    selectWorks(works).map((work) => work.id),
    ['2', '4', '1', '3'],
  )
  assert.deepEqual(
    selectWorks(works, { sort: 'created' }).map((work) => work.id),
    ['4', '1', '2', '3'],
  )
  assert.deepEqual(
    selectWorks(works, { sort: 'name' }).map((work) => work.id),
    ['3', '2', '1', '4'],
  )
  assert.deepEqual(
    selectWorks(works, { query: '  RAIN ' }).map((work) => work.id),
    ['4'],
  )
  assert.deepEqual(
    selectWorks(works, { query: '炉火' }).map((work) => work.id),
    ['2'],
  )
  assert.deepEqual(
    selectWorks(works, { sceneId: 'midnight-city' }).map((work) => work.id),
    ['4', '1'],
  )
  assert.deepEqual(
    selectWorks(works, { sceneId: 'midnight-city', query: '雨夜' }).map((work) => work.id),
    ['1'],
  )
  assert.deepEqual(selectWorks(works, { sceneId: 'arctic-cabin', query: '雨' }), [])
  assert.deepEqual(
    works.map((work) => work.id),
    original,
  )
})

test('timestamps are shown as local date and time', () => {
  assert.equal(formatTimestamp(new Date(2026, 11, 23, 23, 5, 30).getTime()), '2026-12-23 23:05')
  assert.equal(formatTimestamp(new Date(2027, 0, 2, 8, 7, 0).getTime()), '2027-01-02 08:07')
})
