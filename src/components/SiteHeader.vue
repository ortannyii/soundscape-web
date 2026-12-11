<script setup lang="ts">
import { AudioLines, Bookmark } from '@lucide/vue'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()
</script>

<template>
  <header :class="['site-header', { 'site-header--overlay': route.name === 'home' }]">
    <div class="site-header__inner container">
      <RouterLink :to="{ name: 'home' }" class="wordmark" aria-label="SoundScape 声境首页">
        <span class="wordmark__icon" aria-hidden="true"><AudioLines :size="19" /></span>
        <span>SoundScape</span>
      </RouterLink>

      <nav class="site-nav" aria-label="主导航">
        <RouterLink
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
    </div>
  </header>
</template>
