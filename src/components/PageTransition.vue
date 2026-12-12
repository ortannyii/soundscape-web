<script setup lang="ts">
import gsap from 'gsap'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { loadRouteLocation, useRouter } from 'vue-router'
import { getAudioManager, type UISoundSequence } from '../audio/AudioManager'
import { defaultScene } from '../data/scenes'
import { createPageVortexParticles, type VortexPoint } from '../effects/pageVortexParticles'
import type { PageJourneyFrame } from '../engines/pageJourney'
import { prepareSceneDefocus } from '../engines/SceneTransition'
import { useSceneStore } from '../stores/scene'

interface JourneyRun {
  abort: AbortController
  navigating: boolean
  sound: UISoundSequence
  context?: gsap.Context
  timeline?: gsap.core.Timeline
  particles?: ReturnType<typeof createPageVortexParticles>
}

const frame: PageJourneyFrame = { time: -1, gather: 0, originX: 0.5, originY: 0.5, radius: 0 }
const router = useRouter()
const scenes = useSceneStore()
const active = ref(false)
const reducedMotion = ref(false)
const overlay = ref<HTMLDivElement | null>(null)
const dimmer = ref<HTMLDivElement | null>(null)
const portal = ref<HTMLDivElement | null>(null)
const preview = ref<HTMLImageElement | null>(null)
const previewBlur = ref<HTMLCanvasElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const halo = ref<HTMLDivElement | null>(null)
const rim = ref<HTMLDivElement | null>(null)
const wave = ref<HTMLDivElement | null>(null)
const echo = ref<HTMLDivElement | null>(null)
let current: JourneyRun | undefined

const explore = { name: 'explore' } as const
const routeAt = 2.02
const journeyEnd = 2.6
const gatherStart = 0.1
const gatherSpan = 1.85
const portalAt = 1.58
const failsafeAfter = 3600

function clamp(value: number) {
  return Math.max(0, Math.min(1, value))
}

function waitAtMost(work: Promise<unknown>, milliseconds: number) {
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, milliseconds)
    void work.then(settle, settle)
    function settle() {
      window.clearTimeout(timer)
      resolve()
    }
  })
}

function finish(run: JourneyRun, completed = false) {
  if (current !== run) return
  current = undefined
  run.abort.abort()
  if (!completed) run.sound.cancel()
  run.timeline?.kill()
  run.context?.revert()
  run.particles?.dispose()
  frame.time = -1
  frame.gather = 0
  frame.radius = 0
  active.value = false
}

function armFailsafe(run: JourneyRun) {
  const timer = window.setTimeout(() => {
    if (current !== run) return
    // Never leave the visitor stranded on the hero if the timeline stalls.
    if (router.currentRoute.value.name === 'home') {
      void router.push(explore).catch(() => undefined)
    }
    finish(run)
  }, failsafeAfter)
  run.abort.signal.addEventListener('abort', () => window.clearTimeout(timer))
}

function paintSoftPreview(city: HTMLImageElement) {
  const soft = prepareSceneDefocus(city)
  const surface = previewBlur.value
  if (!soft || !surface || surface.width === soft.width) return

  surface.width = soft.width
  surface.height = soft.height
  surface.getContext('2d')?.drawImage(soft, 0, 0)
  surface.style.visibility = 'visible'
}

function drawExplore(timeline: gsap.core.Timeline, section: HTMLElement) {
  const at = routeAt
  const background = section.querySelector('[data-scene-depth="background"]')
  const far = section.querySelector('[data-scene-depth="far"]')
  const subject = section.querySelector('[data-scene-depth="midground"]')
  const title = section.querySelector('.selector-scene-title')
  const navbar = section.querySelector('.selector-header')
  const info = section.querySelector('.selector-footer__info')
  const controls = section.querySelectorAll('.selector-arrows, .selector-progress')
  const enter = section.querySelector('.selector-enter')

  if (background) {
    timeline.fromTo(
      background,
      { scale: 1.08 },
      { scale: 1, duration: 0.5, ease: 'power2.out' },
      at,
    )
  }
  if (far) timeline.from(far, { opacity: 0, y: -9, duration: 0.32 }, at)
  if (subject) timeline.from(subject, { opacity: 0, scale: 1.05, duration: 0.4 }, at + 0.03)
  if (title) {
    timeline.from(
      title,
      { opacity: 0, scale: 0.92, y: 13, duration: 0.4, ease: 'power2.out' },
      at + 0.07,
    )
  }
  if (navbar) timeline.from(navbar, { opacity: 0, y: -13, duration: 0.32 }, at + 0.15)
  if (info) timeline.from(info, { opacity: 0, y: 16, duration: 0.3 }, at + 0.18)
  if (controls.length) timeline.from(controls, { opacity: 0, y: 9, duration: 0.28 }, at + 0.22)
  if (enter) timeline.from(enter, { opacity: 0, y: 13, duration: 0.28 }, at + 0.26)
}

