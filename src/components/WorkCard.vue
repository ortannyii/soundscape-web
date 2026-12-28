<script setup lang="ts">
import { ArrowUpRight, CloudRain, CloudSnow, Pencil, Sun, Timer, Trash2, Wind } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { getSceneById } from '../data/scenes'
import { periodLabel } from '../data/settings'
import type { Work } from '../types/work'
import { formatTimestamp } from '../works/works'
import SceneLighting from './studio/SceneLighting.vue'

const props = defineProps<{ work: Work; timerActive: boolean; current: boolean }>()
const emit = defineEmits<{ edit: [work: Work]; remove: [work: Work]; focus: [work: Work] }>()
const scene = computed(() => getSceneById(props.work.sceneId))
const snow = computed(() => scene.value?.visualConfig.effect === 'snow')
const percent = (value: number) => Math.round(value * 100)
</script>

<template>
  <article v-if="scene" class="work-card" :style="{ '--work-accent': scene.theme.accent }">
    <div class="work-card__cover">
      <img
        :src="scene.cover"
        loading="lazy"
        :style="{
          objectPosition: scene.coverPosition,
          filter: 'brightness(' + (0.7 + 0.5 * work.settings.lightIntensity) + ')',
        }"
        alt=""
      />
      <SceneLighting :scene-id="scene.id" :settings="work.settings" />
      <div class="scrim"></div>
      <div class="cover-top">
        <span class="scene-label"
          >{{ scene.title }} · {{ periodLabel(scene.id, work.settings) }}</span
        >
        <button
          type="button"
          class="edit"
          title="重命名"
          :aria-label="`重命名作品《${work.name}》`"
          @click="emit('edit', work)"
        >
          <Pencil :size="15" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="remove"
          title="删除作品"
          :aria-label="`删除作品《${work.name}》`"
          @click="emit('remove', work)"
        >
          <Trash2 :size="16" aria-hidden="true" />
        </button>
      </div>
      <h3 class="work-card__name" :title="work.name">{{ work.name }}</h3>
      <p class="work-card__time">更新于 {{ formatTimestamp(work.updatedAt) }}</p>
    </div>
    <div class="work-card__body">
      <ul class="settings" aria-label="保存的场景参数">
        <li>
          <component :is="snow ? CloudSnow : CloudRain" :size="15" aria-hidden="true" />
          {{ snow ? '降雪' : '降雨' }} {{ percent(work.settings.rainIntensity) }}%
        </li>
        <li>
          <Wind :size="15" aria-hidden="true" />风力 {{ percent(work.settings.windIntensity) }}%
        </li>
        <li>
          <Sun :size="15" aria-hidden="true" />光照 {{ percent(work.settings.lightIntensity) }}%
        </li>
      </ul>
      <div class="work-card__actions">
        <RouterLink
          :to="{ name: 'studio', params: { id: scene.id }, query: { work: work.id } }"
          class="work-card__open"
        >
          打开工作台 <ArrowUpRight :size="16" aria-hidden="true" />
        </RouterLink>
        <button
          v-if="!timerActive || current"
          type="button"
          class="focus-now"
          @click="emit('focus', work)"
        >
          <Timer :size="15" aria-hidden="true" />{{ current ? '返回专注' : '进入专注' }}
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.work-card {
  --surface: color-mix(in srgb, var(--work-accent) 6%, #090c13);
  min-width: 0;
  background: var(--surface);
  border: 1px solid #ffffff20;
  border-radius: 20px;
  overflow: hidden;
  box-shadow: 0 12px 32px #0002;
  transition:
    border-color 220ms ease,
    transform 220ms ease;
}
.work-card:focus-within,
.work-card:hover {
  border-color: color-mix(in srgb, var(--work-accent) 55%, transparent);
}
.work-card__cover {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: end;
  min-height: 224px;
  aspect-ratio: 1.68;
  width: 100%;
  padding: 16px 20px 14px;
  overflow: hidden;
}
.work-card__cover img,
.scrim {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.work-card__cover img {
  transition: transform 800ms ease;
}
.scrim {
  background: linear-gradient(
    180deg,
    #03050942,
    transparent 27%,
    #02050c52 52%,
    #070b12e8 95%,
    var(--surface)
  );
}
.cover-top,
.work-card__name,
.work-card__time {
  position: relative;
  color: #fffcfa;
}
.cover-top,
.work-card__actions,
.settings,
li {
  display: flex;
  align-items: center;
}
.cover-top {
  gap: 7px;
  margin-bottom: auto;
}
.scene-label,
.cover-top button {
  background: #080e1880;
  border: 1px solid #ffffff42;
  border-radius: 40px;
  color: white;
  backdrop-filter: blur(10px);
}
.scene-label {
  margin-right: auto;
  padding: 6px 12px;
  font-size: 12px;
}
.cover-top button {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
}
.cover-top .edit:hover {
  background: #38444d;
}
.cover-top .remove:hover {
  background: #7e3c51;
}
.work-card__name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
  overflow: hidden;
  font: 500 clamp(23px, 2.3vw, 32px)/1.3 var(--font-display);
  text-shadow: 0 2px 16px #0009;
}
.work-card__time {
  margin-top: 8px;
  font-size: 12px;
  color: #e4e6edc7;
  font-variant-numeric: tabular-nums;
}
.work-card__body {
  padding: 0 20px 18px;
}
.settings {
  justify-content: space-between;
  flex-wrap: wrap;
  font-size: 12px;
  gap: 8px;
  color: #e0e3ea;
  list-style: none;
  margin: 0;
  padding: 6px 0 17px;
  font-variant-numeric: tabular-nums;
}
.settings li {
  gap: 5px;
}
.settings svg {
  color: var(--work-accent);
}
.work-card__actions {
  gap: 10px;
  border-top: 1px solid #ffffff1c;
  padding-top: 14px;
  justify-content: space-between;
}
.work-card__open,
.focus-now {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  gap: 7px;
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
}
.work-card__open {
  color: #f6f6ff;
}
.work-card__open:hover {
  color: var(--work-accent);
}
.focus-now {
  border: none;
  color: #0b1118;
  background: var(--work-accent);
  padding: 0 18px;
  border-radius: 24px;
}
.focus-now:hover {
  filter: brightness(1.1);
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .work-card:hover {
    transform: translateY(-3px);
  }
  .work-card:hover .work-card__cover img {
    transform: scale(1.04);
  }
}
@media (max-width: 740px) {
  .cover-top button {
    width: 40px;
    height: 40px;
  }
  .work-card__cover {
    padding: 13px 15px;
  }
  .work-card__body {
    padding: 0 15px 14px;
  }
  .settings {
    font-size: 11px;
    gap: 4px;
  }
  .settings li {
    gap: 4px;
  }
  .work-card__open,
  .focus-now {
    font-size: 14px;
    min-height: 44px;
  }
  .focus-now {
    padding: 0 14px;
  }
}
</style>
