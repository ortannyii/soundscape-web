export interface VortexPoint {
  x: number
  y: number
}

interface GlyphSample extends VortexPoint {
  edge: boolean
}

interface Particle {
  source: VortexPoint
  pivot: VortexPoint
  birth: number
  secondGroup: boolean
  seed: number
  turns: number
  absorbAt: number
  size: number
  violet: number
}

const palette = ['#f9f0ed', '#eedaf1', '#bf8dff', '#f18bcf', '#94d8f4', '#f6d6a5'] as const
const spriteSize = 30
const spiralStart = 0.35
const pixelBudget = 1_850_000

function clamp(value: number) {
  return Math.max(0, Math.min(1, value))
}

function smooth(value: number) {
  const p = clamp(value)
  return p * p * (3 - 2 * p)
}

function mix(from: number, to: number, progress: number) {
  return from + (to - from) * progress
}

function seededRandom() {
  let seed = 191_019
  return () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / 4_294_967_296
  }
}

function createSpriteAtlas() {
  const atlas = document.createElement('canvas')
  atlas.width = palette.length * spriteSize
  atlas.height = spriteSize
  const context = atlas.getContext('2d')
  if (!context) return

  for (const [index, color] of palette.entries()) {
    const center = (index + 0.5) * spriteSize
    const gradient = context.createRadialGradient(center, 15, 0, center, 15, 15)
    gradient.addColorStop(0, '#fffaf3')
    gradient.addColorStop(0.2, color)
    gradient.addColorStop(0.4, `${color}bd`)
    gradient.addColorStop(0.65, `${color}42`)
    gradient.addColorStop(1, `${color}00`)
    context.fillStyle = gradient
    context.fillRect(index * spriteSize, 0, spriteSize, spriteSize)
  }
  return atlas
}

function sampleGlyph(element: HTMLElement, surface: HTMLCanvasElement): GlyphSample[] {
  const text = element.textContent?.trim()
  if (!text) return []

  const box = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const padding = 10
  surface.width = Math.ceil(box.width) + padding * 2
  surface.height = Math.ceil(box.height) + padding * 2
  const context = surface.getContext('2d', { willReadFrequently: true })
  if (!context || !box.width || !box.height) return []

  context.font = font
  const metrics = context.measureText(text)
  const ascent = metrics.fontBoundingBoxAscent || parseFloat(style.fontSize) * 0.8
  const descent = metrics.fontBoundingBoxDescent || parseFloat(style.fontSize) * 0.2
  const baseline = padding + (box.height + ascent - descent) / 2
  const left = padding + (box.width - metrics.width) / 2
  // Only the alpha coverage is sampled, and gradient glyphs compute to a transparent
  // colour, so paint with an opaque fill instead of the element's own colour.
  context.fillStyle = '#ffffff'
  context.fillText(text, left, baseline)

  const pixels = context.getImageData(0, 0, surface.width, surface.height).data
  const alphaAt = (x: number, y: number) => pixels[(y * surface.width + x) * 4 + 3]
  const samples: GlyphSample[] = []
  for (let y = 2; y < surface.height - 2; y += 2) {
    for (let x = 2; x < surface.width - 2; x += 2) {
      if (alphaAt(x, y) < 75) continue
      samples.push({
        x: box.left + x - padding,
        y: box.top + y - padding,
        edge:
          Math.min(alphaAt(x - 2, y), alphaAt(x + 2, y), alphaAt(x, y - 2), alphaAt(x, y + 2)) < 75,
      })
    }
  }
  return samples
}

function fallbackGlyph(element: HTMLElement): GlyphSample[] {
  const box = element.getBoundingClientRect()
  if (!box.width || !box.height) return []
  const samples: GlyphSample[] = []
  for (let step = 0; step < 36; step++) {
    const position = ((step % 9) + 1) / 10
    const side = Math.floor(step / 9)
    const x = side === 0 ? 0.15 : side === 1 ? 0.85 : position
    const y = side === 2 ? 0.18 : side === 3 ? 0.82 : position
    samples.push({ x: box.left + x * box.width, y: box.top + y * box.height, edge: true })
  }
  return samples
}

function groupCenter(
  glyphs: readonly HTMLElement[],
  group: string,
  width: number,
  height: number,
): VortexPoint {
  const boxes = glyphs
    .filter((glyph) => glyph.dataset.vortexGroup === group)
    .map((glyph) => glyph.getBoundingClientRect())
  return boxes.length
    ? {
        x:
          (Math.min(...boxes.map((box) => box.left)) + Math.max(...boxes.map((box) => box.right))) /
          (2 * width),
        y:
          (Math.min(...boxes.map((box) => box.top)) + Math.max(...boxes.map((box) => box.bottom))) /
          (2 * height),
      }
    : { x: 0.5, y: 0.46 }
}

