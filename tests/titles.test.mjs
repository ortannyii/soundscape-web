// node --test tests/titles.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// Vite resolves imports without ".ts" and fills in the base address. Node needs both done for it.
registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.{1,2}\/(.*\/)?[\w-]+$/.test(specifier) ? `${specifier}.ts` : specifier, context),
  load(url, context, next) {
    const loaded = next(url, context)
    if (!url.endsWith('/scenes.ts')) return loaded
    return { ...loaded, source: String(loaded.source).replace('import.meta.env.BASE_URL', "'/'") }
  },
})
const { scenes } = await import('../src/data/scenes.ts')
const { titleGlyphs } = await import('../src/data/titleGlyphs.ts')
const { canWrite } = await import('../src/effects/title/ink.ts')
const { layoutTitle } = await import('../src/effects/title/layouts.ts')
const { titlePalettes } = await import('../src/effects/title/palettes.ts')

const layouts = scenes.flatMap((scene) =>
  [false, true].map((upright) => ({ scene, upright, layout: layoutTitle(scene, upright) })),
)

/** The space a part takes up. Capitals reach about 0.7 of their size above the baseline. */
const boxOf = ({ text, word, x, y, size }) =>
  word
    ? [x, y - 0.66 * size, x + (titleGlyphs[text].width / 1000) * size, y]
    : [x + 0.04, y + 0.04, x + size - 0.04, y + size - 0.04]

test('every scene can have its title written, on wide and on upright screens', () => {
  for (const { scene, layout } of layouts) {
    assert.ok(canWrite(layout), `${scene.title}: run tools/build_title_type.py`)
    assert.ok(titlePalettes[scene.visualConfig.effect], `${scene.title} has no colours`)
  }
})

test('a title holds both names, in reading order', () => {
  for (const { scene, layout } of layouts) {
    const text = (word) => layout.parts.filter((part) => part.word === word).map((p) => p.text)
    assert.equal(text(false).join(''), scene.title)
    assert.equal(text(true).join(' '), scene.englishTitle)
  }
})

test('the parts of a title stay in its box and clear of each other', () => {
  for (const { scene, upright, layout } of layouts) {
    const where = `${scene.title}, ${upright ? 'upright' : 'wide'}`
    const boxes = layout.parts.map(boxOf)
    for (const [i, [left, top, right, bottom]] of boxes.entries()) {
      const { text } = layout.parts[i]
      assert.ok(left >= 0 && top >= 0, `${text} starts outside its box (${where})`)
      assert.ok(right <= layout.width + 0.04, `${text} is too far right (${where})`)
      assert.ok(bottom <= layout.height, `${text} is too low (${where})`)
      for (const [j, other] of boxes.entries())
        if (j > i)
          assert.ok(
            right <= other[0] || other[2] <= left || bottom <= other[1] || other[3] <= top,
            `${text} runs into ${layout.parts[j].text} (${where})`,
          )
    }
  }
})

test('a scene without an arrangement of its own still gets a whole title', () => {
  const { parts, width } = layoutTitle({ ...scenes[0], id: 'new-scene' }, false)
  assert.equal(parts.length, 6)
  assert.ok(parts.every(({ x }) => x < width))
})

test('every stroke has an outline, a line for the pen, and ink that reaches it', () => {
  for (const [text, { width, strokes }] of Object.entries(titleGlyphs)) {
    // Words are measured from their baseline, characters from the top of their square.
    const [top, bottom] = /[a-z]/i.test(text) ? [-800, 320] : [0, 1000]
    for (const [i, [outline, pen, reach]] of strokes.entries()) {
      const name = `${text}, stroke ${i + 1}`
      assert.match(outline, /^M[-\d. LQCMZ]+Z$/, name)
      assert.ok(pen.length >= 4 && pen.length % 2 === 0, name)
      assert.ok(reach > 0 && reach < 300, name)
      assert.ok(
        pen.every((v, at) => (at % 2 ? v >= top && v <= bottom : v > -60 && v < width + 60)),
        `${name} leaves its place`,
      )
    }
  }
})
