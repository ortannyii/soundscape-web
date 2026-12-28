<script setup lang="ts">
import { motionPreference as motion } from '../../composables/motion'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { use, graphic, type ECharts } from 'echarts/core'
import { TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { scenes } from '../../data/scenes'
import { useFocusStore } from '../../stores/focus'
import type { dailyMinutes } from '../../focus/session'

use([TooltipComponent, SVGRenderer])
const props = defineProps<{ daily: ReturnType<typeof dailyMinutes> }>()
const focus = useFocusStore()
const daily = computed(() => props.daily)
const breakdown = computed(() => {
  const start = daily.value[0].day
  const end = new Date(focus.today).setHours(24, 0, 0, 0)
  return scenes
    .map((scene) => ({
      name: scene.title,
      value: focus.records.reduce(
        (s, r) =>
          s +
          (r.sceneId === scene.id && r.completedAt >= start && r.completedAt < end ? r.minutes : 0),
        0,
      ),
      itemStyle: { color: scene.theme.accent },
    }))
    .sort((a, b) => b.value - a.value)
})
const total = computed(() => daily.value.reduce((a, d) => a + d.minutes, 0))
const trend = ref<HTMLDivElement>()
const pie = ref<HTMLDivElement>()
let lineChart: ECharts | undefined
let circleChart: ECharts | undefined
const label = { color: '#bccac9', fontSize: 11 }
const tip = {
  confine: true,
  backgroundColor: '#10191e',
  borderColor: '#445353',
  textStyle: { color: '#f1f5f6', fontSize: 13 },
}
function render() {
  const color = focus.scene.theme.accent
  const animation = !motion.matches
  lineChart?.setOption({
    animation,
    animationDuration: 580,
    grid: { left: 38, bottom: 28, top: 18, right: 24 },
    tooltip: { ...tip, trigger: 'axis', valueFormatter: (v: number) => v + ' 分钟' },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: daily.value.map((d) => d.label),
      axisLabel: { ...label, hideOverlap: true, showMinLabel: true, showMaxLabel: true },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitNumber: 3,
      axisLabel: label,
      splitLine: { lineStyle: { color: '#ffffff1c' } },
    },
    series: [
      {
        type: 'line',
        name: '专注时长',
        data: daily.value.map((d) => d.minutes),
        smooth: 0.2,
        smoothMonotone: 'x',
        itemStyle: { color },
        symbol: 'circle',
        symbolSize: 6,
        showSymbol: daily.value.length === 7,
        lineStyle: { width: 2.5 },
        areaStyle: {
          color: new graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color },
            { offset: 1, color: color + '00' },
          ]),
          opacity: 0.32,
        },
      },
    ],
  })
  circleChart?.setOption({
    animation,
    animationDuration: 620,
    tooltip: { ...tip, trigger: 'item', formatter: '{b} · {c} 分钟 ({d}%)' },
    series: [
      {
        type: 'pie',
        radius: ['71%', '88%'],
        label: { show: false },
        padAngle: breakdown.value.filter((s) => s.value).length > 1 ? 3 : 0,
        data: breakdown.value.filter((s) => s.value),
        emphasis: { scaleSize: 3 },
      },
    ],
  })
}
function resize() {
  if (!trend.value?.clientWidth || !pie.value?.clientWidth) return
  for (const chart of [lineChart, circleChart]) {
    if (!chart) continue
    const el = chart.getDom()
    if (el.clientWidth !== chart.getWidth() || el.clientHeight !== chart.getHeight()) chart.resize()
  }
}
const observer = new ResizeObserver(resize)
onMounted(async () => {
  const [{ createTrendChart }, { createPreferenceChart }] = await Promise.all([
    import('./trendChart'),
    import('./preferenceChart'),
  ])
  if (!trend.value || !pie.value) return
  lineChart = createTrendChart(trend.value)
  circleChart = createPreferenceChart(pie.value)
  observer.observe(trend.value)
  observer.observe(pie.value)
  motion.addEventListener('change', render)
  render()
})
watch([daily, breakdown, () => focus.scene.id], render, { flush: 'post' })
onBeforeUnmount(() => {
  observer.disconnect()
  motion.removeEventListener('change', render)
  lineChart?.dispose()
  circleChart?.dispose()
})
</script>
<template>
  <div class="plots">
    <section>
      <h3>专注趋势 <small>分钟</small></h3>
      <div
        ref="trend"
        class="trend"
        role="img"
        :aria-label="daily.map((d) => d.label + ' ' + d.minutes + ' 分钟').join('，')"
      ></div>
    </section>
    <section>
      <h3>场景偏好 <small>按专注时长</small></h3>
      <div class="mix">
        <div class="donut">
          <div ref="pie" class="pie" aria-hidden="true"></div>
          <span>{{ total }}<small>分钟</small></span>
        </div>
        <div>
          <p v-for="s in breakdown" :key="s.name">
            <i :style="{ backgroundColor: s.itemStyle.color }"></i>{{ s.name
            }}<strong>{{ total ? Math.round((s.value / total) * 100) : 0 }}%</strong>
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
<style scoped>
.plots {
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  gap: 18px;
}
section {
  background: #e9f9ff09;
  border: 1px solid #e9f9ff20;
  border-radius: 16px;
  padding: 24px;
  min-width: 0;
}
h3 {
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 18px;
}
small {
  font-size: 12px;
  font-weight: 400;
  color: #bfcece;
  margin-left: 6px;
}
.trend,
.mix {
  height: 188px;
}
.mix {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4%;
}
.mix > div + div {
  flex: 1;
}
.donut {
  position: relative;
  display: grid;
  place-items: center;
  width: 48%;
  max-width: 190px;
  aspect-ratio: 1;
}
.pie {
  position: absolute;
  inset: 0;
}
.donut span {
  text-align: center;
  font-size: clamp(19px, 2.1vw, 28px);
  pointer-events: none;
}
.donut small {
  display: block;
  margin: 3px 0 0;
}
.mix p {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  margin: 18px 0;
  white-space: nowrap;
}
i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
strong {
  margin-left: auto;
  font-weight: 500;
}
@media (max-width: 940px) {
  .plots {
    grid-template-columns: 1fr;
  }
  .mix {
    justify-content: center;
    gap: 8%;
  }
  .mix > div + div {
    max-width: 250px;
  }
}
@media (max-width: 540px) {
  section {
    padding: 16px;
  }
  .mix,
  .trend {
    height: 150px;
  }
  .mix {
    gap: 4%;
  }
  .mix p {
    font-size: 12px;
    gap: 5px;
  }
  .donut {
    width: 44%;
  }
}
</style>
