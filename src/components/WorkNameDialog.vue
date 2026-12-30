<script setup lang="ts">
import { X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { WORK_NAME_LIMIT, cleanWorkName, workNameError } from '../works/works'

const props = withDefaults(
  defineProps<{
    heading: string
    hint?: string
    initialName?: string
    confirmText?: string
  }>(),
  { initialName: '', hint: '', confirmText: '保存' },
)

const emit = defineEmits<{ submit: [name: string]; close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const name = ref(props.initialName)
const error = ref('')

const count = computed(() => cleanWorkName(name.value).length)
const tooLong = computed(() => count.value > WORK_NAME_LIMIT)

onMounted(() => {
  dialog.value?.showModal()
  void nextTick(() => {
    input.value?.focus()
    input.value?.select()
  })
})
onBeforeUnmount(() => dialog.value?.close())

function close() {
  dialog.value?.close()
}

function closeFromBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) close()
}

function onInput() {
  if (error.value) error.value = ''
}

function submit() {
  const message = workNameError(name.value)
  if (message) {
    error.value = message
    input.value?.focus()
    return
  }
  emit('submit', cleanWorkName(name.value))
}
</script>

<template>
  <dialog
    ref="dialog"
    class="work-dialog"
    aria-labelledby="work-dialog-title"
    @close="emit('close')"
    @click="closeFromBackdrop"
  >
    <form class="work-dialog__surface" @submit.prevent="submit">
      <header class="work-dialog__head">
        <div>
          <h2 id="work-dialog-title">{{ heading }}</h2>
          <p v-if="hint" class="work-dialog__hint">{{ hint }}</p>
        </div>
        <button type="button" class="work-dialog__close" aria-label="关闭" @click="close">
          <X :size="19" aria-hidden="true" />
        </button>
      </header>

      <label class="work-dialog__label" for="work-name">
        <span>作品名称</span>
        <span class="work-dialog__count" :class="{ 'is-over': tooLong }">
          {{ count }}/{{ WORK_NAME_LIMIT }}
        </span>
      </label>
      <input
        id="work-name"
        ref="input"
        v-model="name"
        :class="['work-dialog__input', { 'is-invalid': error }]"
        name="work-name"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="给这个声境起个名字"
        :aria-invalid="Boolean(error)"
        :aria-describedby="error ? 'work-name-error' : undefined"
        @input="onInput"
      />
      <p v-if="error" id="work-name-error" class="work-dialog__error" role="alert">{{ error }}</p>

      <footer class="work-dialog__actions">
        <button type="button" class="secondary-button" @click="close">取消</button>
        <button type="submit" class="primary-button">{{ confirmText }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.work-dialog {
  width: min(480px, calc(100vw - 34px));
  padding: 0;
  color: var(--text);
  background: #191625;
  border: 1px solid #4f4163;
  border-radius: 19px;
  box-shadow: 0 30px 100px #07060eac;
}

.work-dialog::backdrop {
  background: #090511c9;
  backdrop-filter: blur(9px);
}

.work-dialog__surface {
  display: grid;
  gap: 10px;
  padding: 24px;
}

.work-dialog__head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
}

.work-dialog__head h2 {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 500;
  line-height: 1.2;
}

.work-dialog__hint {
  margin-top: 7px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.65;
}

.work-dialog__close {
  display: grid;
  flex: 0 0 34px;
  height: 34px;
  margin: -4px -6px 0 0;
  place-items: center;
  padding: 0;
  color: #c9bbdd;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 50%;
}

.work-dialog__close:hover {
  color: #f5efff;
  background: #2b223b;
  border-color: #4b3d61;
}

.work-dialog__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
  color: #e4d8f4;
  font-size: 13px;
}

.work-dialog__count {
  color: #a99bbd;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.work-dialog__count.is-over {
  color: #ffb0c4;
}

.work-dialog__input {
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  color: var(--text);
  background: #120f1c;
  border: 1px solid #3f3452;
  border-radius: 10px;
  outline: none;
  font-size: 15px;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.work-dialog__input::placeholder {
  color: #8c7fa1;
}

.work-dialog__input:focus {
  border-color: #b79ce5;
  box-shadow: 0 0 0 2px #b79ce529;
}

.work-dialog__input.is-invalid {
  border-color: #d97995;
}

.work-dialog__input.is-invalid:focus {
  box-shadow: 0 0 0 2px #d9799533;
}

.work-dialog__error {
  margin-top: -4px;
  color: #ffb0c4;
  font-size: 12.5px;
  line-height: 1.5;
}

.work-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}
</style>
