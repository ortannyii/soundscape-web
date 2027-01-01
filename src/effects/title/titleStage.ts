/*
  Scene titles are written by light.

  `TitleInk` (ink.ts) draws the brush strokes of one title in writing order. This stage holds the
  titles of a page and draws everything that glows and flies, on one canvas above them:

  - the pens, one for each character or word, and the sparks they throw;
  - the dust a title breaks into. Part of it gathers again as the pens that write the next one;
  - the companion, a small light that stays with a finished title. It wanders over the strokes,
    goes over one of them again now and then, and comes along when the pointer passes.

  With prefers-reduced-motion the titles are simply there.
*/

import type { InjectionKey } from 'vue'
import { areaScale, clamp, makeCanvas, smooth } from '../studio/atmosphere'
import type { Pen, TitleInk } from './ink'
import type { TitlePalette } from './palettes'

interface Title {
  /** The element of the title's box; its font size is the size of the title. */
  readonly root: HTMLElement
  readonly ink: TitleInk
  readonly palette: TitlePalette
}

interface Point {
  readonly x: number
  readonly y: number
}

interface Host extends Title {
  x: number
  y: number
  /** Where grains have just left its ink. */
  readonly loose: Point[]
  /** All of it is there, with no pen at work. */
  written: boolean
  /** Seconds since it began to break up, or -1. */
  leaving: number
}

interface PenLight extends Pen {
  glow: number
  startsAt: number
  carry: number
}

/** A cluster of grains. One picture for all of them is much quicker to draw than one for each. */
interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  /** Seconds until it comes loose. */
  wait: number
  age: number
  life: number
  size: number
  phase: number
  wind: number
  airX: number
  airY: number
  sprite: HTMLCanvasElement
  from: Host
  /** Where the grains lie on the title, which loses its ink there when they leave. */
  grains?: readonly Point[]
  /** It gathers with others where a pen starts. */
  heir?: Start
}

/** Where on a title a pen starts, and when. */
interface Start extends Point {
  readonly host: Host
  readonly at: number
}

const MOTE_LIMIT = 4000
/** The width of a cluster, in widths of its largest grain. */
const CLUSTER = 4
const GATHER_SECONDS = 0.62
const LEAVE_SECONDS = 0.95

const random = (from: number, to: number) => from + Math.random() * (to - from)
/** The nearest place on a page of this size, with a margin at its edges. */
const inside = (at: number, size: number, margin = 0) =>
  Math.min(size - margin, Math.max(margin, at))
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]

const lights = new Map<string, HTMLCanvasElement>()

/** A point of light: white in the middle, then its colour, then nothing. */
function lightOf(color: string): HTMLCanvasElement {
  const known = lights.get(color)
  if (known) return known
  const { canvas, context } = makeCanvas(64, 64)
  const fill = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  fill.addColorStop(0, 'rgba(255, 255, 255, 1)')
  fill.addColorStop(0.1, 'rgba(255, 255, 255, 0.9)')
  fill.addColorStop(0.2, `rgba(${color}, 0.62)`)
  fill.addColorStop(0.45, `rgba(${color}, 0.17)`)
  fill.addColorStop(1, `rgba(${color}, 0)`)
  context.fillStyle = fill
  context.fillRect(0, 0, 64, 64)
  lights.set(color, canvas)
  return canvas
}

const dusts = new Map<readonly string[], readonly HTMLCanvasElement[]>()

/** Clusters in the given colours, no two alike: a large grain with finer ones around it. */
function dustOf(colors: readonly string[]): readonly HTMLCanvasElement[] {
  const known = dusts.get(colors)
  if (known) return known
  const unit = 40
  const middle = (unit * CLUSTER) / 2
  const clusters = Array.from({ length: 9 }, (_, i) => {
    const { canvas, context } = makeCanvas(middle * 2, middle * 2)
    context.globalCompositeOperation = 'lighter'
    const turn = Math.random() * 6.28
    for (const [n, size] of [1, 0.86, 0.72, 0.58, 0.46].entries()) {
      const angle = turn + n * 1.57 + random(-0.5, 0.5)
      const away = unit * (n ? random(0.8, 1.65) : random(0, 0.4))
      const x = middle + Math.cos(angle) * away - (unit * size) / 2
      const y = middle + Math.sin(angle) * away - (unit * size) / 2
      const color = n ? pick(colors) : colors[i % colors.length]
      context.drawImage(lightOf(color), x, y, unit * size, unit * size)
    }
    return canvas
  })
  dusts.set(colors, clusters)
  return clusters
}