async function enterExplore(run: JourneyRun, coverReady: Promise<void>) {
  await waitAtMost(coverReady, 600)
  if (current !== run) return

  const previousScene = scenes.currentSceneId
  run.navigating = true
  scenes.selectScene(defaultScene.id)

  try {
    const failure = await router.push(explore)
    if (current !== run) return
    if (failure || router.currentRoute.value.name !== 'explore') {
      scenes.selectScene(previousScene)
      finish(run)
      return
    }

    await nextTick()
    const scene = document.querySelector<HTMLElement>('.scene-selector')
    const firstCover = scene?.querySelector<HTMLImageElement>('[data-scene-depth="background"] img')
    if (firstCover && !firstCover.complete) await waitAtMost(firstCover.decode(), 380)
    if (current !== run) return

    const timeline = run.timeline
    if (scene && timeline && !reducedMotion.value) {
      run.context?.add(() => drawExplore(timeline, scene))
    }
    timeline?.resume()
  } catch {
    if (current !== run) return
    if (router.currentRoute.value.name === 'home') scenes.selectScene(previousScene)
    finish(run)
  }
}

async function animate(run: JourneyRun, hero: HTMLElement, button: HTMLElement) {
  const city = new Image()
  city.src = defaultScene.cover
  const coverReady = city.decode().catch(() => undefined)
  // Start fetching the destination while the opening beat plays.
  void loadRouteLocation(router.resolve(explore)).catch(() => undefined)

  await nextTick()
  await waitAtMost(Promise.all([document.fonts.ready, coverReady]), 180)
  if (current !== run) return

  const stage = overlay.value
  const aperture = portal.value
  const sharp = preview.value
  const aura = rim.value
  const shade = dimmer.value
  const glow = halo.value
  const ring = wave.value
  const pulse = echo.value
  if (!stage || !aperture || !sharp || !shade) throw new Error('Page transition layers unavailable')

  const circle = button.querySelector<HTMLElement>('.hero__arrow') ?? button
  const heading = hero.querySelector<HTMLElement>('#home-title')
  const caption = hero.querySelector<HTMLElement>('.hero__content > p')
  const first = hero.querySelector<HTMLElement>('[data-vortex-phrase="first"]')
  const second = hero.querySelector<HTMLElement>('[data-vortex-phrase="second"]')
  const glyphs = Array.from(hero.querySelectorAll<HTMLElement>('[data-vortex-glyph]'))
  const firstGlyphs = glyphs.filter((glyph) => glyph.dataset.vortexGroup === 'first')
  const secondGlyphs = glyphs.filter((glyph) => glyph.dataset.vortexGroup === 'second')
  const clock = { seconds: 0, opening: 0 }
  const origin: VortexPoint = { x: 0, y: 0 }
  let farthestCorner = 0
  let buttonRadius = 31

  function draw() {
    if (!stage) return
    // The portal always starts on the real button circle and grows to the farthest corner.
    const radius = buttonRadius + (farthestCorner - buttonRadius) * clock.opening
    stage.style.setProperty('--journey-radius', `${radius.toFixed(2)}px`)
    if (reducedMotion.value) return

    frame.time = clock.seconds
    frame.gather = clamp((clock.seconds - gatherStart) / gatherSpan)
    if (aura) aura.style.transform = `translate(-50%, -50%) scale(${Math.max(0.01, radius / 90)})`
    if (clock.seconds >= 0.2 && clock.seconds < 1.6) {
      run.particles?.render(clock.seconds, origin, buttonRadius)
    }
  }

  function resize() {
    if (!stage) return
    const { clientWidth: width, clientHeight: height } = stage
    if (circle.isConnected) {
      const bounds = circle.getBoundingClientRect()
      frame.originX = (bounds.left + bounds.width / 2) / width
      frame.originY = (bounds.top + bounds.height / 2) / height
      buttonRadius = Math.max(12, Math.max(bounds.width, bounds.height) / 2)
      frame.radius = buttonRadius
    }
    origin.x = frame.originX * width
    origin.y = frame.originY * height
    farthestCorner =
      Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y)) + 2
    stage.style.setProperty('--journey-x', `${origin.x}px`)
    stage.style.setProperty('--journey-y', `${origin.y}px`)
    run.particles?.resize(width, height)
    draw()
  }

  if (!reducedMotion.value && canvas.value) {
    run.particles = createPageVortexParticles(
      canvas.value,
      glyphs,
      stage.clientWidth,
      stage.clientHeight,
    )
  }
  paintSoftPreview(city)
  void coverReady.then(() => {
    if (current === run) paintSoftPreview(city)
  })
  resize()
  window.addEventListener('resize', resize, { signal: run.abort.signal })

  run.context = gsap.context(() => {
    const timeline = gsap.timeline({ paused: true, onComplete: () => finish(run, true) })
    run.timeline = timeline

    if (reducedMotion.value) {
      if (heading) timeline.to(heading, { opacity: 0.2, duration: 0.16 }, 0)
      timeline.fromTo(aperture, { opacity: 0 }, { opacity: 1, duration: 0.16 }, 0)
      timeline.addPause(0.16, () => {
        run.sound.play('crystal-chime')
        void enterExplore(run, coverReady)
      })
      timeline.to(aperture, { opacity: 0, duration: 0.18 }, 0.16)
      return
    }

    timeline.to(
      clock,
      { seconds: journeyEnd, duration: journeyEnd, ease: 'none', onUpdate: draw },
      0,
    )

    // Button activation: press in, halo lights up, a pulse leaves the centre.
    timeline.to(circle, { scale: 0.94, duration: 0.18, ease: 'power2.out' }, 0)
    if (ring)
      timeline.fromTo(
        ring,
        { opacity: 0.7, scale: 0.8 },
        { opacity: 0, scale: 2.3, duration: 0.42, ease: 'power2.out' },
        0,
      )
    if (glow)
      timeline.fromTo(
        glow,
        { opacity: 0, scale: 0.6 },
        { opacity: 0.42, scale: 1, duration: 0.18, ease: 'power2.out' },
        0,
      )

    timeline.to(shade, { opacity: 0.42, duration: 1.4, ease: 'sine.inOut' }, 0.1)
    timeline.call(() => run.sound.play('particle-whoosh'), [], gatherStart)
    if (caption) timeline.to(caption, { opacity: 0, y: -6, duration: 0.4 }, 0.2)

    // 「你的世界」 retreats first and particle-izes; 「由你创造」 follows glyph by glyph.
    if (first) timeline.to(first, { scale: 0.86, y: -8, duration: 0.5, ease: 'sine.inOut' }, 0.12)
    if (second) timeline.to(second, { scale: 0.92, y: -5, duration: 0.42, ease: 'sine.inOut' }, 0.4)
    timeline.to(
      firstGlyphs,
      { opacity: 0, duration: 0.26, stagger: 0.03, ease: 'sine.inOut' },
      0.24,
    )
    timeline.to(
      secondGlyphs,
      { opacity: 0, duration: 0.22, stagger: 0.07, ease: 'sine.inOut' },
      0.44,
    )

    // Energy feedback while the particles are absorbed.
    if (glow)
      timeline.to(glow, { opacity: 0.95, scale: 1.22, duration: 0.62, ease: 'sine.inOut' }, 0.9)

    // Final energy pulse, then the button turns into the portal.
    if (pulse)
      timeline.fromTo(
        pulse,
        { opacity: 0.6, scale: 0.9 },
        { opacity: 0, scale: 2.7, duration: 0.25, ease: 'sine.out' },
        1.45,
      )
    timeline.to(circle, { scale: 1.04, duration: 0.12, ease: 'power2.out' }, 1.45)
    timeline.to(circle, { scale: 1, duration: 0.14, ease: 'sine.inOut' }, 1.57)

    timeline.call(() => run.sound.play('crystal-chime'), [], portalAt)
    timeline.fromTo(
      aperture,
      { opacity: 0 },
      { opacity: 1, duration: 0.1, ease: 'sine.out' },
      portalAt,
    )
    timeline.to(clock, { opening: 1, duration: 0.4, ease: 'power2.inOut' }, 1.62)
    timeline.fromTo(
      sharp,
      { opacity: 0, scale: 1.08 },
      { opacity: 1, scale: 1, duration: 0.44, ease: 'sine.inOut' },
      portalAt,
    )
    if (aura) {
      timeline.to(aura, { opacity: 0.8, duration: 0.14 }, portalAt)
      timeline.to(aura, { opacity: 0, duration: 0.34 }, 1.72)
    }
    if (glow) timeline.to(glow, { opacity: 0, scale: 1.6, duration: 0.3, ease: 'sine.out' }, 1.6)

    timeline.addPause(routeAt, () => {
      clock.opening = 1
      draw()
      void enterExplore(run, coverReady)
    })
    timeline.to(aperture, { opacity: 0, duration: 0.36, ease: 'sine.inOut' }, routeAt)
    timeline.to(shade, { opacity: 0, duration: 0.3 }, routeAt)
  })

  run.timeline?.play(0)
}

