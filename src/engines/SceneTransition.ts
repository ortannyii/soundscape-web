import gsap from 'gsap'
import { nextTick } from 'vue'

interface SceneTransitionOptions {
  outgoing: HTMLElement
  incoming: HTMLElement
  mist: HTMLElement
  direction: -1 | 1
  onProgress: (progress: number) => void
  onComplete: () => void
}

const duration = 1.3
const defocusCache = new Map<string, HTMLCanvasElement>()
const depthLayers = [
  {
    name: 'far',
    distance: 0.45,
    scale: 1.025,
    fade: 0.46,
    leaveAt: 0.06,
    enterAt: 0.43,
    settleAt: 1.0,
  },
  {
    name: 'midground',
    distance: 0.72,
    scale: 1.034,
    fade: 0.18,
    leaveAt: 0.13,
    enterAt: 0.51,
    settleAt: 1.12,
  },
  {
    name: 'typography',
    distance: 0.95,
    scale: 1.04,
    fade: 0,
    leaveAt: 0.08,
    enterAt: 0.61,
    settleAt: 1.23,
  },
  {
    name: 'foreground',
    distance: 1.24,
    scale: 1.095,
    fade: 0,
    leaveAt: 0.04,
    enterAt: 0.68,
    settleAt: 1.25,
  },
  {
    name: 'particles',
    distance: 1.65,
    scale: 1.28,
    fade: 0,
    leaveAt: 0.02,
    enterAt: 0.73,
    settleAt: duration,
  },
] as const

export function prepareSceneDefocus(image: HTMLImageElement) {
  const key = image.currentSrc || image.src
  const cached = defocusCache.get(key)
  if (cached) return cached
  if (!image.complete || !image.naturalWidth) return

  const cover = document.createElement('canvas')
  cover.width = Math.min(180, image.naturalWidth)
  cover.height = Math.max(1, Math.round((cover.width * image.naturalHeight) / image.naturalWidth))
  const drawing = cover.getContext('2d')
  if (!drawing) return

  // Build the soft focus once at thumbnail resolution so GSAP only composites it.
  drawing.filter = 'blur(1.3px) contrast(0.82) saturate(0.88) brightness(0.9)'
  const bleed = 4
  drawing.drawImage(image, -bleed, -bleed, cover.width + bleed * 2, cover.height + bleed * 2)
  defocusCache.set(key, cover)
  return cover
}

function mountDefocus(backdrop: HTMLElement | null) {
  const image = backdrop?.querySelector('img')
  if (!backdrop || !image) return

  const cover = prepareSceneDefocus(image)
  if (!cover) return

  const layer = document.createElement('canvas')
  layer.width = cover.width
  layer.height = cover.height
  const drawing = layer.getContext('2d')
  if (!drawing) return

  drawing.drawImage(cover, 0, 0)
  layer.className = 'selector-defocus'
  layer.style.objectPosition = getComputedStyle(image).objectPosition
  backdrop.append(layer)
  return layer
}

export function createSceneTransition({
  outgoing,
  incoming,
  mist,
  direction,
  onProgress,
  onComplete,
}: SceneTransitionOptions): { kill(): void } {
  const width = incoming.clientWidth || outgoing.clientWidth || window.innerWidth
  const travel = Math.min(width * 0.023, 32) * direction
  const outgoingBackdrop = outgoing.querySelector<HTMLElement>('[data-scene-depth="background"]')
  const incomingBackdrop = incoming.querySelector<HTMLElement>('[data-scene-depth="background"]')
  const outgoingDefocus = mountDefocus(outgoingBackdrop)
  const incomingDefocus = mountDefocus(incomingBackdrop)
  let disposed = false

  function kill() {
    if (disposed) return
    disposed = true
    context.revert()
    outgoingDefocus?.remove()
    incomingDefocus?.remove()
  }

  const context = gsap.context(() => {
    const timeline = gsap.timeline({ paused: true })
    timeline.eventCallback('onUpdate', () => onProgress(timeline.progress()))
    timeline.eventCallback('onComplete', () => {
      try {
        onComplete()
      } finally {
        // Keep the outgoing panel transparent until Vue commits the new active scene.
        void nextTick(kill)
      }
    })

    // Dissolve over the incoming scene's opaque base so neither phase reveals a blank stage.
    timeline.to(outgoing, { opacity: 0, duration: 0.5, ease: 'sine.inOut' }, 0.38)

    if (outgoingBackdrop) {
      timeline.to(
        outgoingBackdrop,
        { scale: 1.047, x: -travel * 0.35, duration: 0.61, ease: 'sine.inOut' },
        0,
      )
    }

    if (incomingBackdrop) {
      timeline.fromTo(
        incomingBackdrop,
        { scale: 1.05, x: travel * 0.35 },
        { scale: 1, x: 0, duration: 0.65, ease: 'sine.out' },
        0.37,
      )
    }

    if (outgoingDefocus) {
      timeline.to(outgoingDefocus, { opacity: 0.84, duration: 0.53, ease: 'sine.inOut' }, 0.02)
    }

    if (incomingDefocus) {
      timeline.fromTo(
        incomingDefocus,
        { opacity: 0.78 },
        { opacity: 0, duration: 0.64, ease: 'sine.out' },
        0.39,
      )
    }

    for (const layer of depthLayers) {
      const selector = `[data-scene-depth="${layer.name}"]`
      const entering = incoming.querySelectorAll<HTMLElement>(selector)
      const leaving = outgoing.querySelectorAll<HTMLElement>(selector)
      const layerDistance = travel * layer.distance

      if (entering.length) {
        timeline.from(
          entering,
          {
            opacity: layer.name === 'far' ? 0.35 : 0,
            x: `+=${layerDistance}`,
            scale: layer.scale,
            duration: layer.settleAt - layer.enterAt,
            ease: 'sine.out',
            immediateRender: true,
          },
          layer.enterAt,
        )
      }

      if (leaving.length) {
        timeline.to(
          leaving,
          {
            opacity: layer.fade,
            x: `+=${-layerDistance}`,
            scale: layer.scale,
            duration: 0.57,
            ease: 'sine.inOut',
          },
          layer.leaveAt,
        )
      }
    }

    timeline
      .fromTo(
        mist,
        { opacity: 0, xPercent: -4 * direction, yPercent: 3, scale: 1.025 },
        { opacity: 0.64, xPercent: 0, yPercent: 0, scale: 1, duration: 0.48, ease: 'sine.inOut' },
        0.13,
      )
      .to(
        mist,
        {
          opacity: 0,
          xPercent: 4 * direction,
          yPercent: -3,
          scale: 1.06,
          duration: 0.69,
          ease: 'sine.inOut',
        },
        0.61,
      )

    timeline.play(0)
  })

  return { kill }
}
