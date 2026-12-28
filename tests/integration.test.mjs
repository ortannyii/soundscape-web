import assert from 'node:assert/strict'
import { after, before, beforeEach, afterEach, test } from 'node:test'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { createServer } from 'vite'
import { periodLabel, readSettings, validSettings } from '../src/data/settings.ts'

// Exercise the real stores across a refresh, without creating a browser or unlocking sound.
let vite, pinia, stores, manager
const storage = new Map()
const localStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

before(async () => {
  vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  const modules = await Promise.all(
    ['scene', 'works', 'focus', 'audio', 'favorites'].map((name) =>
      vite.ssrLoadModule('/src/stores/' + name + '.ts'),
    ),
  )
  stores = Object.assign({}, ...modules)
  globalThis.window = Object.assign(new globalThis.EventTarget(), {
    setTimeout() {},
    clearTimeout() {},
  })
  globalThis.document = new globalThis.EventTarget()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  })
  manager = (await vite.ssrLoadModule('/src/audio/AudioManager.ts')).getAudioManager()
})

beforeEach(() => {
  storage.clear()
  pinia = setActivePinia(createPinia())
})
afterEach(() => disposePinia(pinia))
after(async () => {
  manager?.dispose()
  await vite?.close()
  delete globalThis.window
  delete globalThis.document
  if (localStorageDescriptor)
    Object.defineProperty(globalThis, 'localStorage', localStorageDescriptor)
  else delete globalThis.localStorage
})

test('专注使用调节后的参数，刷新和切换工作台不覆盖已保存作品或正在计时的场景', () => {
  const scenes = stores.useSceneStore(pinia)
  const works = stores.useWorksStore(pinia)
  const focus = stores.useFocusStore(pinia)
  scenes.selectScene('quiet-forest')
  scenes.setSetting('rainIntensity', 0.4)
  scenes.setSetting('windIntensity', 0.7)
  const work = works.createWork({
    sceneId: scenes.currentSceneId,
    name: '林间自习',
    settings: scenes.settings,
  })
  scenes.loadWork(work.id, work.settings)
  scenes.setSetting('windIntensity', 0.9)
  const draft = { ...scenes.settings }
  assert.ok(
    focus.prepare({
      sceneId: scenes.currentSceneId,
      workId: scenes.activeWorkId,
      workName: work.name,
      settings: scenes.settings,
      minutes: 1,
    }),
  )
  focus.start()
  focus.pause()
  const timerId = focus.timer.id
  scenes.setSetting('windIntensity', 0)
  scenes.selectScene('midnight-city')
  assert.equal(scenes.activeWorkId, null)
  assert.equal(focus.prepare({ sceneId: scenes.currentSceneId, minutes: 25 }), false)
  assert.equal(focus.timer.id, timerId)

  disposePinia(pinia)
  pinia = setActivePinia(createPinia())
  const restored = stores.useFocusStore(pinia)
  assert.equal(stores.useSceneStore(pinia).currentSceneId, 'midnight-city')
  assert.equal(restored.scene.id, 'quiet-forest')
  assert.equal(restored.selection.workId, work.id)
  assert.equal(restored.selection.workName, '林间自习')
  assert.deepEqual(restored.selection.settings, draft)
  assert.equal(stores.useWorksStore(pinia).getWork(work.id).settings.windIntensity, 0.7)
  const audio = stores.useAudioStore(pinia)
  audio.initialize()
  audio.setPage(restored.scene.id, restored.selection.settings)
  assert.equal(audio.pageId, 'quiet-forest')
  assert.deepEqual(audio.mix, { rainIntensity: 0.4, windIntensity: 0.9 })
  assert.equal(audio.active, false)
  restored.reset(timerId)
  assert.equal(restored.timer, null)
  assert.equal(restored.records.length, 0)
})

test('手动重选木屋取消作品关联，降雪参数不触发雨声音轨', () => {
  const focus = stores.useFocusStore(pinia)
  focus.prepare({ sceneId: 'quiet-forest', workId: 'saved', workName: '林间自习', minutes: 10 })
  focus.prepare({ sceneId: 'arctic-cabin', minutes: focus.minutes })
  assert.equal(focus.selection.workId, undefined)
  assert.equal(focus.selection.workName, undefined)
  assert.deepEqual(focus.selection.settings, focus.scene.defaultSettings)
  const audio = stores.useAudioStore(pinia)
  audio.initialize()
  audio.setPage(focus.scene.id, { ...focus.selection.settings, rainIntensity: 1 })
  assert.deepEqual(
    audio.pageConfig.tracks.map((track) => track.id),
    ['fireplace', 'wind'],
  )
})