export type TitleStage = ReturnType<typeof createTitleStage>
export const titleStageKey: InjectionKey<TitleStage> = Symbol('titleStage')

/** `reach` is how far from its title the companion follows the pointer, in em. */
export function createTitleStage({ reach = Infinity } = {}) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  // Chrome sends no change event when a query is read in every frame, so its answer is kept here.
  let still = preference.matches
  const hosts = new Map<string, Host>()
  const motes: Mote[] = []
  const pointer = { x: 0, y: 0, at: -Infinity }
  const companion = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    level: 0,
    travelled: 0,
    targetX: 0,
    targetY: 0,
    until: 0,
    tracing: undefined as undefined | { part: number; stroke: number; from: number; for: number },
  }
  /** The box of the current title in the last frame. */
  const home = { id: '', x: 0, y: 0, wide: 1, high: 1 }
  /** Made when it is needed, because a browser that cannot draw still shows the page. */
  let spot: ReturnType<typeof makeCanvas> | undefined
  let pens: PenLight[] = []
  let current = ''
  let root: HTMLElement | undefined
  let context: CanvasRenderingContext2D | null = null
  let width = 0
  let height = 0
  let scale = 1
  let clock = 0
  let frames = 0
  let previous: number | undefined
  let raf = 0
  let observer: ResizeObserver | undefined
  let events: AbortController | undefined

  /** Titles differ in size, and what flies around them should fit. */
  const sizeOf = (host: Host) => Math.min(1.15, Math.max(0.5, host.ink.em / 190))

  /** Finds the place of a title in the stage, whatever transforms are running around it. */
  function locate(host: Host) {
    host.x = host.y = 0
    let at: Element | null = host.root
    while (at instanceof HTMLElement && at !== root) {
      host.x += at.offsetLeft
      host.y += at.offsetTop
      at = at.offsetParent
    }
  }

  function measure(host: Host) {
    locate(host)
    const em = parseFloat(getComputedStyle(host.root).fontSize)
    if (em && em !== host.ink.em) host.ink.resize(em, Math.min(devicePixelRatio, 2))
  }

  /** When the page moves a title, or gives it another size or shape, its light goes with it. */
  function carryLight(host: Host) {
    const wide = Math.max(1, host.root.clientWidth)
    const high = Math.max(1, host.root.clientHeight)
    if (home.id === current) {
      const across = (x: number) => inside(host.x + ((x - home.x) / home.wide) * wide, width)
      const down = (y: number) => inside(host.y + ((y - home.y) / home.high) * high, height)
      companion.x = across(companion.x)
      companion.y = down(companion.y)
      companion.targetX = across(companion.targetX)
      companion.targetY = down(companion.targetY)
    }
    Object.assign(home, { id: current, x: host.x, y: host.y, wide, high })
  }

  function setWritten(host: Host, written: boolean) {
    host.written = written
    // Rain, snow and meteors look for this before they touch the letters (typographyMask.ts).
    host.root.toggleAttribute('data-unwritten', !written)
  }

  function addMote(from: Host, x: number, y: number, more: Partial<Mote>) {
    if (motes.length >= MOTE_LIMIT) return
    const { matter, dust } = from.palette
    motes.push({
      x,
      y,
      vx: 0,
      vy: 0,
      wait: 0,
      age: 0,
      life: random(...matter.life),
      // Mostly fine dust, with a few larger grains that catch the light.
      size: (2.4 + 8.6 * Math.random() ** 2.4) * sizeOf(from),
      phase: Math.random() * 6.28,
      wind: 0,
      airX: 0,
      airY: 0,
      sprite: pick(dustOf(dust)),
      from,
      ...more,
    })
  }

  function burst(from: Host, x: number, y: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 6.28
      const v = random(0.2, 1) * speed * sizeOf(from)
      addMote(from, x, y, { vx: Math.cos(angle) * v, vy: Math.sin(angle) * v })
    }
  }

  /** Readies the pens of a title and returns where and when each of them starts. */
  function beginWriting(host: Host, delay: number): Start[] {
    const starts = host.ink.begin(delay)
    setWritten(host, false)
    host.leaving = -1
    host.loose.length = 0
    pens = starts.map((start) => ({
      x: 0,
      y: 0,
      state: 'waiting',
      glow: 0,
      startsAt: clock + start,
      carry: 0,
    }))
    companion.tracing = undefined
    return starts.map((start, i) => {
      const [x, y] = host.ink.startOf(i)
      return { host, x, y, at: clock + start }
    })
  }

  function stepTitles(dt: number) {
    for (const host of hosts.values()) {
      if (host.leaving >= 0) {
        host.leaving += dt
        if (host.loose.length) host.ink.lift(host.loose.splice(0), host.ink.em * 0.036)
        if (host.leaving > 0.42) host.ink.fade(Math.min(1, dt * 9))
        if (host.leaving > LEAVE_SECONDS) {
          host.leaving = -1
          host.ink.clear()
        }
      } else if (hosts.get(current) === host) host.ink.step(dt)
    }
  }

  function stepPens(dt: number) {
    const host = hosts.get(current)
    if (!host || !pens.length) return
    const size = sizeOf(host)
    const { em } = host.ink
    let working = false
    let last: PenLight | undefined
    for (const [i, pen] of pens.entries()) {
      const { x: beforeX, y: beforeY, state: before } = pen
      host.ink.pen(i, pen)
      pen.x += host.x
      pen.y += host.y
      const waiting = pen.state === 'waiting'
      const wanted =
        pen.state === 'down'
          ? 1
          : pen.state === 'up'
            ? 0.5
            : waiting
              ? 0.9 * smooth(clamp((clock - pen.startsAt + 0.4) / 0.4))
              : 0
      pen.glow += (wanted - pen.glow) * (1 - Math.exp(-dt * (pen.state === 'done' ? 5 : 22)))
      if (pen.state !== 'done') working = true
      else if (before !== 'done') {
        burst(host, pen.x, pen.y, 6, 150)
        last = pen
      }

      if (pen.state === 'down' && before === 'down') {
        const dx = pen.x - beforeX
        const dy = pen.y - beforeY
        pen.carry += Math.hypot(dx, dy) / (em * 0.1)
        while (pen.carry >= 1) {
          pen.carry--
          const angle = Math.random() * 6.28
          const v = random(12, 120) * size
          const along = Math.random()
          addMote(host, beforeX + dx * along, beforeY + dy * along, {
            vx: Math.cos(angle) * v - dx * 5,
            vy: Math.sin(angle) * v - dy * 5,
            size: random(2.4, 7) * size,
          })
        }
      }
      drawLight(host.palette.glow, pen.x, pen.y, em * 0.62 * random(0.9, 1.1), pen.glow * 0.8)
      drawLight(host.palette.word, pen.x, pen.y, em * 0.2, pen.glow)
    }
    if (last && !working) {
      // The pen that finishes last stays on as the companion.
      setWritten(host, true)
      const { x, y, glow } = last
      Object.assign(companion, { x, y, vx: 0, vy: 0, level: glow, until: 0 })
      last.glow = 0
    }
    if (!working && pens.every(({ glow }) => glow < 0.02)) pens = []
  }

  function drawLight(color: string, x: number, y: number, size: number, alpha: number) {
    if (!context || alpha < 0.01) return
    context.globalAlpha = Math.min(1, alpha)
    context.drawImage(lightOf(color), x - size / 2, y - size / 2, size, size)
  }

  function stepMotes(dt: number) {
    if (!context) return
    frames++
    let turned = false
    for (let i = motes.length - 1; i >= 0; i--) {
      const mote = motes[i]
      const { matter } = mote.from.palette
      if (mote.wait > 0) {
        mote.wait -= dt
        if (mote.wait > 0) continue
        if (mote.grains) mote.from.loose.push(...mote.grains)
      }
      mote.age += dt
      const left = mote.heir ? mote.heir.at - clock : mote.life - mote.age
      const outside = mote.x < -60 || mote.x > width + 60 || mote.y > height + 60
      if (left <= 0 || (outside && !mote.heir)) {
        motes[i] = motes[motes.length - 1]
        motes.pop()
        continue
      }

      // The air turns in large eddies with smaller ones inside, so dust drifts in wisps. It changes
      // slowly: half of the motes feel it anew in one frame, the others in the next.
      if (mote.age === dt || (i + frames) % 2) {
        const size = sizeOf(mote.from)
        const u = mote.x / size
        const v = mote.y / size
        const own = 0.3 * Math.sin(clock * 2.3 + mote.phase * 3)
        const eddyX =
          Math.sin(v * 0.0105 + clock * 1.1) +
          0.8 * Math.sin(v * 0.029 - clock * 1.7 + u * 0.009) +
          own
        const eddyY =
          Math.cos(u * 0.0095 - clock * 0.9) +
          0.8 * Math.cos(u * 0.026 + clock * 1.5 - v * 0.009) +
          own
        const settle = Math.exp(-mote.age * 1.1)
        mote.airX = (mote.wind * settle + eddyX * matter.swirl) * size
        mote.airY = (matter.fall * (1 - settle * 0.7) + eddyY * matter.swirl) * size
      }
      const take = 1 - Math.exp(-dt * (matter.drag + Math.abs(mote.wind) * 0.006))
      mote.vx += (mote.airX - mote.vx) * take
      mote.vy += (mote.airY - mote.vy) * take
      if (mote.heir && left < GATHER_SECONDS) {
        const pull = smooth(1 - left / GATHER_SECONDS)
        const soon = Math.max(left, 0.03)
        mote.vx += ((mote.heir.host.x + mote.heir.x - mote.x) / soon - mote.vx) * pull
        mote.vy += ((mote.heir.host.y + mote.heir.y - mote.y) / soon - mote.vy) * pull
      }
      mote.x += mote.vx * dt
      mote.y += mote.vy * dt

      const fading = mote.heir ? 1 : smooth(clamp(left / (mote.life * 0.55)))
      const twinkle = 1 - matter.twinkle * (0.5 + 0.5 * Math.sin(clock * 5.2 + mote.phase * 4))
      context.globalAlpha = smooth(clamp(mote.age / 0.12)) * fading * twinkle
      const speed = Math.hypot(mote.vx, mote.vy)
      const stretch = 1 + Math.min(4, speed * matter.streak * 0.2)
      // Dust that gathers draws together on the way, until it is as small as the tip of the pen.
      const wide =
        mote.size * 2 * CLUSTER * (mote.heir ? 0.25 + 0.75 * smooth(clamp(left / 0.4)) : 1)
      const long = wide * stretch
      const thin = wide / Math.sqrt(stretch)
      if (stretch < 1.2) {
        if (turned) context.setTransform(scale, 0, 0, scale, 0, 0)
        turned = false
        context.drawImage(mote.sprite, mote.x - long / 2, mote.y - long / 2, long, long)
      } else {
        const cos = (mote.vx / speed) * scale
        const sin = (mote.vy / speed) * scale
        context.setTransform(cos, sin, -sin, cos, mote.x * scale, mote.y * scale)
        context.drawImage(mote.sprite, -long / 2, -thin / 2, long, thin)
        turned = true
      }
    }
    if (turned) context.setTransform(scale, 0, 0, scale, 0, 0)
  }

  function guideCompanion(host: Host) {
    const { ink } = host
    const { em } = ink
    const boxWidth = host.root.clientWidth
    const boxHeight = host.root.clientHeight
    const outside = Math.hypot(
      Math.max(host.x - pointer.x, 0, pointer.x - host.x - boxWidth),
      Math.max(host.y - pointer.y, 0, pointer.y - host.y - boxHeight),
    )
    if (clock - pointer.at < 2.4 && outside < reach * em) {
      if (companion.tracing) ink.release()
      companion.tracing = undefined
      companion.until = 0
      companion.targetX = pointer.x + Math.cos(clock * 2.3) * em * 0.1
      companion.targetY = pointer.y + Math.sin(clock * 2.9) * em * 0.1
      return { pull: 34, drag: 8.5, warmth: 0.95 }
    }
    if (companion.tracing) {
      const { part, stroke, from, for: seconds } = companion.tracing
      const progress = (clock - from) / seconds
      const [x, y] = ink.trace(part, stroke, progress)
      companion.targetX = host.x + x
      companion.targetY = host.y + y
      if (progress < 1) return { pull: 420, drag: 38, warmth: 0 }
      companion.tracing = undefined
      companion.until = clock + random(1.4, 3)
    }
    if (clock >= companion.until) {
      if (companion.until && Math.random() < 0.62) {
        const part = Math.floor(Math.random() * ink.parts)
        const stroke = Math.floor(Math.random() * ink.strokesIn(part))
        const seconds = 0.4 + ink.lengthOf(part, stroke) / (em * 1.7)
        companion.tracing = { part, stroke, from: clock, for: seconds }
      } else {
        companion.until = clock + random(1.3, 2.6)
        companion.targetX = host.x + random(-0.25, 1.15) * boxWidth
        companion.targetY = host.y + random(-0.3, 1.1) * boxHeight
      }
    }
    // Here and not above, because the page can change on the way.
    companion.targetX = inside(companion.targetX, width, em / 3)
    companion.targetY = inside(companion.targetY, height, em / 3)
    return { pull: 7, drag: 4.2, warmth: 0.45 }
  }

  /** Lights up the strokes around the companion. */
  function shineOn(host: Host, strength: number) {
    if (!context || strength < 0.02) return
    const { ink } = host
    const radius = ink.em * 0.92
    const side = Math.ceil(radius * 2 * scale)
    spot ??= makeCanvas(1, 1)
    if (spot.canvas.width !== side) spot.canvas.width = spot.canvas.height = side
    const drawing = spot.context
    drawing.globalCompositeOperation = 'source-over'
    drawing.clearRect(0, 0, side, side)
    const light = drawing.createRadialGradient(side / 2, side / 2, 0, side / 2, side / 2, side / 2)
    light.addColorStop(0, `rgba(${host.palette.hot}, 1)`)
    light.addColorStop(0.4, `rgba(${host.palette.word}, 0.62)`)
    light.addColorStop(1, `rgba(${host.palette.glow}, 0)`)
    drawing.fillStyle = light
    drawing.fillRect(0, 0, side, side)
    drawing.globalCompositeOperation = 'destination-in'
    const zoom = scale / ink.scale
    drawing.drawImage(
      ink.sheet,
      (host.x - ink.margin - companion.x + radius) * scale,
      (host.y - ink.margin - companion.y + radius) * scale,
      ink.sheet.width * zoom,
      ink.sheet.height * zoom,
    )
    context.globalAlpha = strength
    context.drawImage(
      spot.canvas,
      companion.x - radius,
      companion.y - radius,
      side / scale,
      side / scale,
    )
  }

  function stepCompanion(dt: number) {
    const host = hosts.get(current)
    if (!host) return
    if (host.written && companion.level < 0.02) {
      // No pen has left it here, because the title was shown at once. It lights up in the middle.
      companion.x = host.x + host.root.clientWidth / 2
      companion.y = host.y + host.root.clientHeight / 2
      companion.vx = companion.vy = companion.until = 0
    }
    const wanted = host.written ? 1 : 0
    companion.level += (wanted - companion.level) * (1 - Math.exp(-dt * (wanted ? 1.8 : 7)))
    if (!host.written && companion.level < 0.02) return
    if (host.written) {
      const { pull, drag, warmth } = guideCompanion(host)
      // Small steps keep a stiff pull steady when a frame takes long.
      for (let i = 0; i < 4; i++) {
        const t = dt / 4
        companion.vx += ((companion.targetX - companion.x) * pull - companion.vx * drag) * t
        companion.vy += ((companion.targetY - companion.y) * pull - companion.vy * drag) * t
        companion.x += companion.vx * t
        companion.y += companion.vy * t
      }
      host.ink.warm(companion.x - host.x, companion.y - host.y, host.ink.em * 0.075, warmth)
    }
    const { em } = host.ink
    const { twinkle } = host.palette.matter
    const breath = 0.5 + 0.5 * Math.sin(clock * 2.6 + 1.8 * Math.sin(clock * 0.9))
    const level = companion.level * (1 - twinkle * 0.55 * breath)
    companion.travelled += Math.hypot(companion.vx, companion.vy) * dt
    if (companion.travelled > em * 0.24) {
      companion.travelled = 0
      addMote(host, companion.x, companion.y, {
        vx: companion.vx * 0.12 + random(-14, 14),
        vy: companion.vy * 0.12 + random(-14, 14),
        size: random(2.2, 5.6) * sizeOf(host),
      })
    }
    shineOn(host, level * 0.85)
    drawLight(host.palette.glow, companion.x, companion.y, em * 0.72, level * 0.6)
    drawLight(host.palette.word, companion.x, companion.y, em * 0.17, level)
  }

  function frame(now: number) {
    raf = 0
    if (!context || still) return
    const dt = previous === undefined ? 0 : Math.min(0.05, Math.max(0, (now - previous) / 1000))
    previous = now
    clock += dt
    fitPage()
    // Wiped by its own size: rounding can make the canvas a little larger than `width` by `height`.
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'source-over'
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    context.setTransform(scale, 0, 0, scale, 0, 0)
    context.globalCompositeOperation = 'lighter'
    // The page can push a title to another place while its light is at work.
    const host = hosts.get(current)
    if (host) {
      locate(host)
      carryLight(host)
    }
    stepTitles(dt)
    stepMotes(dt)
    stepPens(dt)
    stepCompanion(dt)
    raf = requestAnimationFrame(frame)
  }

  function wake() {
    if (!raf && context && !still) {
      previous = undefined
      raf = requestAnimationFrame(frame)
    }
  }

  /** Follows the size of the page. A new size empties the canvas, so a frame looks for it first. */
  function fitPage() {
    if (!root || !context) return
    const { clientWidth, clientHeight } = root
    if (!clientWidth || !clientHeight || (clientWidth === width && clientHeight === height)) return
    width = clientWidth
    height = clientHeight
    scale = Math.min(devicePixelRatio, 1.25, Math.sqrt(2_080_000 / (width * height)))
    context.canvas.width = Math.round(width * scale)
    context.canvas.height = Math.round(height * scale)
    for (const host of hosts.values()) measure(host)
    // On a page of another size the pointer is no longer where it was.
    pointer.at = -Infinity
  }

  /** Without a frame running, as with reduced motion, this alone keeps the titles sharp. */
  function fitTitles() {
    fitPage()
    for (const host of hosts.values()) measure(host)
  }

  /** Shows a title at once, without anything moving. */
  function show(id: string) {
    // The light of another title goes out, and does not look for its strokes in this one.
    if (id !== current) Object.assign(companion, { level: 0, tracing: undefined })
    current = id
    motes.length = 0
    pens = []
    for (const [name, host] of hosts) {
      host.leaving = -1
      setWritten(host, name === id)
      if (name === id) {
        measure(host)
        host.ink.complete()
      } else host.ink.clear()
    }
    if (context) {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, context.canvas.width, context.canvas.height)
    }
  }

  function followPreference() {
    still = preference.matches
    if (still) {
      cancelAnimationFrame(raf)
      raf = 0
      if (current) show(current)
    } else wake()
  }

  return {
    /** Starts drawing on `canvas`, which covers `element`. */
    attach(element: HTMLElement, canvas: HTMLCanvasElement) {
      root = element
      context = canvas.getContext('2d')
      events = new AbortController()
      const options = { passive: true, signal: events.signal }
      const follow = (event: PointerEvent) => {
        if (!event.isPrimary || !root) return
        const frame = root.getBoundingClientRect()
        pointer.x = event.clientX - frame.left
        pointer.y = event.clientY - frame.top
        pointer.at = clock
      }
      element.addEventListener('pointermove', follow, options)
      element.addEventListener('pointerdown', follow, options)
      element.addEventListener('pointerleave', () => (pointer.at = -Infinity), options)
      preference.addEventListener('change', followPreference, { signal: events.signal })
      // The titles too, because their size can follow that of the page a frame later.
      observer = new ResizeObserver(fitTitles)
      observer.observe(element)
      for (const host of hosts.values()) observer.observe(host.root)
      fitPage()
      wake()
    },

    /** Adds a title, or replaces the one with this id. Returns a function that removes it. */
    add(id: string, title: Title) {
      const host: Host = { ...title, x: 0, y: 0, loose: [], written: false, leaving: -1 }
      dustOf(title.palette.dust)
      const replaced = hosts.get(id)
      hosts.set(id, host)
      observer?.observe(host.root)
      if (root) measure(host)
      setWritten(host, false)
      if (replaced && id === current) show(id)
      return () => {
        if (hosts.get(id) === host) hosts.delete(id)
      }
    },

    /** Writes the first title. Its light comes from `origin`, as fractions of the stage. */
    open(id: string, origin?: readonly [number, number]) {
      const host = hosts.get(id)
      if (!host || still || !context) {
        show(id)
        return
      }
      current = id
      measure(host)
      const starts = beginWriting(host, 0.85)
      const [u, v] = origin ?? host.palette.source
      const each = Math.round(18 * Math.max(0.5, areaScale(width, height)))
      for (const heir of starts)
        for (let i = 0; i < each; i++) {
          const angle = Math.random() * 6.28
          const speed = random(20, 190)
          const from = host.ink.em * random(0, 0.24)
          addMote(host, u * width + Math.cos(angle) * from, v * height + Math.sin(angle) * from, {
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            wait: random(0, 0.35) + (heir.at - starts[0].at) * 0.6,
            heir: { ...heir, at: heir.at - random(0, 0.16) },
          })
        }
      wake()
    },

    /** Breaks the current title into dust, and lets part of the dust write the next one. */
    change(id: string, direction: -1 | 1) {
      const next = hosts.get(id)
      const leaving = hosts.get(current)
      if (!next || !leaving || still || !context || id === current) {
        show(id)
        return
      }
      if (companion.tracing) leaving.ink.release()
      const clusters = leaving.ink.grains(Math.max(3, leaving.ink.em * 0.027))
      const share = (430 * Math.max(0.48, areaScale(width, height))) / clusters.length
      const boxWidth = leaving.root.clientWidth
      setWritten(leaving, false)
      leaving.leaving = 0
      measure(leaving)
      measure(next)
      current = id
      const starts = beginWriting(next, 0.8)
      clusters.forEach((grains, i) => {
        const { x, y } = grains[0]
        // All the ink goes, but only some of it has to be seen flying.
        const seen = Math.random() < share
        // The wind meets one side of the title first and carries its dust across the rest.
        const across = clamp(direction > 0 ? 1 - x / boxWidth : x / boxWidth)
        const heir = seen && Math.random() < 0.44 ? starts[i % starts.length] : undefined
        addMote(leaving, leaving.x + x, leaving.y + y, {
          wait: 0.02 + across * 0.3 + Math.random() * 0.14,
          wind: -direction * random(240, 760),
          vy: random(-60, 30),
          grains,
          heir: heir && { ...heir, at: heir.at - random(0, 0.14) },
          life: seen ? random(...leaving.palette.matter.life) : 0,
        })
      })
      wake()
    },

    show,
    get current() {
      return current
    },

    /** A small burst of the scene's light at a point of the window, for buttons. */
    celebrate(clientX: number, clientY: number) {
      const host = hosts.get(current)
      if (!host || !root || still) return
      const frame = root.getBoundingClientRect()
      burst(host, clientX - frame.left, clientY - frame.top, 18, 260)
      wake()
    },

    dispose() {
      cancelAnimationFrame(raf)
      raf = 0
      observer?.disconnect()
      events?.abort()
      motes.length = 0
      hosts.clear()
      context = null
      root = undefined
    },
  }
}
