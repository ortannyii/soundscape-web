<script setup lang="ts">
import { ArrowUpRight, CloudRain, CloudSnow, Pencil, Sun, Trash2, Wind } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { getSceneById } from '../data/scenes'
import type { Work } from '../types/work'
import { formatTimestamp } from '../works/works'

const props = defineProps<{ work: Work }>()
const emit = defineEmits<{ edit: [work: Work]; remove: [work: Work] }>()

const scene = computed(() => getSceneById(props.work.sceneId))
const snow = computed(() => scene.value?.visualConfig.effect === 'snow')
const percent = (value: number) => Math.round(value * 100)
</script>

<template>
  <article v-if="scene" class="work-card" :style="{ '--work-accent': scene.theme.accent }">
    <div class="work-card__cover">
      <img :src="scene.cover" :style="{ objectPosition: scene.coverPosition }" alt="" />
      <div class="work-card__scrim"></div>
      <span class="work-card__scene">{{ scene.title }}</span>
    </div>

    <div class="work-card__body">
      <h3 class="work-card__name">{{ work.name }}</h3>
      <p class="work-card__time">更新于 {{ formatTimestamp(work.updatedAt) }}</p>

      <ul class="work-card__settings" aria-label="保存的场景参数">
        <li>
          <CloudSnow v-if="snow" :size="14" aria-hidden="true" />
          <CloudRain v-else :size="14" aria-hidden="true" />
          {{ snow ? '降雪' : '降雨' }} {{ percent(work.settings.rainIntensity) }}%
        </li>
        <li>
          <Wind :size="14" aria-hidden="true" />风力 {{ percent(work.settings.windIntensity) }}%
        </li>
        <li>
          <Sun :size="14" aria-hidden="true" />光照 {{ percent(work.settings.lightIntensity) }}%
        </li>
      </ul>

      <div class="work-card__actions">
        <RouterLink
          :to="{ name: 'studio', params: { id: work.sceneId }, query: { work: work.id } }"
          class="work-card__open"
        >
          打开工作台 <ArrowUpRight :size="16" aria-hidden="true" />
        </RouterLink>
        <button
          type="button"
          class="work-card__tool"
          :aria-label="`重命名作品《${work.name}》`"
          @click="emit('edit', work)"
        >
          <Pencil :size="15" aria-hidden="true" /> 重命名
        </button>
        <button
          type="button"
          class="work-card__tool work-card__tool--danger"
          :aria-label="`删除作品《${work.name}》`"
          @click="emit('remove', work)"
        >
          <Trash2 :size="15" aria-hidden="true" /> 删除
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.work-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  transition:
    border-color 180ms ease,
    transform 180ms ease;
}

.work-card:hover {
  border-color: #746288;
  transform: translateY(-3px);
}

.work-card__cover {
  position: relative;
  overflow: hidden;
  aspect-ratio: 1.8;
  background: #252034;
}

.work-card__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 320ms ease;
}

.work-card:hover .work-card__cover img {
  transform: scale(1.03);
}

.work-card__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #0b081280 0%, transparent 45%, #0b081299 100%);
  pointer-events: none;
}

.work-card__scene {
  position: absolute;
  bottom: 12px;
  left: 13px;
  padding: 5px 9px;
  color: #fff;
  background: #1a1429bb;
  border: 1px solid #fff5;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 560;
  backdrop-filter: blur(8px);
}

.work-card__body {
  display: grid;
  gap: 9px;
  padding: 16px 17px 17px;
}

.work-card__name {
  font-size: 19px;
  font-weight: 660;
  line-height: 1.35;
  letter-spacing: -0.035em;
  overflow-wrap: anywhere;
}

.work-card__time {
  color: #a99bbd;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.work-card__settings {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.work-card__settings li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  color: #d9cdea;
  background: #211b30;
  border: 1px solid #3a3149;
  border-radius: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.work-card__settings svg {
  color: var(--work-accent, #cdbce9);
}

.work-card__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: 3px;
  padding-top: 12px;
  border-top: 1px solid #2a2437;
}

.work-card__open {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  margin-right: auto;
  padding: 0 12px;
  color: #1b1624;
  background: var(--work-accent, var(--accent));
  border-radius: 9px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  transition:
    filter 160ms ease,
    transform 160ms ease;
}

.work-card__open:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.work-card__tool {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 4px;
  padding: 0 7px;
  color: #bfb1d3;
  background: transparent;
  border: 0;
  border-radius: 8px;
  font-size: 12px;
}

.work-card__tool:hover {
  color: #f5efff;
  background: #2a2239;
}

.work-card__tool--danger:hover {
  color: #ffc2d0;
  background: #3a2030;
}
</style>