test('原版参数无须迁移，时段可随作品、专注快照及刷新恢复，切回原画会移除色调', () => {
  const scenes = stores.useSceneStore(pinia)
  const works = stores.useWorksStore(pinia)
  const focus = stores.useFocusStore(pinia)
  scenes.selectScene('quiet-forest')
  const base = { ...scenes.settings }
  assert.equal(periodLabel('quiet-forest', base), '晨曦')
  assert.equal(periodLabel('arctic-cabin', base), '深夜')
  assert.equal(validSettings(base), true)
  assert.equal(validSettings({ ...base, period: 'noon' }), false)
  assert.deepEqual(readSettings({ ...base, period: 'noon' }), base)
  scenes.setPeriod('dusk')
  const work = works.createWork({
    sceneId: scenes.currentSceneId,
    name: '暮色听雨',
    settings: scenes.settings,
  })
  assert.ok(work)
  assert.equal(work.settings.period, 'dusk')
  focus.prepare({
    sceneId: work.sceneId,
    settings: scenes.settings,
    workId: work.id,
    workName: work.name,
    minutes: 5,
  })
  focus.start()
  focus.pause()
  scenes.setPeriod('dawn')
  assert.deepEqual(scenes.settings, base)
  assert.equal(focus.timer.settings.period, 'dusk')
  disposePinia(pinia)
  pinia = setActivePinia(createPinia())
  const restored = stores.useFocusStore(pinia)
  assert.equal(restored.selection.settings.period, 'dusk')
  assert.equal(stores.useWorksStore(pinia).getWork(work.id).settings.period, 'dusk')
  restored.reset(restored.timer.id)
})

test('两个标签页先后增加、修改和删除作品时不会回写旧列表，收藏也会同步', () => {
  const other = createPinia()
  try {
    const first = stores.useWorksStore(pinia)
    const second = stores.useWorksStore(other)
    const a = stores.useFavoritesStore(pinia)
    const b = stores.useFavoritesStore(other)
    const input = {
      sceneId: 'midnight-city',
      name: '初稿',
      settings: { rainIntensity: 0.1, windIntensity: 0.2, lightIntensity: 0.3 },
    }
    const original = first.createWork(input)
    const copy = second.createWork({
      ...input,
      name: '副本',
      settings: { ...input.settings, period: 'dawn' },
    })
    assert.equal(second.count, 2)
    first.updateWork(original.id, { name: '定稿' })
    second.refresh()
    assert.equal(second.getWork(original.id).name, '定稿')
    assert.equal(first.getWork(copy.id).settings.period, 'dawn')
    second.removeWork(original.id)
    assert.equal(first.updateWork(original.id, { name: '过时' }), null)
    assert.equal(first.count, 1)
    assert.equal(first.getWork(copy.id).name, '副本')
    a.toggle('quiet-forest')
    b.toggle('arctic-cabin')
    a.refresh()
    assert.deepEqual(a.ids, ['quiet-forest', 'arctic-cabin'])
    a.toggle('quiet-forest')
    b.refresh()
    assert.deepEqual(b.ids, ['arctic-cabin'])
  } finally {
    disposePinia(other)
    setActivePinia(pinia)
  }
})

test('草稿按场景和作品分开保存，清除、损坏或禁用临时存储都不影响原始作品', async () => {
  const { readDraft, writeDraft } = await vite.ssrLoadModule('/src/works/drafts.ts')
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  const tab = new Map()
  const settings = { rainIntensity: 0.3, windIntensity: 0.4, lightIntensity: 0.5, period: 'dusk' }
  try {
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      value: {
        getItem: (k) => tab.get(k) ?? null,
        removeItem: (k) => tab.delete(k),
        setItem: (k, v) => tab.set(k, v),
      },
    })
    assert.ok(writeDraft('quiet-forest', null, settings))
    assert.ok(writeDraft('quiet-forest', 'one', { ...settings, period: 'night' }))
    assert.equal(readDraft('quiet-forest', 'two'), null)
    assert.equal(readDraft('arctic-cabin', null), null)
    assert.deepEqual(readDraft('quiet-forest', null), settings)
    assert.equal(readDraft('quiet-forest', 'one').period, 'night')
    writeDraft('quiet-forest', 'one', null)
    assert.equal(tab.size, 1)
    tab.set([...tab.keys()][0], 'bad json')
    assert.equal(readDraft('quiet-forest', null), null)
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw Error('unavailable')
      },
    })
    assert.equal(readDraft('quiet-forest', null), null)
    assert.equal(writeDraft('quiet-forest', null, settings), false)
    assert.equal(storage.size, 0)
  } finally {
    if (saved) Object.defineProperty(globalThis, 'sessionStorage', saved)
    else delete globalThis.sessionStorage
  }
})

test('待开始的专注在刷新后保留作品参数，即使其他标签页浏览了别的场景', () => {
  const focus = stores.useFocusStore(pinia)
  const settings = { rainIntensity: 0.45, windIntensity: 0.6, lightIntensity: 0.55, period: 'dusk' }
  assert.ok(
    focus.prepare({
      sceneId: 'quiet-forest',
      settings,
      workId: 'demo',
      workName: '暮色自习',
      minutes: 10,
    }),
  )
  stores.useSceneStore(pinia).selectScene('arctic-cabin')
  disposePinia(pinia)
  pinia = setActivePinia(createPinia())
  const restored = stores.useFocusStore(pinia)
  assert.equal(stores.useSceneStore(pinia).currentSceneId, 'arctic-cabin')
  assert.equal(restored.scene.id, 'quiet-forest')
  assert.equal(restored.selection.workId, 'demo')
  assert.deepEqual(restored.selection.settings, settings)
  restored.start()
  assert.deepEqual(restored.timer.settings, settings)
  restored.reset(restored.timer.id)
})
