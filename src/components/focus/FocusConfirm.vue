<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps<{ title: string; action: string }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-message"
    @cancel.prevent="emit('cancel')"
    @click.self="emit('cancel')"
  >
    <section>
      <h2 id="confirm-title">{{ title }}</h2>
      <p id="confirm-message"><slot /></p>
      <div>
        <button autofocus @click="emit('cancel')">取消</button>
        <button class="danger" @click="emit('confirm')">{{ action }}</button>
      </div>
    </section>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(380px, 92vw);
  padding: 0;
  color: inherit;
  border: 1px solid #ffffff26;
  border-radius: 18px;
  background: color-mix(in srgb, #090f13 92%, var(--tint));
}
dialog::backdrop {
  background: #03070990;
  backdrop-filter: blur(8px);
}
section {
  padding: 24px;
}
h2 {
  font-size: 19px;
  font-weight: 500;
}
p {
  margin: 12px 0 24px;
  color: #c7d2d2;
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
div {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
button {
  padding-inline: 18px;
  border-radius: 8px;
  background: #ffffff10;
}
.danger {
  color: #ffbfad;
  background: #ffad911a;
}
</style>
