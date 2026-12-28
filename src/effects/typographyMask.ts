export interface GlyphAnchor {
  x: number
  y: number
}

export interface GlyphMask {
  canvas: HTMLCanvasElement
  left: number
  top: number
  width: number
  height: number
  columnTop: Float32Array
  anchors: GlyphAnchor[]
  bounds: { left: number; top: number; right: number; bottom: number }
  /** False while the title is being written or breaks up: there is nothing to land on. */
  readonly solid: boolean
  contains(x: number, y: number, padding?: number): boolean
  alphaAt(x: number, y: number): number
  topAt(x: number): number
  randomAnchor(): GlyphAnchor | undefined
}

// Rasterises the real title DOM (its parts, computed font and letter spacing)
// into an alpha mask expressed in slide-local CSS pixels. Every
// scene effect tests collisions against these pixels instead of a bounding box.
export function buildGlyphMask(title: HTMLElement | null): GlyphMask | undefined {
  if (!title) return
  const slide = title.closest<HTMLElement>('.selector-slide')
  if (!slide) return

  const slideBounds = slide.getBoundingClientRect()
  const words = Array.from(title.querySelectorAll('[data-title-part]'), (element) => ({
    element,
    bounds: element.getBoundingClientRect(),
  }))
  if (!words.length || words.some(({ bounds }) => !bounds.width || !bounds.height)) return

  const padding = 6
  const left =
    Math.floor(Math.min(...words.map(({ bounds }) => bounds.left)) - slideBounds.left) - padding
  const top =
    Math.floor(Math.min(...words.map(({ bounds }) => bounds.top)) - slideBounds.top) - padding
  const canvas = document.createElement('canvas')
  canvas.width =
    Math.ceil(Math.max(...words.map(({ bounds }) => bounds.right)) - slideBounds.left - left) +
    padding
  canvas.height =
    Math.ceil(Math.max(...words.map(({ bounds }) => bounds.bottom)) - slideBounds.top - top) +
    padding
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return

  context.fillStyle = '#fff'
  const supportsLetterSpacing = typeof context.letterSpacing === 'string'
  for (const { element, bounds } of words) {
    const style = getComputedStyle(element)
    const text = element.textContent ?? ''
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const metrics = context.measureText(text)
    const ascent = metrics.fontBoundingBoxAscent ?? parseFloat(style.fontSize) * 0.8
    const descent = metrics.fontBoundingBoxDescent ?? parseFloat(style.fontSize) * 0.2
    const baseline = bounds.top - slideBounds.top - top + (bounds.height + ascent - descent) / 2
    if (supportsLetterSpacing) {
      context.textAlign = 'center'
      context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
      context.fillText(
        text,
        bounds.left + bounds.width / 2 - slideBounds.left - left,
        baseline,
        bounds.width,
      )
      continue
    }

    // Older Canvas implementations can lay out glyphs from the page's own ranges.
    const node = element.firstChild
    if (!node) continue
    const letter = document.createRange()
    context.textAlign = 'left'
    for (let index = 0; index < text.length; index++) {
      letter.setStart(node, index)
      letter.setEnd(node, index + 1)
      const x = letter.getBoundingClientRect().left - slideBounds.left - left
      context.fillText(text[index], x, baseline)
    }
  }

  const { width, height } = canvas
  const pixels = context.getImageData(0, 0, width, height).data
  const alphaPixels = new Uint8Array(width * height)
  for (let index = 0; index < alphaPixels.length; index++) {
    alphaPixels[index] = pixels[index * 4 + 3]
  }
  const columnTop = new Float32Array(width).fill(-1)
  const anchors: GlyphAnchor[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alphaPixels[y * width + x] <= 110) continue
      if (columnTop[x] < 0) columnTop[x] = y
      if (x % 6 === 3 && y % 6 === 3) anchors.push({ x: x + left, y: y + top })
    }
  }

  return {
    canvas,
    left,
    top,
    width,
    height,
    columnTop,
    anchors,
    bounds: { left, top, right: left + width, bottom: top + height },
    get solid() {
      return !title.hasAttribute('data-unwritten')
    },
    contains(x, y, extra = 0) {
      return (
        x >= left - extra &&
        x <= left + width + extra &&
        y >= top - extra &&
        y <= top + height + extra
      )
    },
    alphaAt(x, y) {
      if (!this.solid) return 0
      const column = Math.round(x - left)
      const row = Math.round(y - top)
      if (column < 0 || column >= width || row < 0 || row >= height) return 0
      return alphaPixels[row * width + column]
    },
    topAt(x) {
      if (!this.solid) return -1
      const column = Math.round(x - left)
      if (column < 0 || column >= width) return -1
      const row = columnTop[column]
      return row < 0 ? -1 : top + row
    },
    randomAnchor() {
      if (!anchors.length || !this.solid) return undefined
      return anchors[Math.floor(Math.random() * anchors.length)]
    },
  }
}

