<script setup lang="ts">
import { AudioLines, Bookmark, Compass, LibraryBig, Volume2, VolumeX } from '@lucide/vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAudioStore } from '../stores/audio'

const route = useRoute()
const audioStore = useAudioStore()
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
        <span v-if="route.name !== 'home'" class="wordmark__icon" aria-hidden="true">
          <AudioLines :size="19" />
        </span>
        <span class="wordmark__name">SoundScape</span>
      </RouterLink>

      <div class="site-header__tools">
        <nav class="site-nav" aria-label="主导航">
          <RouterLink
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