function start(hero: HTMLElement, button: HTMLElement) {
  if (current) return true
  if (router.currentRoute.value.name !== 'home') return false

  const sound = getAudioManager().beginUISoundSequence()
  const run: JourneyRun = { abort: new AbortController(), navigating: false, sound }
  current = run
  sound.play('home-tap')
  active.value = true
  reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  armFailsafe(run)
  void animate(run, hero, button).catch(() => {
    if (current !== run) return
    finish(run)
    if (router.currentRoute.value.name === 'home') {
      void router.push(explore).catch(() => undefined)
    }
  })
  return true
}

watch(
  () => router.currentRoute.value.fullPath,
  (path) => {
    if (current && !(current.navigating && path === router.resolve(explore).fullPath))
      finish(current)
  },
)

onBeforeUnmount(() => {
  if (current) finish(current)
})

defineExpose({ active, frame, start })
</script>

<template>
  <div
    v-if="active"
    ref="overlay"
    class="journey-overlay"
    :data-reduced="reducedMotion"
    aria-hidden="true"
  >
    <div ref="dimmer" class="journey-dimmer"></div>
    <div ref="portal" class="journey-portal">
      <canvas ref="previewBlur" class="journey-portal__soft"></canvas>
      <img ref="preview" :src="defaultScene.cover" alt="" class="journey-portal__image" />
      <div class="journey-portal__air"></div>
    </div>
    <template v-if="!reducedMotion">
      <div ref="halo" class="journey-halo"></div>
      <div ref="rim" class="journey-rim"></div>
      <div ref="wave" class="journey-wave"></div>
      <div ref="echo" class="journey-wave journey-wave--echo"></div>
      <canvas ref="canvas" class="journey-particles" data-journey-particles></canvas>
    </template>
  </div>
