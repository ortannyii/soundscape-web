<script setup lang="ts">
import { computed, ref, defineAsyncComponent, watch } from 'vue'
import { useRouter, RouterLink } from 'vue-router'
import { AudioLines, ArrowLeft, ArrowUpRight, Timer, ChevronLeft, ChevronRight } from '@lucide/vue'
import { useFocusStore } from '../stores/focus'
import { getSceneById } from '../data/scenes'
import { dailyMinutes, formatTime, localDay, type FocusRecord } from '../focus/session'
import '../styles/focus.css'
import FocusHeatmap from '../components/focus/FocusHeatmap.vue'
import FocusReport from '../components/focus/FocusReport.vue'

const FocusCharts = defineAsyncComponent(() => import('../components/focus/FocusCharts.vue'))
const router = useRouter()
const focus = useFocusStore()
const days = ref(7)
const daily = computed(() => dailyMinutes(focus.records, focus.today, days.value))
const page = ref(1)
const filterDay = ref<number | null>(null)
const history = computed(() =>
  filterDay.value === null
    ? focus.records
    : focus.records.filter((r) => localDay(r.completedAt) === filterDay.value),
)
const pageSize = 6
const pages = computed(() => Math.ceil(history.value.length / pageSize))
const rows = computed(() => history.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const today = computed(() =>
  focus.records.reduce(
    (sum, r) => sum + (localDay(r.completedAt) === focus.today ? r.minutes : 0),
    0,
  ),
)
const total = computed(() => focus.records.reduce((sum, r) => sum + r.minutes, 0))
const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
watch([filterDay, () => focus.records.length], () => (page.value = 1))
function again(r: FocusRecord) {
  if (focus.prepare(r)) void router.push({ name: 'focus' })
}
</script>
<template>
  <div
    class="focus-stats"
    :style="{
      '--tint': focus.scene.theme.accent,
      '--photo': 'url(' + focus.scene.cover + ')',
      '--night': focus.scene.theme.background,
    }"
  >
    <header class="focus-top">
      <RouterLink class="wordmark" to="/" aria-label="SoundScape 首页"
        ><AudioLines :size="20" />SoundScape</RouterLink
      >
      <RouterLink to="/focus"><ArrowLeft :size="16" />返回专注</RouterLink>
    </header>
    <div class="report">
      <div class="row intro">
        <h1>专注统计</h1>
        <RouterLink v-if="focus.timer" to="/focus" class="ongoing"
          ><Timer :size="17" />{{
            !focus.running ? '已暂停' : focus.resting ? '休息中' : '专注中'
          }}
          · {{ formatTime(focus.remaining) }}</RouterLink
        >
      </div>
      <p v-if="focus.storageError" role="status">本地存储不可用，当前仅展示本次打开期间的记录。</p>
      <template v-if="focus.records.length">
        <dl>
          <div>
            <dt>今日专注</dt>
            <dd>{{ today }}<small>分钟</small></dd>
          </div>
          <div>
            <dt>累计专注</dt>
            <dd>{{ total }}<small>分钟</small></dd>
          </div>
          <div>
            <dt>完成次数</dt>
            <dd>{{ focus.records.length }}<small>次</small></dd>
          </div>
        </dl>
        <div class="row period">
          <h2>近 {{ days }} 天</h2>
          <div class="period-tools">
            <FocusReport v-if="daily.some((d) => d.minutes)" :days="days" />
            <div role="group" aria-label="选择统计范围">
              <button v-for="n in [7, 30]" :key="n" :aria-pressed="days === n" @click="days = n">
                {{ n }} 天
              </button>
            </div>
          </div>
        </div>
        <FocusCharts v-if="daily.some((d) => d.minutes)" :daily="daily" />
        <p v-else class="local">近 {{ days }} 天暂无完成记录</p>
        <FocusHeatmap v-model="filterDay" />
        <div class="row history">
          <h2>
            {{
              filterDay === null
                ? '全部记录'
                : new Date(filterDay).toLocaleDateString('zh-CN') + ' 的记录'
            }}
          </h2>
          <span v-if="filterDay === null">按完成时间排序</span>
          <button v-else @click="filterDay = null">查看全部</button>
        </div>
        <p v-if="!history.length" class="local">当天没有完成的专注</p>
        <article v-for="r in rows" :key="r.id">
          <img :src="getSceneById(r.sceneId)?.cover" alt="" />
          <div>
            <h3>{{ r.goal || r.workName || getSceneById(r.sceneId)?.title }}</h3>
            <div v-if="r.goal || r.pomodoro" class="metadata">
              {{ getSceneById(r.sceneId)?.title
              }}{{ r.pomodoro ? ' · 番茄钟第 ' + r.round + ' 轮' : '' }}
            </div>
            <time :datetime="new Date(r.completedAt).toISOString()">{{
              date.format(r.completedAt)
            }}</time>
          </div>
          <span>{{ r.minutes }} 分钟</span>
          <button v-if="!focus.timer" @click="again(r)">再来一次<ArrowUpRight :size="16" /></button>
        </article>
        <div v-if="pages > 1" class="pager">
          <button aria-label="上一页" :disabled="page === 1" @click="page--">
            <ChevronLeft :size="18" />
          </button>
          <span>{{ page }} / {{ pages }}</span>
          <button aria-label="下一页" :disabled="page === pages" @click="page++">
            <ChevronRight :size="18" />
          </button>
        </div>
      </template>
      <section v-else class="empty">
        <Timer :size="36" :stroke-width="1.4" />
        <h2>{{ focus.timer ? '第一轮专注还未结束' : '还没有完成的专注' }}</h2>
        <p>完成一轮专注后，你可以在这里查看时长、场景偏好和历史记录。</p>
        <RouterLink to="/focus" class="action"
          >{{ focus.timer ? '返回计时' : '开始首次专注' }}<ArrowUpRight :size="18"
        /></RouterLink>
      </section>
      <p class="local">记录仅保存在当前浏览器中</p>
    </div>
  </div>
