// node --test tests/scenes.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// The sources import each other without ".ts", the way Vite resolves them. Node needs it.
registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.{1,2}\/(.*\/)?[\w-]+$/.test(specifier) ? `${specifier}.ts` : specifier, context),
})
const { easeSettings, followSettings, presence } =
  await import('../src/effects/studio/atmosphere.ts')
const { dropAt } = await import('../src/effects/studio/rainfall.ts')
const city = await import('../src/effects/studio/cityRain.ts')
const cabin = await import('../src/effects/studio/cabinSnow.ts')
const forest = await import('../src/effects/studio/quietForest.ts')

const WIDTH = 1440
const HEIGHT = 900
const DT = 1 / 60
const calm = { rainIntensity: 0, windIntensity: 0, lightIntensity: 0.6 }
const storm = { rainIntensity: 1, windIntensity: 1, lightIntensity: 0.6 }

const everyItem = (layers, place) =>
  layers.flatMap((layer, l) => Array.from({ length: layer.count }, (_, i) => place(l, i)))
const scenes = [
  {
    name: 'city rain',
    start: { fall: 0, wind: 0, glass: 0, time: 0 },
    advance: city.advancePhase,
    places: (phase) =>
      everyItem(city.layers, (l, i) => dropAt(city.layers, l, i, phase, WIDTH, HEIGHT)),
    limit: 50,
  },
  {
    name: 'cabin snow',
    start: { fall: 0, wind: 0, smoke: 0, time: 0 },
    advance: cabin.advancePhase,
    places: (phase) => everyItem(cabin.layers, (l, i) => cabin.flakeAt(l, i, phase, WIDTH, HEIGHT)),
    limit: 22,
  },
  {
    name: 'forest leaves',
    start: { fall: 0, wind: 0, time: 0, leaves: 0, mist: 0, stream: 0, canopy: 0 },
    advance: forest.advancePhase,
    places: (phase) =>
      everyItem(forest.leafLayers, (l, i) => forest.leafAt(l, i, phase, WIDTH, HEIGHT)),
    limit: 20,
  },
]

for (const { name, start, advance, places, limit } of scenes) {
  test(`${name}: going from calm to storm never makes anything jump`, () => {
    const phase = { ...start }
    const current = { ...calm }
    for (let frame = 0; frame < 60 * 20; frame++) advance(phase, current, DT)
    let before = places(phase)
    let largest = 0
    for (let frame = 0; frame < 90; frame++) {
      easeSettings(current, storm, DT)
      advance(phase, current, DT)
      const after = places(phase)
      after.forEach((item, i) => {
        const dx = Math.abs(item.x - before[i].x)
        // Leaving at one edge and coming back at the other is not a jump.
        if (item.life !== before[i].life || dx > WIDTH * 0.9) return
        largest = Math.max(largest, Math.hypot(dx, item.y - before[i].y))
      })
      before = after
    }
    assert.ok(largest > 0 && largest <= limit, `moved ${largest.toFixed(0)} px in one frame`)
  })

  test(`${name}: stays spread across the width after ten minutes of wind`, () => {
    const phase = { ...start }
    for (let frame = 0; frame < 60 * 600; frame++) advance(phase, storm, DT)
    const thirds = [0, 0, 0]
    for (const { x } of places(phase))
      if (x >= 0 && x < WIDTH) thirds[Math.floor((x / WIDTH) * 3)]++
    assert.ok(Math.min(...thirds) > 0.4 * Math.max(...thirds), thirds.join(' '))
  })
}

test('a higher setting only adds items, and 0 means none', () => {
  const visible = (level) => Array.from({ length: 400 }, (_, i) => presence(i, 400, level))
  let previous = visible(0)
  assert.ok(previous.every((seen) => seen === 0))
  for (let level = 0.05; level < 1.001; level += 0.05) {
    const now = visible(level)
    now.forEach((seen, i) => assert.ok(seen >= previous[i] - 1e-9))
    previous = now
  }
  assert.ok(previous.every((seen) => seen > 0.99))
})

test('the cabin still snows at its default rainIntensity of 0', () => {
  assert.ok(cabin.snowLevel(0) > 0.2)
  assert.equal(cabin.snowLevel(1), 1)
})

test('settings start at the saved values and stay within 0 to 1', () => {
  const settings = followSettings(storm, 1.5)
  assert.deepEqual(settings.current, storm)
  assert.equal(followSettings({ ...storm, windIntensity: 4 }, 1.5).current.windIntensity, 1)
  settings.set({ rainIntensity: -3, windIntensity: 9, lightIntensity: 0.5 })
  settings.jump()
  assert.deepEqual(settings.current, { rainIntensity: 0, windIntensity: 1, lightIntensity: 0.5 })
})

test('firelight and sunbeams vary without flashing', () => {
  for (const [light, speed] of [
    [cabin.flicker, 1],
    [forest.shimmer, 2.25],
  ])
    for (let seed = 0; seed < 8; seed++)
      for (let time = 0; time < 60; time += DT) {
        const value = light(time * speed, seed)
        assert.ok(value > 0.3 && value < 1.3)
        assert.ok(Math.abs(light((time + DT) * speed, seed) - value) < 0.05)
      }
})

test('the stream never shows where its loop starts over', () => {
  for (let stream = 0; stream < 3; stream += 0.001) {
    const copies = forest.currents(stream, 0.37)
    assert.ok(Math.abs(copies[0].weight + copies[1].weight - 1) < 1e-9)
    forest.currents(stream + 0.001, 0.37).forEach((next, i) => {
      if (Math.abs(next.along - copies[i].along) > 0.1)
        assert.ok(next.weight < 0.01 && copies[i].weight < 0.01)
    })
  }
})
