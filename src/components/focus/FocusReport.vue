<script setup lang="ts">
import { ref } from 'vue'
import { Download, Image as ImageIcon, X } from '@lucide/vue'
import { useFocusStore } from '../../stores/focus'
import { renderReport } from '../../focus/report'
const focus = useFocusStore()
const props = defineProps<{ days: number }>()
const dialog = ref<HTMLDialogElement>()
const canvas = ref<HTMLCanvasElement>()
const error = ref(false)
const result = ref<Awaited<ReturnType<typeof renderReport>>>()
async function preview() {
  if (!dialog.value || !canvas.value) return
  result.value = undefined
  error.value = false
  dialog.value.showModal()
  try {
    result.value = await renderReport(canvas.value, focus.records, focus.today, props.days)
  } catch {
    error.value = true
  }
}
function save() {
  const info = result.value
  if (!canvas.value || !info) return
  canvas.value.toBlob((blob) => {
    if (!blob) {
      error.value = true
      return
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = info.filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }, 'image/png')
}
</script>
<template>
  <button class="report-button" aria-haspopup="dialog" @click="preview">
    <ImageIcon :size="17" />生成报告
  </button>
  <dialog ref="dialog" aria-label="专注报告预览" @click.self="dialog?.close()">
    <div class="sheet">
      <header>
        <h2>专注报告</h2>
        <button aria-label="关闭报告" @click="dialog?.close()"><X :size="20" /></button>
      </header>
      <canvas v-show="result" ref="canvas" role="img" :aria-label="result?.description"></canvas>
      <p v-if="error" role="alert">报告生成失败，请检查场景图片后重试。</p>
      <p v-else-if="!result" role="status">正在生成报告…</p>
      <p v-else>仅包含统计数据，不显示任务内容。</p>
      <button v-if="result" class="action" @click="save"><Download :size="17" />保存图片</button>
    </div>
  </dialog>
</template>
<style scoped>
.report-button {
  color: var(--tint);
  font-size: 14px;
}
dialog {
  padding: 0;
  border-radius: 18px;
  max-width: 94vw;
  max-height: 96dvh;
  border: 1px solid #ffffff33;
  color: inherit;
  background: #0c151a;
}
dialog::backdrop {
  background: #020508ad;
  backdrop-filter: blur(12px);
}
.sheet {
  padding: 8px 20px 20px;
  text-align: center;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
h2 {
  font-weight: 500;
  font-size: 17px;
}
header button {
  width: 44px;
}
canvas {
  display: block;
  width: clamp(210px, min(76vw, 56dvh), 460px);
  border-radius: 9px;
}
p {
  font-size: 12px;
  color: #ced6d5;
  margin: 13px 0;
}
.action {
  width: 100%;
}
</style>
