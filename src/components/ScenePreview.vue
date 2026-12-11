<script setup lang="ts">
import { ArrowUpRight, X } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { categoryLabels } from '../data/scenes'
import type { ScenePreset } from '../types/scene'

defineProps<{ scene: ScenePreset }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())

function closeFromBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) dialog.value?.close()
}
</script>

<template>
  <dialog
    ref="dialog"
    class="scene-preview"
    aria-labelledby="preview-title"
    @close="emit('close')"
    @click="closeFromBackdrop"
  >
    <div class="scene-preview__body">
      <div class="scene-preview__cover">
        <img :src="scene.cover" :style="{ objectPosition: scene.coverPosition }" alt="" />
        <button
          type="button"
          class="scene-preview__close"
          aria-label="关闭预览"
          @click="dialog?.close()"
        >
          <X :size="21" aria-hidden="true" />
        </button>
      </div>
      <div class="scene-preview__details">
        <div>
          <p class="scene-preview__category">{{ categoryLabels[scene.category] }}</p>
          <h2 id="preview-title">{{ scene.title }}</h2>
          <p class="scene-preview__description">{{ scene.description }}</p>
        </div>
        <RouterLink :to="{ name: 'studio', params: { id: scene.id } }" class="primary-button">
          进入工作台 <ArrowUpRight :size="18" aria-hidden="true" />
        </RouterLink>
      </div>
    </div>
  </dialog>
</template>
