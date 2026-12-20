<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, X } from '@lucide/vue'
import { useFocusStore } from '../../stores/focus'
import { scenes } from '../../data/scenes'
import { validMinutes } from '../../focus/session'

const focus = useFocusStore()
const dialog = ref<HTMLDialogElement>()
const type = ref<'time' | 'scene' | 'goal'>('time')
const draft = ref('')
const custom = ref<number | string>(25)
const invalid = ref(false)
const emit = defineEmits<{ close: [] }>()
function open(which: typeof type.value) {
  if (focus.timer) return
  type.value = which
  draft.value = focus.goal
  custom.value = focus.minutes
  invalid.value = false
  dialog.value?.showModal()
}
function apply(minutes: number, sceneId = focus.scene.id) {
  if (!validMinutes(minutes)) {
    invalid.value = true
    return
  }
  const workName =
    type.value !== 'scene' && focus.selectedWork?.sceneId === sceneId
      ? focus.selectedWork.workName
      : undefined
  focus.prepare({
    minutes,
    sceneId,
    workName,
    goal: type.value === 'goal' ? draft.value : focus.goal,
    pomodoro: type.value !== 'time' && focus.cycle,
  })
  dialog.value?.close()
}
watch(
  () => focus.timer,
  (t) => {
    if (t) dialog.value?.close()
  },
)
defineExpose({ open })
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="focus-settings-title"
    @close="emit('close')"
    @click.self="dialog?.close()"
  >
    <div class="sheet">
      <header>
        <h2 id="focus-settings-title">
          {{ type === 'goal' ? '专注目标' : type === 'time' ? '专注时长' : '选择场景' }}
        </h2>
        <button type="button" aria-label="关闭" @click="dialog?.close()"><X :size="20" /></button>
      </header>
      <template v-if="type === 'scene'">
        <button
          v-for="s in scenes"
          :key="s.id"
          class="choice"
          type="button"
          :aria-pressed="s.id === focus.scene.id"
          @click="apply(focus.minutes, s.id)"
        >
          <img :src="s.cover" alt="" /><span
            >{{ s.title }}<small>{{ s.englishTitle }}</small></span
          ><Check v-if="s.id === focus.scene.id" :size="17" />
        </button>
      </template>
      <form v-else-if="type === 'goal'" @submit.prevent="apply(focus.minutes)">
        <label for="goal">这次想完成什么？</label>
        <input
          id="goal"
          v-model="draft"
          maxlength="60"
          placeholder="例如，复习数据结构第五章"
          autocomplete="off"
        />
        <div class="goal-actions">
          <small>{{ draft.length }} / 60</small
          ><button v-if="draft" type="button" @click="draft = ''">清空</button
          ><button class="apply" type="submit">保存目标</button>
        </div>
      </form>
      <form v-else novalidate @submit.prevent="apply(Number(custom))">
        <div class="presets">
          <button
            v-for="m in [15, 25, 45, 60]"
            :key="m"
            type="button"
            :aria-pressed="m === focus.minutes"
            :aria-label="m + ' 分钟'"
            @click="apply(m)"
          >
            {{ m }}
          </button>
        </div>
        <label for="duration">自定义时长（分钟）</label>
        <div class="custom">
          <input
            id="duration"
            v-model.number="custom"
            type="number"
            min="1"
            max="180"
            step="1"
            inputmode="numeric"
            :aria-invalid="invalid"
            @input="invalid = false"
          /><button type="submit" class="apply">确定</button>
        </div>
        <p v-if="invalid" role="alert">请输入 1 至 180 之间的整数</p>
      </form>
    </div>
  </dialog>
</template>
<style scoped>
dialog {
  padding: 0;
  border-radius: 18px;
  background: color-mix(in srgb, #090f13 91%, var(--tint));
  color: inherit;
  border: 1px solid #ffffff27;
  width: min(360px, 95vw);
  max-height: 94dvh;
}
dialog::backdrop {
  background: #03070980;
  backdrop-filter: blur(9px);
}
.sheet {
  padding: 16px 20px max(24px, env(safe-area-inset-bottom));
}
header,
.custom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
header button {
  width: 44px;
}
h2 {
  font-size: 18px;
  font-weight: 500;
}
.choice {
  justify-content: flex-start;
  gap: 15px;
  width: 100%;
  margin-top: 12px;
  text-align: left;
}
.choice img {
  width: 76px;
  height: 46px;
  object-fit: cover;
  border-radius: 6px;
}
.choice svg {
  margin-left: auto;
  color: var(--tint);
}
small,
label {
  display: block;
  color: #ffffffc9;
  font-size: 13px;
}
.presets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 16px 0 20px;
}
.presets button,
input {
  border: 1px solid #fff4;
  border-radius: 7px;
}
.presets button[aria-pressed='true'],
.apply {
  background: var(--tint);
  color: #0c1515;
}
.custom {
  margin-top: 10px;
}
#goal {
  width: 100%;
  margin: 12px 0 16px;
}
.goal-actions {
  display: flex;
  align-items: center;
  gap: 18px;
}
.goal-actions small {
  margin-right: auto;
}
input {
  padding: 0 12px;
  height: 44px;
  background: #080c1090;
  color: inherit;
  flex: 1;
  min-width: 0;
  font-size: 16px;
}
.apply {
  padding: 0 20px;
  border-radius: 7px;
}
p {
  margin-top: 10px;
  color: #ffbdab;
  font-size: 13px;
}
@media (max-width: 600px) {
  dialog {
    width: 100%;
    max-width: none;
    margin: auto 0 0;
    border-radius: 20px 20px 0 0;
  }
}
</style>
