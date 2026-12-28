import { onScopeDispose } from 'vue'
import { FAVORITES_KEY, useFavoritesStore } from '../stores/favorites'
import { useWorksStore } from '../stores/works'
import { WORKS_STORAGE_KEY } from '../works/works'

export function useLibrarySync() {
  const works = useWorksStore()
  const favorites = useFavoritesStore()
  function sync(event: StorageEvent | PageTransitionEvent) {
    const key = 'key' in event ? event.key : null
    if (!key || key === WORKS_STORAGE_KEY) works.refresh()
    if (!key || key === FAVORITES_KEY) favorites.refresh()
  }
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', sync)
  onScopeDispose(() => {
    window.removeEventListener('storage', sync)
    window.removeEventListener('pageshow', sync)
  })
}
