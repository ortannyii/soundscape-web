<script setup lang="ts">
import { Pause, Timer, Coffee } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { formatTime } from '../../focus/session'
import { useFocusStore } from '../../stores/focus'

const focus = useFocusStore()
const state = computed(() => (!focus.running ? '已暂停' : focus.resting ? '休息中' : '专注中'))
</script>

<template>
  <RouterLink
    v-if="focus.timer"
    class="session-link"
    to="/focus"
    :aria-label="'返回计时，' + state + '，剩余 ' + formatTime(focus.remaining)"
    :title="focus.scene.title + ' · ' + state"
    :style="{ '--tone': focus.scene.theme.accent }"
  >
    <component
      :is="!focus.running ? Pause : focus.resting ? Coffee : Timer"
      :size="15"
      aria-hidden="true"
    />
    {{ formatTime(focus.remaining) }}
  </RouterLink>
</template>

<style scoped>
.session-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 13px;
  color: var(--tone);
  background: #091018c9;
  border: 1px solid color-mix(in srgb, var(--tone) 40%, transparent);
  border-radius: 100px;
  font:
    500 13px/1 Inter,
    sans-serif;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.session-link:hover {
  border-color: var(--tone);
}
@media (max-width: 600px) {
  .session-link {
    font-size: 12px;
    gap: 4px;
    padding: 0 8px;
    min-height: 36px;
  }
}
</style>