interface GlintSlot {
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  active: boolean
  left: number
  top: number
  width: number
  height: number
  age: number
  life: number
  strength: number
  grow: number
}

export interface GlintField {
  spawn(
    x: number,
    y: number,
    radius: number,
    strength: number,
    color: string,
    life: number,
    grow?: number,
  ): void
  render(target: CanvasRenderingContext2D, dt: number): void
  clear(): void
}

// Pre-bakes each glow clipped to the glyph alpha mask once at spawn, so the
// per-frame cost is a single drawImage per live glint.
export function createGlintField(
  readMask: () => GlyphMask | undefined,
  capacity: number,
  maxRadius: number,
): GlintField {
  const size = Math.ceil(maxRadius * 2 + 8)
  const slots: GlintSlot[] = Array.from({ length: capacity }, () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    return {
      canvas,
      context,
      active: false,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      age: 0,
      life: 0,
      strength: 0,
      grow: 1,
    }
  })
  let cursor = 0

  return {
    spawn(x, y, radius, strength, color, life, grow = 1.2) {
      const mask = readMask()
      if (!mask?.solid || strength <= 0.01) return
      const left = Math.max(mask.left, Math.floor(x - radius))
      const top = Math.max(mask.top, Math.floor(y - radius))
      const right = Math.min(mask.left + mask.width, Math.ceil(x + radius))
      const bottom = Math.min(mask.top + mask.height, Math.ceil(y + radius))
      const width = right - left
      const height = bottom - top
      if (width < 2 || height < 2 || width > size || height > size) return

      const slot = slots[cursor++ % capacity]
      slot.active = true
      slot.left = left
      slot.top = top
      slot.width = width
      slot.height = height
      slot.age = 0
      slot.life = life
      slot.strength = strength
      slot.grow = grow

      const drawing = slot.context
      drawing.clearRect(0, 0, size, size)
      const glow = drawing.createRadialGradient(x - left, y - top, 0, x - left, y - top, radius)
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
      glow.addColorStop(0.26, `rgba(${color}, 0.75)`)
      glow.addColorStop(0.62, `rgba(${color}, 0.2)`)
      glow.addColorStop(1, `rgba(${color}, 0)`)
      drawing.fillStyle = glow
      drawing.fillRect(0, 0, width, height)
      drawing.globalCompositeOperation = 'destination-in'
      drawing.drawImage(
        mask.canvas,
        left - mask.left,
        top - mask.top,
        width,
        height,
        0,
        0,
        width,
        height,
      )
      drawing.globalCompositeOperation = 'source-over'
    },

    render(target, dt) {
      for (const slot of slots) {
        if (!slot.active) continue
        slot.age += dt
        if (slot.age >= slot.life) {
          slot.active = false
          continue
        }
        const progress = slot.age / slot.life
        const scale = 1 + slot.grow * progress
        const width = slot.width * scale
        const height = slot.height * scale
        target.globalAlpha = slot.strength * Math.pow(1 - progress, 1.6)
        target.drawImage(
          slot.canvas,
          0,
          0,
          slot.width,
          slot.height,
          slot.left + slot.width / 2 - width / 2,
          slot.top + slot.height / 2 - height / 2,
          width,
          height,
        )
      }
      target.globalAlpha = 1
    },

    clear() {
      for (const slot of slots) {
        slot.active = false
        slot.context.clearRect(0, 0, size, size)
      }
    },
  }
}
