<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { canWrite, createTitleInk } from '../effects/title/ink'
import { layoutTitle, type TitlePart } from '../effects/title/layouts'
import { titlePalettes } from '../effects/title/palettes'
import { titleStageKey } from '../effects/title/titleStage'
import type { ScenePreset } from '../types/scene'

/**
 * A scene's Chinese and English name as one composition. Its font size sets its size. Inside a
 * title stage it is written by light; without one it is plain text in the same places.
 * It is decorative: the page needs a real heading as well.
 */
const props = withDefaults(defineProps<{ scene: ScenePreset; upright?: 'auto' | 'never' }>(), {
  upright: 'auto',
})

const stage = inject(titleStageKey, null)
const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const inked = ref(false)
const portrait = matchMedia('(max-aspect-ratio: 4/5)')
const isPortrait = ref(portrait.matches)
const layout = computed(() =>
  layoutTitle(props.scene, props.upright === 'auto' && isPortrait.value),
)
const palette = computed(() => titlePalettes[props.scene.visualConfig.effect])

/** How far the baseline of the display font is from the top of a line as high as the font. */
const BASELINE = 0.8185
/** The same for the square that a Chinese character is drawn in. */
const SQUARE = 0.88

function placeText({ word, x, y, size }: TitlePart) {
  const top = (word ? y : y + SQUARE) - BASELINE * size
  return { left: `${x / size}em`, top: `${top / size}em`, fontSize: `${size}em` }
}

let remove: (() => void) | undefined

function enterStage() {
  const leave = remove
  remove = undefined
  inked.value = Boolean(
    stage && canvas.value?.getContext('2d') && root.value && canWrite(layout.value),
  )
  if (inked.value && stage && canvas.value && root.value)
    remove = stage.add(props.scene.id, {
      root: root.value,
      ink: createTitleInk(canvas.value, layout.value, palette.value),
      palette: palette.value,
    })
  // Only now, so that the stage sees one title take the place of the other.
  leave?.()
}

const turn = () => (isPortrait.value = portrait.matches)
watch([layout, palette], enterStage, { flush: 'post' })
onMounted(() => {
  portrait.addEventListener('change', turn)
  enterStage()
})
onBeforeUnmount(() => {
  portrait.removeEventListener('change', turn)
  remove?.()
})
</script>

<template>
  <div
    ref="root"
    class="scene-title"
    :class="{ 'is-inked': inked }"
    :style="{
      width: `${layout.width}em`,
      height: `${layout.height}em`,
      '--ink-top': `rgb(${palette.ink[0]})`,
      '--ink-foot': `rgb(${palette.ink[1]})`,
      '--ink-word': `rgb(${palette.word})`,
    }"
    aria-hidden="true"
  >
    <span
      v-for="(part, index) in layout.parts"
      :key="index"
      :class="['scene-title__part', { 'scene-title__part--word': part.word }]"
      :style="placeText(part)"
      data-title-part
      >{{ part.text }}</span
    >
    <canvas ref="canvas"></canvas>
  </div>
</template>

<style scoped>
.scene-title {
  position: relative;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
}

/* Quiet behind the writing, so that it reads on any picture. */
.scene-title::before {
  position: absolute;
  inset: -0.55em -0.7em;
  background: radial-gradient(ellipse 50% 50%, #04060b7a, #04060b40 48%, transparent);
  content: '';
}

.scene-title__part {
  position: absolute;
  font-family: var(--font-display);
  font-weight: 500;
  background: linear-gradient(180deg, var(--ink-top) 20%, var(--ink-foot) 104%);
  background-clip: text;
  color: transparent;
}

.scene-title__part--word {
  background: none;
  color: var(--ink-word);
  font-style: italic;
  font-weight: 400;
}

.scene-title canvas {
  position: absolute;
  top: -0.55em;
  left: -0.55em;
  width: calc(100% + 1.1em);
  height: calc(100% + 1.1em);
  pointer-events: none;
}

/* The canvas shows the title now. The text keeps its place for whatever measures it. */
.is-inked .scene-title__part {
  opacity: 0;
}
</style>
