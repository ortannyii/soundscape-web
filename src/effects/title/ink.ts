import { titleGlyphs } from '../../data/titleGlyphs'
import { clamp, makeCanvas, smooth } from '../studio/atmosphere'
import type { TitleLayout, TitlePart } from './layouts'
import type { TitlePalette } from './palettes'

/** Room around a title for its glow, in em. */
const MARGIN = 0.55
/** Seconds for fresh ink to cool. */
const COOLING = 1.25
/** How much of the glow stays once the ink is cold. */
const EMBER = 0.13
const GLOW_SCALE = 1 / 8

interface Stroke {
  readonly outline: Path2D
  /** The pen's line with a short run-up and run-out, so that the ends fill like the middle. */
  readonly line: Path2D
  readonly run: number
  readonly points: readonly number[]
  /** Distance from the start to every point. */
  readonly marks: readonly number[]
  readonly length: number
  readonly reach: number
}

interface Point {
  readonly x: number
  readonly y: number
}

interface Written {
  readonly part: TitlePart
  readonly strokes: readonly Stroke[]
  /** Start and end of each stroke, in seconds. */
  readonly beats: Float32Array
  readonly heat: Float32Array
  done: number
}

export interface Pen {
  x: number
  y: number
  /** `down` while a stroke is being drawn, `up` on the way to the next one. */
  state: 'waiting' | 'down' | 'up' | 'done'
}

const prepared = new Map<string, readonly Stroke[]>()

function prepareStrokes(text: string): readonly Stroke[] {
  const known = prepared.get(text)
  if (known) return known
  const strokes = (titleGlyphs[text]?.strokes ?? []).map(([outline, points, reach]): Stroke => {
    const marks = [0]
    for (let i = 2; i < points.length; i += 2)
      marks.push(
        marks[marks.length - 1] +
          Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]),
      )
    const run = reach * 0.6
    const beyond = (at: number, from: number) => {
      const dx = points[at] - points[from]
      const dy = points[at + 1] - points[from + 1]
      const k = run / (Math.hypot(dx, dy) || 1)
      return [points[at] + dx * k, points[at + 1] + dy * k] as const
    }
    const last = points.length - 2
    const line = new Path2D()
    line.moveTo(...beyond(0, 2))
    for (let i = 0; i <= last; i += 2) line.lineTo(points[i], points[i + 1])
    line.lineTo(...beyond(last, last - 2))
    const length = marks[marks.length - 1]
    return { outline: new Path2D(outline), line, run, points, marks, length, reach }
  })
  prepared.set(text, strokes)
  return strokes
}

/** A point on the pen's line, `progress` of the way through the stroke. */
function pointOn(stroke: Stroke, progress: number): readonly [number, number] {
  const { points, marks, length, run } = stroke
  const at = Math.min(length, Math.max(0, progress * (length + run * 2) - run))
  let i = 1
  while (i < marks.length - 1 && marks[i] < at) i++
  const t = (at - marks[i - 1]) / (marks[i] - marks[i - 1] || 1)
  const a = i * 2 - 2
  return [
    points[a] + (points[a + 2] - points[a]) * t,
    points[a + 1] + (points[a + 3] - points[a + 1]) * t,
  ]
}

function distanceTo({ points }: Stroke, x: number, y: number): number {
  let nearest = Infinity
  for (let i = 2; i < points.length; i += 2) {
    const dx = points[i] - points[i - 2]
    const dy = points[i + 1] - points[i - 1]
    const along = ((x - points[i - 2]) * dx + (y - points[i - 1]) * dy) / (dx * dx + dy * dy || 1)
    const t = clamp(along)
    nearest = Math.min(nearest, Math.hypot(points[i - 2] + dx * t - x, points[i - 1] + dy * t - y))
  }
  return nearest
}

/** Hands start and end a stroke slowly. */
const handSpeed = (t: number) => t + (smooth(clamp(t)) - t) * 0.8

export function canWrite(layout: TitleLayout): boolean {
  return layout.parts.every(({ text }) => text in titleGlyphs)
}

export type TitleInk = ReturnType<typeof createTitleInk>