</template>
<style scoped>
.focus-stats {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: 100dvh;
  padding: env(safe-area-inset-top) clamp(20px, 5.7vw, 105px) max(46px, env(safe-area-inset-bottom));
  color: #f5f9fa;
  background: var(--night);
}
.focus-stats::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: -30px;
  background:
    linear-gradient(135deg, #050d10bd, #080b10cf),
    var(--photo) center/cover;
  filter: blur(24px);
}
.report {
  max-width: 1120px;
  margin: clamp(24px, 5vh, 72px) auto 0;
}
.row,
article,
article button,
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.intro {
  flex-wrap: wrap;
}
h1 {
  font-size: clamp(28px, 3.3vw, 48px);
  letter-spacing: 0.03em;
  font-weight: 500;
}
h2 {
  font-size: 20px;
  font-weight: 500;
}
dl {
  margin: 30px 0 32px;
  padding: 28px 0;
  border-block: 1px solid #ffffff28;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}
dl div + div {
  border-left: 1px solid #fff2;
  padding-left: 15%;
}
dt,
.history span,
time,
.local {
  font-size: 13px;
  color: #c2cdcd;
}
dd {
  font-size: clamp(26px, 3.2vw, 43px);
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
}
small {
  margin-left: 8px;
  font-size: 13px;
}
.period {
  margin-bottom: 16px;
}
.period,
.period-tools {
  flex-wrap: wrap;
}
.period-tools {
  display: flex;
  gap: 16px;
  align-items: center;
}
.period [role='group'] button {
  width: 72px;
  border-radius: 7px;
  font-size: 14px;
}
.period [aria-pressed='true'] {
  background: var(--tint);
  color: #112121;
}
.history {
  margin: 34px 0 18px;
}
article {
  border-top: 1px solid #ffffff24;
  justify-content: flex-start;
  gap: 18px;
  padding: 16px 0;
}
article img {
  width: 88px;
  aspect-ratio: 1.7;
  object-fit: cover;
  border-radius: 7px;
}
article h3 {
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 4px;
  overflow-wrap: anywhere;
}
.metadata {
  color: #becdcc;
  font-size: 12px;
  margin-bottom: 4px;
}
article span {
  margin-left: auto;
  font-size: 14px;
  white-space: nowrap;
}
article button,
.ongoing {
  font-size: 14px;
  color: var(--tint);
  white-space: nowrap;
}
article button {
  margin-left: 5%;
}
.pager {
  justify-content: center;
}
.pager button {
  width: 44px;
}
.pager button:disabled {
  opacity: 0.4;
  cursor: default;
}
.empty {
  text-align: center;
  margin: clamp(62px, 16vh, 200px) 0;
}
.empty > svg {
  color: var(--tint);
}
.empty h2 {
  margin: 20px 0 12px;
  font-size: clamp(22px, 2vw, 32px);
}
.empty p {
  margin: 0 auto 28px;
  color: #d4dbdb;
  line-height: 1.8;
  font-size: 15px;
  text-wrap: balance;
}
.local {
  text-align: center;
  margin-top: 36px;
}
@media (max-width: 600px) {
  .focus-stats {
    padding-inline: 16px;
  }
  dl div + div {
    padding-left: 10%;
  }
  dl {
    padding: 20px 0;
    margin: 22px 0;
  }
  dd {
    font-size: 22px;
    word-break: break-word;
  }
  small {
    display: block;
    margin: 2px 0;
    font-size: 12px;
  }
  article {
    gap: 8px;
  }
  article img {
    width: 52px;
    height: 40px;
  }
  article h3 {
    font-size: 14px;
  }
  article button,
  article span {
    font-size: 12px;
    margin-left: auto;
  }
  article button {
    gap: 3px;
  }
  time {
    font-size: 11px;
  }
}
@media (max-width: 400px) {
  .period-tools {
    gap: 8px;
  }
  .period [role='group'] button {
    width: 51px;
  }
  .period h2,
  .history h2 {
    font-size: 16px;
  }
  article img,
  article button svg {
    display: none;
  }
}
</style>
