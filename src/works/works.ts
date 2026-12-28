import { readSettings } from '../data/settings.ts'
export { clampSetting, copySettings, validSettings } from '../data/settings.ts'
import type { Work } from '../types/work'

export const WORKS_STORAGE_KEY = 'soundscape:works:v1'
export const WORK_NAME_LIMIT = 30

export type WorkSort = 'updated' | 'created' | 'name'

export interface WorkQuery {
  query?: string
  sceneId?: string
  sort?: WorkSort
}

export function cleanWorkName(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function workNameError(value: string): string | null {
  const name = cleanWorkName(value)
  if (!name) return '请填写作品名称'
  if (name.length > WORK_NAME_LIMIT) return `作品名称不能超过 ${WORK_NAME_LIMIT} 个字`
  return null
}

function readTime(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function readWork(value: unknown, resolveScene: (id: string) => string | undefined): Work | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Record<string, unknown>
  if (typeof item.id !== 'string' || !item.id.trim()) return null
  if (typeof item.name !== 'string' || typeof item.sceneId !== 'string') return null
  const name = cleanWorkName(item.name)
  const sceneId = resolveScene(item.sceneId)
  const settings = readSettings(item.settings)
  if (!name || !sceneId || !settings) return null
  const created = readTime(item.createdAt)
  const updated = readTime(item.updatedAt)
  const createdAt = created ?? updated
  const updatedAt = updated ?? created
  if (createdAt === null || updatedAt === null) return null
  return {
    id: item.id.trim(),
    name: name.slice(0, WORK_NAME_LIMIT),
    sceneId,
    settings,
    createdAt,
    updatedAt: Math.max(createdAt, updatedAt),
  }
}

export function parseWorks(
  raw: string | null,
  resolveScene: (id: string) => string | undefined,
): Work[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const works: Work[] = []
  const seen = new Set<string>()
  for (const item of data) {
    const work = readWork(item, resolveScene)
    if (!work || seen.has(work.id)) continue
    seen.add(work.id)
    works.push(work)
  }
  return works
}

export function selectWorks(
  works: readonly Work[],
  { query = '', sceneId = 'all', sort = 'updated' }: WorkQuery = {},
): Work[] {
  const needle = query.trim().toLocaleLowerCase()
  const list = works.filter((work) => {
    if (sceneId !== 'all' && work.sceneId !== sceneId) return false
    return !needle || work.name.toLocaleLowerCase().includes(needle)
  })
  return list.sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'zh-CN')
    if (sort === 'created') {
      return b.createdAt - a.createdAt || a.name.localeCompare(b.name, 'zh-CN')
    }
    return b.updatedAt - a.updatedAt || a.name.localeCompare(b.name, 'zh-CN')
  })
}

export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