</template>

<style scoped>
.journey-overlay {
  position: fixed;
  z-index: 12;
  inset: 0;
  overflow: hidden;
  isolation: isolate;
  cursor: progress;
}

.journey-dimmer,
.journey-portal,
.journey-portal__soft,
.journey-portal__image,
.journey-portal__air,
.journey-particles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.journey-dimmer {
  opacity: 0;
  background: radial-gradient(ellipse at var(--journey-x) var(--journey-y), #1e102b30, #0d0918 80%);
}

.journey-portal {
  overflow: hidden;
  background: radial-gradient(ellipse at var(--journey-x) var(--journey-y), #222541, #0b101b 80%);
  clip-path: circle(var(--journey-radius, 0px) at var(--journey-x, 50%) var(--journey-y, 50%));
}

.journey-portal__image,
.journey-portal__soft {
  object-fit: cover;
  object-position: 50% 50%;
}

.journey-portal__image {
  opacity: 0;
}
.journey-portal__soft {
  visibility: hidden;
}
.journey-portal__air {
  background:
    linear-gradient(180deg, #070a1196, transparent 28%, transparent 57%, #080b13b8),
    radial-gradient(
      ellipse at var(--journey-x) var(--journey-y),
      #819acb14,
      #13152d25 64%,
      #0d1325a0
    );
}

.journey-wave,
.journey-rim,
.journey-halo {
  position: absolute;
  top: var(--journey-y, 50%);
  left: var(--journey-x, 50%);
  opacity: 0;
  translate: -50% -50%;
  border-radius: 50%;
  pointer-events: none;
}

.journey-wave {
  width: 64px;
  height: 64px;
  border: 1px solid #f3d7ffb9;
  box-shadow:
    0 0 24px #bc69db62,
    inset 0 0 13px #e2a6fd48;
}
.journey-wave--echo {
  border-color: #e894db8c;
}

.journey-halo {
  width: 190px;
  height: 190px;
  background: radial-gradient(circle, #f7d9ff5c 0%, #d58edb38 44%, #d58edb00 72%);
}

.journey-rim {
  width: 180px;
  height: 180px;
  translate: none;
  border: 1px solid #b4c5ff96;
  box-shadow:
    0 0 31px #a18cff7d,
    inset 0 0 32px #728fcb53;
}

.journey-overlay[data-reduced='true'] .journey-portal {
  opacity: 0;
}
.journey-overlay[data-reduced='true'] .journey-portal__image {
  opacity: 1;
}

@media (max-width: 820px) and (orientation: portrait) {
  .journey-portal__image,
  .journey-portal__soft {
    object-position: 67% 50%;
  }
}
</style>
