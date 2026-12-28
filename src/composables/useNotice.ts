import { ref } from 'vue'

export interface Notice {
  id: number
  text: string
  tone: 'info' | 'error'
}

export function useNotice() {
  const notice = ref<Notice | null>(null)
  let sequence = 0

  function notify(text: string, tone: Notice['tone'] = 'info') {
    sequence += 1
    notice.value = { id: sequence, text, tone }
  }

  return { notice, notify }
}
