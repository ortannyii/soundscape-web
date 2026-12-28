import { copySettings, validSettings } from '../data/settings'
import type { SceneSettings } from '../types/scene'

// Drafts belong to a tab, never to another tab's copy of the same saved work.
function key(sceneId: string, workId: string | null) {
  return 'soundscape:draft:v1:' + sceneId + ':' + (workId ?? '')
}

export function readDraft(sceneId: string, workId: string | null): SceneSettings | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key(sceneId, workId)) ?? 'null')
    return validSettings(value) ? copySettings(value) : null
  } catch {
    return null
  }
}

export function writeDraft(sceneId: string, workId: string | null, settings: SceneSettings | null) {
  try {
    if (settings)
      sessionStorage.setItem(key(sceneId, workId), JSON.stringify(copySettings(settings)))
    else sessionStorage.removeItem(key(sceneId, workId))
    return true
  } catch {
    return false
  }
}
