import { computed, ref, watch } from 'vue'

const key = 'soundscape:reduce-motion:v1'
const system = window.matchMedia('(prefers-reduced-motion: reduce)')
export const systemReduced = ref(system.matches)
const optedIn = ref(readPreference())
const reduced = computed(() => systemReduced.value || optedIn.value)

function readPreference() {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

// A single preference drives Vue, the canvas renderers and the GSAP transitions.
export const motionPreference = new (class extends EventTarget {
  get matches() {
    return reduced.value
  }
})()

export function reduceMotion(enabled: boolean) {
  optedIn.value = enabled
  try {
    localStorage.setItem(key, enabled ? '1' : '0')
  } catch {
    // The switch still applies to this window.
  }
}

function syncSystem() {
  systemReduced.value = system.matches
}
function syncStorage(event: StorageEvent) {
  if (event.key === null || event.key === key) optedIn.value = readPreference()
}

watch(
  reduced,
  (still) => {
    document.documentElement.toggleAttribute('data-still', still)
    motionPreference.dispatchEvent(new Event('change'))
  },
  { immediate: true, flush: 'sync' },
)

system.addEventListener('change', syncSystem)
window.addEventListener('storage', syncStorage)
import.meta.hot?.dispose(() => {
  system.removeEventListener('change', syncSystem)
  window.removeEventListener('storage', syncStorage)
})
