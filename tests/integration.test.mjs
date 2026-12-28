import assert from 'node:assert/strict'
import { after, before, beforeEach, afterEach, test } from 'node:test'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { createServer } from 'vite'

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
    ['scene', 'works', 'focus', 'audio'].map((name) =>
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
