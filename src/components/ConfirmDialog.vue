<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(
  defineProps<{
    heading: string
    message: string
    confirmText?: string
    cancelText?: string
  }>(),
  { confirmText: '确认', cancelText: '取消' },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()
const dialog = ref<HTMLDialogElement | null>(null)
let settled = false

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())

function finish(action: 'confirm' | 'cancel') {
  if (settled) return
  settled = true
  dialog.value?.close()
  if (action === 'confirm') emit('confirm')
  else emit('cancel')
}

function onClose() {
  if (settled) return
  settled = true
  emit('cancel')
}

function closeFromBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) finish('cancel')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    aria-labelledby="confirm-dialog-title"
    aria-describedby="confirm-dialog-message"
    @close="onClose"
    @click="closeFromBackdrop"
  >
    <div class="confirm-dialog__surface">
      <span class="confirm-dialog__icon" aria-hidden="true"><TriangleAlert :size="20" /></span>
      <h2 id="confirm-dialog-title">{{ heading }}</h2>
      <p id="confirm-dialog-message">{{ message }}</p>
      <div class="confirm-dialog__actions">
        <button type="button" class="secondary-button" @click="finish('cancel')">
          {{ cancelText }}
        </button>
        <button type="button" class="confirm-dialog__delete" @click="finish('confirm')">
          {{ confirmText }}
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.confirm-dialog {
  width: min(420px, calc(100vw - 34px));
  padding: 0;
  color: var(--text);
  background: #191625;
  border: 1px solid #4f4163;
  border-radius: 19px;
  box-shadow: 0 30px 100px #07060eac;
}

.confirm-dialog::backdrop {
  background: #090511c9;
  backdrop-filter: blur(9px);
}

.confirm-dialog__surface {
  display: grid;
  gap: 9px;
  padding: 24px;
}

.confirm-dialog__icon {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  color: #ffb7c8;
  background: #3a2030;
  border: 1px solid #ff9fb84d;
  border-radius: 50%;
}

.confirm-dialog h2 {
  margin-top: 3px;
  font-family: var(--font-display);
  font-size: 23px;
  font-weight: 500;
}

.confirm-dialog p {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.confirm-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 12px;
}

.confirm-dialog__delete {
  display: inline-flex;
  min-height: 47px;
  align-items: center;
  justify-content: center;
  padding: 0 18px;
  color: #ffd2dd;
  background: #40202f;
  border: 1px solid #ff9fb86b;
  border-radius: 10px;
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.04em;
  transition:
    background 160ms ease,
    border-color 160ms ease,
    transform 160ms ease;
}

.confirm-dialog__delete:hover {
  background: #54273c;
  border-color: #ffadc3a6;
  transform: translateY(-2px);
}
</style>
