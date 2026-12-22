<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Pencil, Target, X } from '@lucide/vue'
import { validDailyGoal } from '../../focus/session'
import { useFocusStore } from '../../stores/focus'

const props = defineProps<{ minutes: number }>()
const focus = useFocusStore()
const left = computed(() => Math.max(0, focus.dailyGoal - props.minutes))
const dialog = ref<HTMLDialogElement>()
const draft = ref<number | string>(focus.dailyGoal)
function edit() {
  draft.value = focus.dailyGoal
  dialog.value?.showModal()
}
function save() {
  if (!validDailyGoal(Number(draft.value))) return
  focus.setDailyGoal(Number(draft.value))
  dialog.value?.close()
}
</script>

<template>
  <section aria-label="今日目标进度">
    <button aria-label="修改每日目标" @click="edit">
      <Target :size="16" />每日目标 {{ focus.dailyGoal }} 分钟<Pencil :size="13" />
    </button>
    <progress
      :max="focus.dailyGoal"
      :value="Math.min(minutes, focus.dailyGoal)"
      aria-label="今日完成分钟数"
    />
    <span v-if="left">还差 {{ left }} 分钟</span>
    <span v-else><Check :size="16" />今日已达标</span>
  </section>
  <dialog ref="dialog" aria-labelledby="daily-title" @click.self="dialog?.close()">
    <form @submit.prevent="save">
      <header>
        <h2 id="daily-title">每日专注目标</h2>
        <button type="button" aria-label="关闭" @click="dialog?.close()"><X :size="18" /></button>
      </header>
      <label for="daily-goal">每天想专注多少分钟？</label>
      <div class="choices">
        <button
          v-for="n in [25, 60, 90, 120]"
          :key="n"
          type="button"
          :aria-pressed="draft === n"
          @click="draft = n"
        >
          {{ n }}
        </button>
      </div>
      <div class="custom">
        <input
          id="daily-goal"
          v-model.number="draft"
          type="number"
          min="1"
          max="1440"
          step="1"
          required
          inputmode="numeric"
        />
        <button class="action" type="submit">保存</button>
      </div>
      <small>可设置 1 至 1440 分钟，每天零点重新计算进度。</small>
    </form>
  </dialog>
</template>

<style scoped>
section,
span,
header,
.custom {
  display: flex;
  align-items: center;
  gap: 12px;
}
section {
  border-bottom: 1px solid #ffffff28;
  padding: 8px 0;
  margin-bottom: 32px;
  font-size: 14px;
  gap: 24px;
}
span,
section button {
  color: var(--tint);
  gap: 7px;
}
progress {
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 6px;
  border: none;
  overflow: hidden;
  border-radius: 6px;
  background: #ffffff1c;
}
progress::-webkit-progress-bar {
  background: transparent;
}
progress::-webkit-progress-value {
  background: var(--tint);
  border-radius: 6px;
}
progress::-moz-progress-bar {
  background: var(--tint);
}
dialog {
  color: inherit;
  border: 1px solid #ffffff26;
  border-radius: 18px;
  padding: 0;
  width: min(380px, 92vw);
  background: color-mix(in srgb, #090f13 92%, var(--tint));
}
dialog::backdrop {
  background: #03070990;
  backdrop-filter: blur(8px);
}
form {
  padding: 14px 22px 24px;
}
header {
  justify-content: space-between;
  margin-bottom: 12px;
}
header button {
  width: 44px;
}
h2 {
  font-size: 19px;
  font-weight: 500;
}
label {
  font-size: 14px;
}
small {
  display: block;
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.5;
  color: #c2cdcd;
}
.choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 12px 0;
}
.choices button,
input {
  border: 1px solid #ffffff35;
  border-radius: 7px;
}
.choices [aria-pressed='true'] {
  color: var(--tint);
  border-color: currentColor;
  background: #ffffff10;
}
input {
  flex: 1;
  min-width: 0;
  height: 46px;
  padding: 0 12px;
  background: #080c1090;
  color: inherit;
  font-size: 16px;
}
@media (max-width: 600px) {
  section {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 6px;
    font-size: 12px;
    padding: 4px 0 18px;
    margin-bottom: 22px;
  }
  progress {
    grid-column: 1/-1;
    grid-row: 2;
    width: 100%;
  }
  span {
    justify-self: end;
  }
}
</style>
