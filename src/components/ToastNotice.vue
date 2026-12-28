<script setup lang="ts">
import { CircleCheck, TriangleAlert } from '@lucide/vue'
import { onBeforeUnmount, onMounted } from 'vue'

const props = withDefaults(defineProps<{ text: string; tone?: 'info' | 'error' }>(), {
  tone: 'info',
})
const emit = defineEmits<{ close: [] }>()

let timer: number | undefined

onMounted(() => {
  timer = window.setTimeout(() => emit('close'), props.tone === 'error' ? 4800 : 3200)
})
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <Teleport to="body">
    <p
      class="toast-notice"
      :class="{ 'toast-notice--error': tone === 'error' }"
      :role="tone === 'error' ? 'alert' : 'status'"
    >
      <TriangleAlert v-if="tone === 'error'" :size="16" aria-hidden="true" />
      <CircleCheck v-else :size="16" aria-hidden="true" />
      <span>{{ text }}</span>
    </p>
  </Teleport>
</template>

<style scoped>
.toast-notice {
  position: fixed;
  z-index: 90;
  pointer-events: none;
  overflow-wrap: anywhere;
  width: max-content;
  left: 50%;
  top: max(90px, calc(70px + env(safe-area-inset-top)));
  translate: -50% 0;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  max-width: min(92vw, 460px);
  margin: 0;
  padding: 11px 16px;
  color: #f4f0fb;
  background: #1d1829f2;
  border: 1px solid #d9c8f55c;
  border-radius: 12px;
  box-shadow: 0 18px 46px #05030b99;
  font-size: 13px;
  line-height: 1.5;
  animation: toast-arrive 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.toast-notice svg {
  flex-shrink: 0;
  color: #cbb2ff;
}

.toast-notice--error {
  border-color: #ff9fb866;
}

.toast-notice--error svg {
  color: #ffb0c4;
}

@keyframes toast-arrive {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}

@media (max-width: 720px) {
  .toast-notice {
    top: max(70px, calc(62px + env(safe-area-inset-top)));
    padding: 8px 14px;
  }
}
</style>
