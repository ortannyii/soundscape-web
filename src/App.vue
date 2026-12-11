<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'

const route = useRoute()
const mainContent = ref<HTMLElement | null>(null)

watch(
  () => route.path,
  async () => {
    await nextTick()
    mainContent.value?.focus({ preventScroll: true })
  },
)
</script>

<template>
  <a class="skip-link" href="#main-content" @click.prevent="mainContent?.focus()">跳到主要内容</a>
  <SiteHeader />
  <main id="main-content" ref="mainContent" tabindex="-1">
    <RouterView />
  </main>
</template>
