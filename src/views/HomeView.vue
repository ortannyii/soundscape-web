<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { inject, ref } from 'vue'
import { RouterLink } from 'vue-router'
import HeroAtmosphere from '../components/HeroAtmosphere.vue'
import { pageJourneyKey } from '../engines/pageJourney'

const hero = ref<HTMLElement | null>(null)
const journey = inject(pageJourneyKey)
const phrases = [
  { group: 'first', glyphs: [...'你的世界，'] },
  { group: 'second', glyphs: [...'由你创造。'] },
] as const
const buttonHovered = ref(false)
const buttonFocused = ref(false)

function enterButton(event: PointerEvent) {
  buttonHovered.value = event.pointerType !== 'touch'
}

function focusButton(event: FocusEvent) {
  buttonFocused.value = (event.currentTarget as HTMLElement).matches(':focus-visible')
}

function explore(event: MouseEvent, navigate: (event: MouseEvent) => Promise<unknown>) {
  const link = event.currentTarget
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(link instanceof HTMLElement)
  ) {
    void navigate(event)
    return
  }

  if (hero.value && journey?.start(hero.value, link)) {
    event.preventDefault()
  } else {
    void navigate(event)
  }
}
</script>

<template>
  <section
    ref="hero"
    class="hero"
    aria-labelledby="home-title"
    :data-journey-active="journey?.active.value"
  >
    <HeroAtmosphere
      :burst="!journey?.active.value && (buttonHovered || buttonFocused)"
      :journey="journey?.frame"
    />
    <div class="hero__veil"></div>
    <div class="hero__inner container">
      <div class="hero__content">
        <h1 id="home-title" aria-label="你的世界，由你创造。">
          <span
            v-for="phrase in phrases"
            :key="phrase.group"
            class="hero__phrase"
            :data-vortex-phrase="phrase.group"
            aria-hidden="true"
            ><span
              v-for="(glyph, index) in phrase.glyphs"
              :key="index"
              :data-vortex-group="phrase.group"
              data-vortex-glyph
              >{{ glyph }}</span
            ></span
          >
        </h1>
        <p lang="en">Create a world you can hear.</p>
        <RouterLink v-slot="{ href, navigate }" :to="{ name: 'explore' }" custom>
          <a
            :href="href"
            class="hero__button"
            :aria-disabled="journey?.active.value || undefined"
            @click="explore($event, navigate)"
            @pointerenter="enterButton"
            @pointerleave="buttonHovered = false"
            @pointercancel="buttonHovered = false"
            @focus="focusButton"
            @blur="buttonFocused = false"
          >
            <span class="hero__arrow">
              <ArrowRight :size="28" :stroke-width="1.8" aria-hidden="true" />
            </span>
            <span class="hero__label">探索场景</span>
          </a>
        </RouterLink>
      </div>
    </div>
  </section>
</template>
