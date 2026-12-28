<script setup lang="ts">
import { AudioLines, Bookmark, Volume2, VolumeX } from '@lucide/vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAudioStore } from '../stores/audio'

import { useFocusStore } from '../stores/focus'
import { getSceneById } from '../data/scenes'
import { computed } from 'vue'
import { Timer } from '@lucide/vue'

const focus = useFocusStore()
const studio = computed(() =>
  route.name === 'studio' ? getSceneById(String(route.params.id)) : undefined,
)
function enterFocus() {
  if (!studio.value || focus.timer) return
  focus.prepare({
    sceneId: studio.value.id,
    settings: studio.value.defaultSettings,
    minutes: focus.minutes,
    goal: focus.goal,
    pomodoro: focus.cycle,
  })
}

const route = useRoute()
const audioStore = useAudioStore()
</script>

<template>
  <header :class="['site-header', { 'site-header--overlay': route.name === 'home' }]">
    <div class="site-header__inner container">
      <RouterLink :to="{ name: 'home' }" class="wordmark" aria-label="SoundScape 声境首页">
        <span v-if="route.name !== 'home'" class="wordmark__icon" aria-hidden="true">
          <AudioLines :size="19" />
        </span>
        <span>SoundScape</span>
      </RouterLink>

      <div class="site-header__tools">
        <nav class="site-nav" :class="{ 'studio-nav': studio }" aria-label="主导航">
          <RouterLink
            v-if="studio"
            class="studio-focus"
            to="/focus"
            :title="focus.timer ? '返回专注 · ' + focus.scene.title : '进入专注'"
            @click="enterFocus"
          >
            <Timer :size="16" aria-hidden="true" />{{ focus.timer ? '返回专注' : '进入专注' }}
          </RouterLink>
          <RouterLink
            v-else
            :to="{ name: 'explore' }"
            :class="[
              'site-nav__link',
              { 'is-active': route.name === 'explore' && !route.query.view },
            ]"
            :aria-current="route.name === 'explore' && !route.query.view ? 'page' : undefined"
          >
            场景探索
          </RouterLink>
          <RouterLink
            :to="{ name: 'explore', query: { view: 'favorites' } }"
            :class="['site-nav__saved', { 'is-active': route.query.view === 'favorites' }]"
            :aria-current="route.query.view === 'favorites' ? 'page' : undefined"
            aria-label="我的收藏"
          >
            <Bookmark :size="17" aria-hidden="true" />
            <span>我的收藏</span>
          </RouterLink>
        </nav>

        <button
          type="button"
          class="site-audio"
          :class="{ 'is-sounding': audioStore.sounding }"
          aria-haspopup="dialog"
          :aria-expanded="audioStore.panelOpen"
          aria-label="打开 Sound Preview 声音面板"
          @click="audioStore.setPanelOpen(!audioStore.panelOpen)"
        >
          <Volume2 v-if="audioStore.sounding" :size="17" aria-hidden="true" />
          <VolumeX v-else :size="17" aria-hidden="true" />
          <span>Sound Preview</span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.studio-focus {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid #f5eff84d;
  background: #100e1a59;
  backdrop-filter: blur(10px);
  color: #fff;
  white-space: nowrap;
  font-family: var(--font-display, 'Noto Serif SC', serif);
}
.studio-focus:hover {
  background: #ffffff24;
}
@media (max-width: 600px) {
  .site-header__tools:has(.studio-nav),
  .studio-nav {
    gap: 5px;
  }
  .studio-focus {
    font-size: 14px;
    padding: 0 10px;
  }
  .studio-focus svg {
    display: none;
  }
}
@media (max-width: 400px) {
  .site-header__inner:has(.studio-nav) .wordmark {
    font-size: 22px;
  }
  .site-header__inner:has(.studio-nav) .wordmark__icon {
    display: none;
  }
}
</style>
