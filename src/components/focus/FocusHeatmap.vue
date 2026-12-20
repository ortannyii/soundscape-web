<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useFocusStore } from '../../stores/focus'
import { dailyMinutes } from '../../focus/session'

const focus = useFocusStore()
const root = ref<HTMLElement>()
const weeks = ref(26)
const selected = defineModel<number | null>({ required: true })
const hovered = ref<number | null>(null)
const cursor = ref(focus.today)
const resize = new ResizeObserver(([entry]) => {
  weeks.value = entry.contentRect.width >= 930 ? 52 : entry.contentRect.width >= 510 ? 26 : 13
})
onMounted(() => {
  if (root.value) resize.observe(root.value)
})
onBeforeUnmount(() => resize.disconnect())
const days = computed(() => {
  const offset = (new Date(focus.today).getDay() + 6) % 7
  return dailyMinutes(focus.records, focus.today, (weeks.value - 1) * 7 + offset + 1)
})
const current = computed(
  () =>
    days.value.find((d) => d.day === (hovered.value ?? selected.value)) ??
    days.value[days.value.length - 1],
)
const months = computed(() => {
  const labels: { column: number; name: string }[] = []
  days.value.forEach(({ day }, i) => {
    const d = new Date(day)
    // Prefer the next month label when the first visible month spans only one week.
    if ((!i && d.getDate() <= 17) || d.getDate() === 1) {
      const column = Math.floor(i / 7) + 1
      if (
        (!labels.length || column - labels[labels.length - 1].column >= 2) &&
        column < weeks.value
      )
        labels.push({ column, name: d.getMonth() + 1 + '月' })
    }
  })
  return labels
})
watch(days, (list) => {
  if (!list.some((d) => d.day === cursor.value)) cursor.value = focus.today
  if (selected.value && selected.value < list[0].day) selected.value = null
})
function level(m: number) {
  return m >= 90 ? 4 : m >= 50 ? 3 : m >= 25 ? 2 : m > 0 ? 1 : 0
}
function navigate(e: KeyboardEvent, i: number) {
  const steps: Record<string, number> = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }
  if (!(e.key in steps)) return
  e.preventDefault()
  root.value?.querySelectorAll<HTMLButtonElement>('.cells button')[i + steps[e.key]]?.focus()
}
function focusDay(day: number) {
  cursor.value = day
  hovered.value = day
}
const describe = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
}).format
</script>
<template>
  <section ref="root" class="activity" :style="{ '--weeks': weeks }">
    <header>
      <h2>专注热力图</h2>
      <span>近 {{ weeks }} 周 · {{ days.filter((d) => d.minutes).length }} 天有记录</span>
    </header>
    <div class="cal">
      <div class="months">
        <span v-for="m in months" :key="m.column" :style="{ gridColumn: m.column + ' / span 2' }">{{
          m.name
        }}</span>
      </div>
      <div class="labels"><span>一</span><span>三</span><span>五</span><span>日</span></div>
      <div
        class="cells"
        role="group"
        aria-label="每日专注分钟数，可用方向键移动，按回车筛选记录"
        @mouseleave="hovered = null"
      >
        <button
          v-for="(d, i) in days"
          :key="d.day"
          :tabindex="cursor === d.day ? 0 : -1"
          :class="{ today: d.day === focus.today }"
          :data-level="level(d.minutes)"
          :aria-label="describe(d.day) + '，' + d.minutes + ' 分钟'"
          :aria-pressed="selected === d.day"
          @mouseenter="hovered = d.day"
          @focus="focusDay(d.day)"
          @blur="hovered = null"
          @keydown="navigate($event, i)"
          @click="selected = selected === d.day ? null : d.day"
        ></button>
      </div>
    </div>
    <footer>
      <span role="status">{{ describe(current.day) }} · {{ current.minutes }} 分钟</span>
      <div aria-label="颜色从浅到深分别为 0、1 到 24、25 到 49、50 到 89、90 分钟及以上">
        少<i v-for="n in 5" :key="n" :data-level="n - 1"></i>多
      </div>
    </footer>
  </section>
</template>
<style scoped>
.activity {
  background: #e9f9ff09;
  border: 1px solid #e9f9ff20;
  border-radius: 16px;
  padding: 22px 24px;
  margin: 18px 0;
  --gap: clamp(2px, 0.32vw, 5px);
}
header,
footer,
footer div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
h2 {
  font-size: 16px;
  font-weight: 500;
  color: #f5f9fa;
}
.activity {
  font-size: 12px;
  color: #c2cdcd;
}
.cal {
  display: grid;
  grid-template-columns: 22px 1fr;
  grid-template-rows: 24px auto;
  margin: 18px 0 14px;
}
.months,
.cells {
  grid-column: 2;
  display: grid;
  grid-template-columns: repeat(var(--weeks), 1fr);
  gap: var(--gap);
}
.months span {
  white-space: nowrap;
}
.labels,
.cells {
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  grid-auto-flow: column;
}
.labels {
  align-items: center;
  gap: var(--gap);
  line-height: 1;
}
.labels span:nth-child(2) {
  grid-row: 3;
}
.labels span:nth-child(3) {
  grid-row: 5;
}
.labels span:nth-child(4) {
  grid-row: 7;
}
.cells button {
  min-height: 0;
  display: block;
  min-width: 0;
  width: 100%;
  aspect-ratio: 1;
  position: relative;
}
[data-level] {
  border-radius: 3px;
  background: #ffffff10;
}
[data-level='1'] {
  background: color-mix(in srgb, var(--tint) 28%, #101d23);
}
[data-level='2'] {
  background: color-mix(in srgb, var(--tint) 51%, #101d23);
}
[data-level='3'] {
  background: color-mix(in srgb, var(--tint) 75%, #101d23);
}
[data-level='4'] {
  background: var(--tint);
}
.cells button.today {
  box-shadow: inset 0 0 0 1px var(--tint);
}
.cells button:is(:hover, :focus-visible, [aria-pressed='true']) {
  outline: 1px solid white;
  outline-offset: 1px;
}
footer div {
  gap: 4px;
}
i {
  width: 12px;
  height: 12px;
}
@media (max-width: 600px) {
  .activity {
    padding: 16px;
  }
  header span,
  footer {
    font-size: 11px;
  }
}
</style>
