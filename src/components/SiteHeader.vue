<script setup lang="ts">
import { AudioLines, Bookmark, Compass, LibraryBig, Timer, Volume2, VolumeX } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import SessionLink from './focus/SessionLink.vue'
import { getSceneById } from '../data/scenes'
import { useAudioStore } from '../stores/audio'
import { useFocusEntry } from '../composables/useFocusEntry'

const route = useRoute()
const audioStore = useAudioStore()
const { focus, enterFromScene } = useFocusEntry()
const studio = computed(() =>
  route.name === 'studio' ? getSceneById(String(route.params.id)) : undefined,
)
</script>

<template>
  <header
    :class="[
      'site-header',
      {
        'site-header--overlay': route.name === 'home' || route.name === 'studio',
        'site-header--home': route.name === 'home',
        'site-header--studio': route.name === 'studio',
      },
    ]"
  >
    <div class="site-header__inner container">
      <RouterLink :to="{ name: 'home' }" class="wordmark" aria-label="SoundScape 声境首页">
        <span v-if="route.name !== 'home' || focus.timer" class="wordmark__icon" aria-hidden="true">
          <AudioLines :size="19" />
        </span>
        <span class="wordmark__name">SoundScape</span>
      </RouterLink>

      <div class="site-header__tools">
        <SessionLink v-if="!studio" />
        <nav class="site-nav" :class="{ 'studio-nav': studio }" aria-label="主导航">
          <RouterLink
            v-if="studio"
            class="studio-focus"
            to="/focus"
            :title="focus.timer ? '返回专注 · ' + focus.scene.title : '进入专注'"
            @click="enterFromScene($event, studio)"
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
            aria-label="场景探索"
            title="场景探索"
          >
            <Compass :size="17" aria-hidden="true" class="site-nav__icon" />
            <span class="site-nav__text">场景探索</span>
          </RouterLink>
          <RouterLink
            :to="{ name: 'collection' }"
            :class="['site-nav__link', { 'is-active': route.name === 'collection' }]"
            :aria-current="route.name === 'collection' ? 'page' : undefined"
            aria-label="我的声境"
            title="我的声境"
          >
            <LibraryBig :size="17" aria-hidden="true" class="site-nav__icon" />
            <span class="site-nav__text">我的声境</span>
          </RouterLink>
          <RouterLink
            :to="{ name: 'explore', query: { view: 'favorites' } }"
            :class="['site-nav__saved', { 'is-active': route.query.view === 'favorites' }]"
            :aria-current="route.query.view === 'favorites' ? 'page' : undefined"
            aria-label="我的收藏"
            title="我的收藏"
          >
            <Bookmark :size="17" aria-hidden="true" class="site-nav__icon" />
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
@media (min-width: 361px) and (max-width: 420px) {
  .site-header__inner:has(.studio-nav) .wordmark {
    font-size: 22px;
  }
  .site-header__inner:has(.studio-nav) .wordmark__icon {
    display: none;
  }
}
.site-header--home .wordmark__icon {
  display: none;
}
@media (max-width: 1040px) {
  .site-header__inner:has(.session-link) .site-audio span {
    display: none;
  }
}
@media (max-width: 480px) {
  .site-header__inner:has(.session-link) .wordmark__name {
    display: none;
  }
  .site-header__inner:has(.session-link) .wordmark__icon {
    display: grid;
  }
  .site-header__tools:has(.session-link) {
    gap: 5px;
  }
}
</style>
