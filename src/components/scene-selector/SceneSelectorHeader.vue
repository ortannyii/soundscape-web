<script setup lang="ts">
import {
  AudioLines,
  Bookmark,
  LayoutGrid,
  UserRound,
  Volume2,
  VolumeX,
  Timer,
  ChartColumn,
} from '@lucide/vue'
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import SessionLink from '../focus/SessionLink.vue'
import { useFocusEntry } from '../../composables/useFocusEntry'

defineProps<{
  studioRoute: string
  sounding: boolean
  panelOpen: boolean
  audioStatus: string
}>()

const emit = defineEmits<{ 'open-panel': [] }>()
const menu = ref<HTMLDetailsElement | null>(null)

function closeMenu() {
  if (menu.value?.open) {
    const focusWasInMenu = menu.value.contains(document.activeElement)
    menu.value.open = false
    if (focusWasInMenu) menu.value.querySelector('summary')?.focus()
  }
}

const { enterFromScene } = useFocusEntry()
function enterFocus(event: MouseEvent) {
  closeMenu()
  enterFromScene(event)
}

defineExpose({ closeMenu })
</script>

<template>
  <header class="selector-header">
    <RouterLink :to="{ name: 'home' }" class="selector-logo" aria-label="SoundScape 首页">
      <span class="selector-logo__icon"><AudioLines :size="20" aria-hidden="true" /></span>
      <span>SoundScape</span>
    </RouterLink>

    <nav class="selector-header__nav" aria-label="主导航">
      <RouterLink :to="{ name: 'home' }">Home</RouterLink>
      <RouterLink :to="{ name: 'explore' }" aria-current="page">Explore</RouterLink>
      <RouterLink :to="studioRoute">Studio</RouterLink>
      <RouterLink :to="{ name: 'collection' }">My Space</RouterLink>
    </nav>

    <div class="selector-header__tools">
      <SessionLink />
      <button
        type="button"
        class="selector-audio"
        :class="{ 'is-sounding': sounding }"
        :aria-label="audioStatus"
        aria-haspopup="dialog"
        :aria-expanded="panelOpen"
        :title="audioStatus"
        @click="emit('open-panel')"
      >
        <component :is="sounding ? Volume2 : VolumeX" :size="17" aria-hidden="true" />
        <span>Sound Preview</span>
      </button>
      <span class="visually-hidden" role="status">{{ audioStatus }}</span>

      <details ref="menu" class="selector-menu">
        <summary aria-label="打开我的声境菜单"><UserRound :size="18" aria-hidden="true" /></summary>
        <nav aria-label="我的声境菜单">
          <RouterLink :to="{ name: 'explore', query: { view: 'library' } }" @click="closeMenu">
            <LayoutGrid :size="17" aria-hidden="true" /> 场景列表
          </RouterLink>
          <RouterLink :to="{ name: 'explore', query: { view: 'favorites' } }" @click="closeMenu">
            <Bookmark :size="17" aria-hidden="true" /> 我的收藏
          </RouterLink>
          <RouterLink :to="{ name: 'collection' }" @click="closeMenu">
            <UserRound :size="17" aria-hidden="true" /> 我的声境
          </RouterLink>
          <RouterLink :to="{ name: 'focus' }" @click="enterFocus"
            ><Timer :size="17" aria-hidden="true" />专注模式</RouterLink
          >
          <RouterLink :to="{ name: 'analytics' }" @click="closeMenu"
            ><ChartColumn :size="17" aria-hidden="true" />专注统计</RouterLink
          >
        </nav>
      </details>
    </div>
  </header>
</template>
