import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

// Use the app's module resolver, including import.meta.env.BASE_URL, without a network listener.
let vite, manager, pages, snapshot
const timers = new Map()
const media = []
const noop = () => {}
const node = () => ({ connect: noop, disconnect: noop })

class TestContext {
  currentTime = 0
  sampleRate = 8000
  destination = node()
  async resume() {
    this.state = 'running'
  }
  async close() {}
  createBuffer() {
    return { getChannelData: () => new Float32Array(1) }
  }
  createMediaElementSource = node
  createWaveShaper = node
  createBiquadFilter() {
    return { ...node(), frequency: {}, gain: {}, Q: {} }
  }
  createGain() {
    return {
      ...node(),
      gain: {
        value: 0,
        cancelScheduledValues: noop,
        setValueAtTime(value) {
          this.value = value
        },
        linearRampToValueAtTime(value) {
          this.value = value
        },
      },
    }
  }
}

before(async () => {
  globalThis.window = {
    AudioContext: TestContext,
    addEventListener: noop,
    removeEventListener: noop,
    setInterval: noop,
    clearInterval: noop,
    setTimeout(fn, delay) {
      timers.set(fn, delay)
      return fn
    },
    clearTimeout(fn) {
      timers.delete(fn)
    },
  }
  globalThis.document = {
    createElement() {
      const el = {
        duration: 160,
        plays: 0,
        pause: noop,
        load: noop,
        removeAttribute: noop,
        async play() {
          this.plays++
        },
      }
      media.push(el)
      return el
    },
  }
  vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  pages = (await vite.ssrLoadModule('/src/audio/audioConfig.ts')).audioPages
  manager = (await vite.ssrLoadModule('/src/audio/AudioManager.ts')).getAudioManager()
  manager.onChange((state) => {
    snapshot = state
  })
})

after(async () => {
  manager?.dispose()
  await vite?.close()
  delete globalThis.window
  delete globalThis.document
})

const mix = (rainIntensity, windIntensity = 0.4) => ({ rainIntensity, windIntensity })
const gain = (id) => manager.decks.get(id).trackGain.gain.value
const playReady = () => media.forEach((el) => el.onplaying?.())

test('三套场景使用存在的音频文件，木屋的雪量不接雨声', () => {
  for (const page of Object.values(pages)) {
    for (const track of page.tracks) assert.ok(existsSync('public' + track.src), track.src)
  }
  assert.deepEqual(
    pages['arctic-cabin'].tracks.map((t) => t.id),
    ['fireplace', 'wind'],
  )
})

test('主动播放、音量、跨场景共用录音与异常恢复', async () => {
  manager.playPage('midnight-city', mix(0))
  manager.setEnabled(true)
  assert.equal(media.length, 0)
  const context = globalThis.window.AudioContext
  globalThis.window.AudioContext = undefined
  await manager.unlock()
  assert.match(snapshot.error, /播放权限/)
  globalThis.window.AudioContext = context
  await manager.unlock()
  assert.equal(snapshot.error, '')
  assert.equal(snapshot.loading, true)
  assert.equal(snapshot.playingPage, null)
  playReady()
  assert.equal(snapshot.playingPage, 'midnight-city')
  assert.equal(gain('rain'), 0)
  const music = gain('city')
  manager.playPage('midnight-city', mix(0.5))
  const half = gain('rain')
  assert.ok(half > 0)
  manager.playPage('midnight-city', mix(1, 0))
  assert.equal(gain('rain'), 2 * half)
  assert.equal(gain('wind'), 0)
  assert.equal(gain('city'), music)
  assert.ok(media.every((el) => el.plays === 1))
  manager.playPage('midnight-city', mix(Number.NaN, 2))
  assert.deepEqual(snapshot.mix, mix(0, 1))
  manager.playPage('midnight-city', mix(1))

  manager.setMuted(true)
  manager.setMasterVolume(0.67)
  assert.equal(manager.master.gain.value, 0)
  manager.setMuted(false)
  assert.equal(manager.master.gain.value, 0.67)

  const rain = media.filter((el) => el.src.endsWith('forest-rain.mp3'))
  rain[0].onerror()
  assert.equal(snapshot.error, '')
  rain[1].onerror()
  assert.match(snapshot.error, /雨声/)
  assert.equal(snapshot.playingPage, 'midnight-city')
  manager.retry()
  assert.equal(snapshot.loading, true)
  playReady()
  assert.equal(snapshot.error, '')
  assert.ok(rain.every((el) => el.plays === 2))
  assert.ok(media.filter((el) => !rain.includes(el)).every((el) => el.plays === 1))

  manager.playPage('quiet-forest', mix(0.5))
  assert.equal(gain('city'), 0)
  assert.equal(gain('rain'), half)
  assert.ok(rain.every((el) => el.plays === 2))
  for (const [fail, delay] of timers) if (delay === 15000) fail()
  assert.match(snapshot.error, /溪流/)
  manager.playPage('arctic-cabin', mix(1))
  assert.equal(snapshot.error, '')
  assert.equal(gain('rain'), 0)
  playReady()
  assert.equal(snapshot.playingPage, 'arctic-cabin')
  manager.playPage(null)
  assert.equal(snapshot.playingPage, null)
  manager.playPage('arctic-cabin', mix(0.25))
  assert.equal(snapshot.playingPage, 'arctic-cabin')
  assert.ok(gain('fireplace') > 0)
  manager.playPage(null)
  for (const stop of [...timers.keys()]) stop()
  assert.ok(media.every((el) => el.onplaying === null))
})
