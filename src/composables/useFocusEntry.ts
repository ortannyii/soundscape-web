import { useFocusStore } from '../stores/focus'
import { useSceneStore } from '../stores/scene'
import { useWorksStore } from '../stores/works'
import type { ScenePreset, SceneSettings } from '../types/scene'
import type { Work } from '../types/work'

// All entry points keep the current time, goal and mode. A running or paused
// timer always takes precedence, even if it was created by another tab.
export function useFocusEntry() {
  const focus = useFocusStore()
  const scenes = useSceneStore()
  const works = useWorksStore()

  function prepare(sceneId: string, settings: SceneSettings, work?: Work) {
    const prepared = focus.prepare({
      sceneId,
      settings,
      workId: work?.id,
      workName: work?.name,
      minutes: focus.minutes,
      goal: focus.goal,
      pomodoro: focus.cycle,
    })
    return prepared || Boolean(focus.timer)
  }

  function enterFromScene(event: MouseEvent, scene: ScenePreset = scenes.currentScene) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return
    const work = scenes.activeWorkId ? works.getWork(scenes.activeWorkId) : undefined
    if (scene.id !== scenes.currentSceneId || (work && work.sceneId !== scene.id)) {
      prepare(scene.id, scene.defaultSettings)
    } else {
      prepare(scene.id, scenes.settings, work)
    }
  }

  function enterFromWork(work: Work) {
    return prepare(work.sceneId, work.settings, work)
  }

  return { focus, enterFromScene, enterFromWork }
}
