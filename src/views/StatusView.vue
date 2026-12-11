<script setup lang="ts">
import { ArrowRight, AudioLines } from '@lucide/vue'
import { RouterLink } from 'vue-router'

defineProps<{ title: string; message: string }>()
</script>

<template>
  <section class="status-page container">
    <AudioLines :size="30" aria-hidden="true" />
    <h1>{{ title }}</h1>
    <p>{{ message }}</p>
    <RouterLink :to="{ name: 'explore' }" class="primary-button">
      场景探索 <ArrowRight :size="17" aria-hidden="true" />
    </RouterLink>
  </section>
</template>