/**
 * Draws one title on `canvas`, which lies over the title's box and reaches `margin` past it.
 * Points going in and out are in px from the corner of that box.
 */
export function createTitleInk(
  canvas: HTMLCanvasElement,
  layout: TitleLayout,
  palette: TitlePalette,
) {
  const context = canvas.getContext('2d')
  // Finished strokes are kept here, so a frame only draws the ones being written.
  const sheet = makeCanvas(1, 1)
  const near = makeCanvas(1, 1)
  const far = makeCanvas(1, 1)
  const written: Written[] = layout.parts.map((part) => {
    const strokes = prepareStrokes(part.text)
    return {
      part,
      strokes,
      beats: new Float32Array(strokes.length * 2),
      heat: new Float32Array(strokes.length),
      done: 0,
    }
  })
  let em = 0
  let scale = 1
  let clock = 0
  let visible = false
  let traced: { part: number; stroke: number; progress: number } | undefined

  function place(target: CanvasRenderingContext2D, { part }: Written, zoom: number) {
    const k = (part.size * em * zoom) / 1000
    target.setTransform(k, 0, 0, k, (part.x + MARGIN) * em * zoom, (part.y + MARGIN) * em * zoom)
  }

  function inkOf(target: CanvasRenderingContext2D, { part }: Written) {
    if (part.word) return `rgb(${palette.word})`
    const fill = target.createLinearGradient(0, 180, 0, 1060)
    fill.addColorStop(0, `rgb(${palette.ink[0]})`)
    fill.addColorStop(1, `rgb(${palette.ink[1]})`)
    return fill
  }

  function drawPartly(target: CanvasRenderingContext2D, stroke: Stroke, progress: number) {
    const whole = stroke.length + stroke.run * 2
    target.save()
    target.clip(stroke.outline)
    target.lineWidth = stroke.reach * 2
    target.setLineDash([whole * progress, whole * 2])
    target.stroke(stroke.line)
    target.restore()
  }

  function keep(item: Written, index: number) {
    place(sheet.context, item, scale)
    sheet.context.fillStyle = inkOf(sheet.context, item)
    sheet.context.fill(item.strokes[index].outline)
  }

  function underway(item: Written): number {
    const { beats, done } = item
    if (done >= item.strokes.length || clock < beats[done * 2]) return -1
    return handSpeed((clock - beats[done * 2]) / (beats[done * 2 + 1] - beats[done * 2]))
  }

  function draw() {
    if (!context || !em) return
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    if (!visible) return
    context.drawImage(sheet.canvas, 0, 0)

    const glow = near.context
    glow.setTransform(1, 0, 0, 1, 0, 0)
    glow.clearRect(0, 0, near.canvas.width, near.canvas.height)
    glow.fillStyle = glow.strokeStyle = `rgb(${palette.glow})`
    context.fillStyle = context.strokeStyle = `rgb(${palette.hot})`
    written.forEach((item, n) => {
      place(context, item, scale)
      place(glow, item, scale * GLOW_SCALE)
      for (let i = 0; i < item.done; i++) {
        const heat = item.heat[i]
        glow.globalAlpha = EMBER + (1 - EMBER) * heat
        glow.fill(item.strokes[i].outline)
        if (heat <= 0) continue
        context.globalAlpha = heat
        context.fill(item.strokes[i].outline)
      }
      const progress = underway(item)
      const drawing = progress < 0 ? undefined : { stroke: item.done, progress }
      const pass = traced?.part === n ? traced : undefined
      context.globalAlpha = glow.globalAlpha = 1
      for (const active of [drawing, pass]) {
        if (!active) continue
        drawPartly(context, item.strokes[active.stroke], active.progress)
        drawPartly(glow, item.strokes[active.stroke], active.progress)
      }
    })

    // Two sizes of the same small picture, enlarged: a tight glow and a wide one.
    far.context.clearRect(0, 0, far.canvas.width, far.canvas.height)
    far.context.drawImage(near.canvas, 0, 0, far.canvas.width, far.canvas.height)
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'destination-over'
    context.globalAlpha = 0.85
    context.drawImage(near.canvas, 0, 0, canvas.width, canvas.height)
    context.drawImage(far.canvas, 0, 0, canvas.width, canvas.height)
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
  }

  function empty() {
    clock = 0
    traced = undefined
    for (const item of written) {
      item.done = 0
      item.heat.fill(0)
    }
    sheet.context.setTransform(1, 0, 0, 1, 0, 0)
    sheet.context.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height)
  }

  return {
    canvas,
    /** The finished strokes alone, for light and dust to follow. */
    sheet: sheet.canvas,
    parts: written.length,
    get margin() {
      return MARGIN * em
    },
    get scale() {
      return scale
    },
    get em() {
      return em
    },

    resize(size: number, sharpness: number) {
      const width = (layout.width + MARGIN * 2) * size
      const height = (layout.height + MARGIN * 2) * size
      em = size
      scale = Math.min(sharpness, Math.sqrt(2_400_000 / (width * height)))
      canvas.width = sheet.canvas.width = Math.ceil(width * scale)
      canvas.height = sheet.canvas.height = Math.ceil(height * scale)
      near.canvas.width = Math.ceil(canvas.width * GLOW_SCALE)
      near.canvas.height = Math.ceil(canvas.height * GLOW_SCALE)
      far.canvas.width = Math.ceil(near.canvas.width / 2.5)
      far.canvas.height = Math.ceil(near.canvas.height / 2.5)
      for (const item of written) for (let i = 0; i < item.done; i++) keep(item, i)
      draw()
    },

    /**
     * Starts writing after `delay` seconds. Every part has a pen of its own; they set off one
     * after another. Returns when each pen touches down.
     */
    begin(delay: number): number[] {
      empty()
      visible = true
      let characters = 0
      let words = 0
      const starts = written.map((item) => {
        const { part, strokes, beats } = item
        const start = delay + (part.word ? 0.6 + words++ * 0.34 : characters++ * 0.24)
        // Long strokes and long ways between them take longer, and no hand is quite even.
        let at = 0
        strokes.forEach((stroke, i) => {
          if (i) {
            const { points } = strokes[i - 1]
            const [x, y] = points.slice(-2)
            at += 34 + 0.32 * Math.hypot(stroke.points[0] - x, stroke.points[1] - y)
          }
          beats[i * 2] = at
          at += (90 + stroke.length) * (0.84 + 0.32 * Math.random())
          beats[i * 2 + 1] = at
        })
        const seconds = part.word ? 0.42 + 0.042 * strokes.length : Math.min(1.55, 0.6 + at / 7200)
        for (let i = 0; i < beats.length; i++) beats[i] = start + (beats[i] / at) * seconds
        return start
      })
      draw()
      return starts
    },

    /** Shows the whole title at once. */
    complete() {
      empty()
      visible = true
      for (const item of written) {
        item.done = item.strokes.length
        for (let i = 0; i < item.done; i++) keep(item, i)
      }
      draw()
    },

    clear() {
      empty()
      visible = false
      draw()
    },

    /** Moves the writing on and draws it. False when that changed nothing. */
    step(dt: number): boolean {
      clock += dt
      let changing = traced !== undefined
      for (const item of written) {
        const { beats, heat, strokes } = item
        for (let i = 0; i < item.done; i++)
          if (heat[i] > 0) {
            heat[i] = Math.max(0, heat[i] - dt / COOLING)
            changing = true
          }
        while (item.done < strokes.length && clock >= beats[item.done * 2 + 1]) {
          keep(item, item.done)
          heat[item.done] = 1
          item.done++
          changing = true
        }
        if (underway(item) >= 0) changing = true
      }
      if (changing) draw()
      return changing
    },

    /** Where the pen of part `index` is now. */
    pen(index: number, out: Pen): Pen {
      const item = written[index]
      const { part, strokes, beats, done } = item
      const k = (part.size * em) / 1000
      let x: number
      let y: number
      if (done >= strokes.length) {
        ;[x, y] = pointOn(strokes[strokes.length - 1], 1)
        out.state = 'done'
      } else {
        const progress = underway(item)
        ;[x, y] = pointOn(strokes[done], Math.max(0, progress))
        out.state = progress >= 0 ? 'down' : done ? 'up' : 'waiting'
        if (out.state === 'up') {
          // Lifted, the pen swings over to the next stroke instead of cutting straight across.
          const from = pointOn(strokes[done - 1], 1)
          const left = beats[done * 2 - 1]
          const t = smooth(clamp((clock - left) / (beats[done * 2] - left)))
          y = from[1] + (y - from[1]) * t - 70 * Math.sin(Math.PI * t)
          x = from[0] + (x - from[0]) * t
        }
      }
      out.x = part.x * em + x * k
      out.y = part.y * em + y * k
      return out
    },

    /** The start of a part's first stroke. */
    startOf(index: number): readonly [number, number] {
      const { part, strokes } = written[index]
      const k = (part.size * em) / 1000
      return [part.x * em + strokes[0].points[0] * k, part.y * em + strokes[0].points[1] * k]
    },

    strokesIn: (index: number) => written[index].strokes.length,
    lengthOf: (index: number, stroke: number) =>
      (written[index].strokes[stroke].length * written[index].part.size * em) / 1000,

    /** Warms up a finished stroke again as a light passes along it, and tells where that is. */
    trace(index: number, stroke: number, progress: number): readonly [number, number] {
      const { part, strokes, heat } = written[index]
      const k = (part.size * em) / 1000
      if (progress < 1) traced = { part: index, stroke, progress: handSpeed(progress) }
      else {
        traced = undefined
        heat[stroke] = 1
      }
      const [x, y] = pointOn(strokes[stroke], handSpeed(clamp(progress)))
      return [part.x * em + x * k, part.y * em + y * k]
    },

    release() {
      traced = undefined
    },

    /** Makes the finished strokes within `radius` px of a point glow again. */
    warm(x: number, y: number, radius: number, warmth: number) {
      for (const { part, strokes, heat, done } of written) {
        const k = (part.size * em) / 1000
        const px = (x - part.x * em) / k
        const py = (y - part.y * em) / k
        for (let i = 0; i < done; i++)
          if (heat[i] < warmth && distanceTo(strokes[i], px, py) < radius / k) heat[i] = warmth
      }
    },

    /** Points spread evenly over the ink, about `step` px apart, in clusters of up to four. */
    grains(step: number): Point[][] {
      const width = Math.max(1, Math.round(((layout.width + MARGIN * 2) * em) / step))
      const height = Math.max(1, Math.round(((layout.height + MARGIN * 2) * em) / step))
      const small = document.createElement('canvas')
      small.width = width
      small.height = height
      const reading = small.getContext('2d', { willReadFrequently: true })
      if (!reading || !em) return []
      // Drawn again, one pixel for a grain: reading the large canvas back would hold up the page.
      for (const item of written) {
        place(reading, item, 1 / step)
        for (let i = 0; i < item.done; i++) reading.fill(item.strokes[i].outline)
        const progress = underway(item)
        if (progress >= 0) drawPartly(reading, item.strokes[item.done], progress)
      }
      const { data } = reading.getImageData(0, 0, width, height)
      const clusters: Point[][] = []
      for (let i = 0; i < width * height; i++) {
        if (data[i * 4 + 3] < 70) continue
        const column = i % width
        const row = Math.floor(i / width)
        const x = (column + Math.random()) * step - MARGIN * em
        const y = (row + Math.random()) * step - MARGIN * em
        // Neighbours, two by two, belong together.
        ;(clusters[(row >> 1) * width + (column >> 1)] ??= []).push({ x, y })
      }
      return clusters.filter(Boolean)
    },

    /** Takes ink away around the points where grains have just left. */
    lift(points: readonly Point[], radius: number) {
      if (!context) return
      context.setTransform(scale, 0, 0, scale, MARGIN * em * scale, MARGIN * em * scale)
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = 'rgba(0, 0, 0, 0.88)'
      context.beginPath()
      for (const { x, y } of points) {
        context.moveTo(x + radius, y)
        context.arc(x, y, radius, 0, Math.PI * 2)
      }
      context.fill()
      context.globalCompositeOperation = 'source-over'
    },

    /** Lets what is left of a title that is breaking up fade away. */
    fade(amount: number) {
      if (!context) return
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = `rgba(0, 0, 0, ${amount})`
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.globalCompositeOperation = 'source-over'
    },
  }
}
