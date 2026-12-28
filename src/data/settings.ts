import type { SceneIntensities, ScenePeriod, SceneSettings } from '../types/scene'

const keys = ['rainIntensity', 'windIntensity', 'lightIntensity'] as const
export const periods = [
  { value: 'dawn', label: '晨曦' },
  { value: 'dusk', label: '暮色' },
  { value: 'night', label: '深夜' },
] as const

// An omitted period keeps the original illustration, including all pre-existing works.
export function originalPeriod(id: string): ScenePeriod {
  return id === 'quiet-forest' ? 'dawn' : 'night'
}

export function periodLabel(id: string, settings: SceneSettings) {
  const value = settings.period ?? originalPeriod(id)
  return periods.find((p) => p.value === value)?.label
}

export function clampSetting(value: number) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
}

export function validSettings(value: unknown): value is SceneSettings {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    keys.every((key) => {
      const number = candidate[key]
      return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number <= 1
    }) &&
    (candidate.period === undefined || periods.some((p) => p.value === candidate.period))
  )
}

// Keep persisted data small, independent of the store, and compatible with the v1 format.
export function copySettings(settings: SceneSettings): SceneSettings {
  const copy: SceneSettings = {
    rainIntensity: clampSetting(settings.rainIntensity),
    windIntensity: clampSetting(settings.windIntensity),
    lightIntensity: clampSetting(settings.lightIntensity),
  }
  if (periods.some((p) => p.value === settings.period)) copy.period = settings.period
  return copy
}

export function readSettings(value: unknown): SceneSettings | null {
  if (!value || typeof value !== 'object') return null
  const fields = value as Partial<SceneIntensities>
  if (!keys.every((key) => Number.isFinite(fields[key]))) return null
  return copySettings(value as SceneSettings)
}

export function sameSettings(a: SceneSettings, b: SceneSettings): boolean {
  return a.period === b.period && keys.every((key) => a[key] === b[key])
}