function prepareParticles(glyphs: readonly HTMLElement[], width: number, height: number) {
  const surface = document.createElement('canvas')
  const random = seededRandom()
  const particles: Particle[] = []
  const firstPivot = groupCenter(glyphs, 'first', width, height)
  const secondPivot = groupCenter(glyphs, 'second', width, height)
  const mobile = width <= 680
  let secondIndex = 0

  for (const glyph of glyphs) {
    let samples = sampleGlyph(glyph, surface)
    if (!samples.length) samples = fallbackGlyph(glyph)
    const secondGroup = glyph.dataset.vortexGroup === 'second'
    const onset = secondGroup ? 0.42 + secondIndex++ * 0.07 : 0.22
    const punctuation = /[，。]/.test(glyph.textContent ?? '')
    const budget = punctuation ? (mobile ? 13 : 22) : mobile ? 37 : 74
    const count = Math.min(samples.length, budget)

    for (let index = 0; index < count; index++) {
      // Choose one point from each image strip, retaining the shape rather than clustering at random.
      const candidate = Math.floor(((index + random()) * samples.length) / count)
      const sample = samples[candidate]
      const seed = random()
      particles.push({
        source: { x: sample.x / width, y: sample.y / height },
        pivot: secondGroup ? secondPivot : firstPivot,
        secondGroup,
        birth: onset + (sample.edge ? 0.06 : 0.13) * random(),
        seed,
        turns: 0.8 + random() * 1.15,
        absorbAt: 1.34 + seed * 0.15,
        size: 3.2 + Math.pow(random(), 1.85) * (mobile ? 5.8 : 8),
        violet: seed > 0.46 ? 2 : 3,
      })
    }
  }
  surface.width = 0
  return particles
}

export function createPageVortexParticles(
  canvas: HTMLCanvasElement,
  glyphs: readonly HTMLElement[],
  initialWidth: number,
  initialHeight: number,
):
  | {
      resize(width: number, height: number): void
      render(timeSeconds: number, origin: VortexPoint, buttonRadius: number): void
      dispose(): void
    }
  | undefined {
  if (initialWidth <= 0 || initialHeight <= 0) return
  const output = canvas.getContext('2d')
  const sprites = createSpriteAtlas()
  if (!output || !sprites) return
  const context = output
  const atlas = sprites
  const particles = prepareParticles(glyphs, initialWidth, initialHeight)
  if (!particles.length) return

  let width = initialWidth
  let height = initialHeight

  function stamp(color: number, x: number, y: number, size: number, alpha: number) {
    if (alpha <= 0.01) return
    context.globalAlpha = clamp(alpha)
    context.drawImage(
      atlas,
      color * spriteSize,
      0,
      spriteSize,
      spriteSize,
      x - size / 2,
      y - size / 2,
      size,
      size,
    )
  }

  function resize(nextWidth: number, nextHeight: number) {
    if (nextWidth <= 0 || nextHeight <= 0) return
    width = nextWidth
    height = nextHeight
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      1.3,
      Math.sqrt(pixelBudget / (width * height)),
    )
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
  }

  function render(time: number, origin: VortexPoint, buttonRadius: number) {
    context.clearRect(0, 0, width, height)
    context.globalCompositeOperation = 'lighter'
    const edge = Math.max(8, buttonRadius)

    for (const particle of particles) {
      if (time < particle.birth || time >= particle.absorbAt) continue
      const followingGlyph = Math.min(time, particle.birth + 0.09)
      const retreat = particle.secondGroup
        ? 1 - 0.1 * smooth((followingGlyph - 0.4) / 0.4)
        : 1 - 0.18 * smooth((followingGlyph - 0.12) / 0.5)
      const startX = mix(particle.pivot.x, particle.source.x, retreat) * width
      const startY = mix(particle.pivot.y, particle.source.y, retreat) * height
      const vectorX = startX - origin.x
      const vectorY = startY - origin.y
      const initialAngle = Math.atan2(vectorY, vectorX)
      const initialRadius = Math.hypot(vectorX, vectorY)
      const gatherAt = Math.max(spiralStart, particle.birth + 0.055)
      const gather = clamp(
        (Math.min(time, particle.absorbAt) - gatherAt) / (particle.absorbAt - gatherAt),
      )
      const angle = initialAngle + gather ** 1.55 * particle.turns * Math.PI * 2
      const radius = initialRadius * (1 - smooth(gather)) ** 1.25
      const x = origin.x + Math.cos(angle) * radius
      const y = origin.y + Math.sin(angle) * radius * (1 - 0.26 * gather)

      // Absorb: shrink and brighten across the button edge, then vanish inside it.
      const near = 1 - Math.min(1, radius / (edge * 1.6))
      const inside = radius < edge * 0.62 ? smooth((edge * 0.62 - radius) / (edge * 0.44)) : 0
      const paletteFrom = particle.secondGroup ? 1 : 0
      const blend = smooth((time - particle.birth) / 0.39)
      const size = particle.size * (0.72 + gather * 0.38) * (1 - 0.58 * near)
      const alpha =
        smooth((time - particle.birth) / 0.1) * (0.66 + particle.seed * 0.3) * (1 - inside)

      stamp(paletteFrom, x, y, size, alpha * (1 - blend))
      stamp(particle.violet, x, y, size, alpha * blend)
      if (near > 0.2) stamp(4, x, y, size * 0.8, alpha * near * 0.6)
    }
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
  }

  function dispose() {
    particles.length = 0
    atlas.width = 0
    canvas.width = 1
    canvas.height = 1
  }

  resize(initialWidth, initialHeight)
  return { resize, render, dispose }
}
