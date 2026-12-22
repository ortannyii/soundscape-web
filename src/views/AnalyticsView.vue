<script setup lang="ts">
import { computed, ref, defineAsyncComponent, watch } from 'vue'
import { useRouter, RouterLink } from 'vue-router'
import {
  AudioLines,
  ArrowLeft,
  ArrowUpRight,
  Timer,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Search,
} from '@lucide/vue'
import { useFocusStore } from '../stores/focus'
import { getSceneById, scenes } from '../data/scenes'
import {
  dailyMinutes,
  formatTime,
  localDay,
  totalsByDay,
  focusStreak,
  type FocusRecord,
} from '../focus/session'
import '../styles/focus.css'
import FocusHeatmap from '../components/focus/FocusHeatmap.vue'
import FocusReport from '../components/focus/FocusReport.vue'
import FocusProgress from '../components/focus/FocusProgress.vue'
import FocusConfirm from '../components/focus/FocusConfirm.vue'

const FocusCharts = defineAsyncComponent(() => import('../components/focus/FocusCharts.vue'))
const router = useRouter()
const focus = useFocusStore()
const days = ref(7)
const daily = computed(() => dailyMinutes(focus.records, focus.today, days.value))
const page = ref(1)
const filterDay = ref<number | null>(null)
const query = ref('')
const sceneId = ref('')
const mode = ref('')
const pending = ref<FocusRecord>()
const filtered = computed(
  () => filterDay.value !== null || query.value.trim() || sceneId.value || mode.value,
)
const history = computed(() => {
  if (!filtered.value) return focus.records
  const keyword = query.value.trim().toLowerCase()
  return focus.records.filter((r) => {
    if (filterDay.value !== null && localDay(r.completedAt) !== filterDay.value) return false
    if (mode.value && !!r.pomodoro !== (mode.value === 'pomodoro')) return false
    const scene = getSceneById(r.sceneId)
    if (sceneId.value && scene?.id !== sceneId.value) return false
    return (
      !keyword ||
      [r.goal, r.workName, scene?.title, scene?.englishTitle].some((text) =>
        text?.toLowerCase().includes(keyword),
      )
    )
  })
})
const pageSize = 6
const pages = computed(() => Math.ceil(history.value.length / pageSize))
const rows = computed(() => history.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const sums = computed(() => totalsByDay(focus.records))
const today = computed(() => sums.value.get(focus.today) ?? 0)
const streak = computed(() => focusStreak(sums.value, focus.today))
const total = computed(() => focus.records.reduce((sum, r) => sum + r.minutes, 0))
const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
function clearFilters() {
  filterDay.value = null
  query.value = sceneId.value = mode.value = ''
}
function remove() {
  if (pending.value) focus.removeRecord(pending.value.id)
  pending.value = undefined
}
watch([filterDay, query, sceneId, mode], () => (page.value = 1))
watch(pages, (count) => (page.value = Math.max(1, Math.min(page.value, count))))
watch(
  () => focus.records,
  (records) => {
    if (!records.length) clearFilters()
    if (pending.value && !records.some((r) => r.id === pending.value?.id)) pending.value = undefined
  },
  { deep: 1 },
)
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
      <dl v-if="focus.records.length">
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
        <div>
          <dt title="今天还未完成专注时，保留截至昨天的连续天数">连续专注</dt>
          <dd>{{ streak }}<small>天</small></dd>
        </div>
      </dl>
      <FocusProgress :minutes="today" />
      <template v-if="focus.records.length">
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
                ? filtered
                  ? '筛选结果'
                  : '全部记录'
                : new Date(filterDay).toLocaleDateString('zh-CN') + ' 的记录'
            }}
          </h2>
          <span role="status">共 {{ history.length }} 条</span>
          <button v-if="filtered" @click="clearFilters">查看全部</button>
        </div>
        <div class="filters">
          <label
            ><Search :size="16" /><input
              v-model="query"
              type="search"
              aria-label="搜索专注记录"
              placeholder="搜索目标、作品或场景"
              maxlength="100"
          /></label>
          <select v-model="sceneId" aria-label="筛选场景">
            <option value="">全部场景</option>
            <option v-for="scene in scenes" :key="scene.id" :value="scene.id">
              {{ scene.title }}
            </option>
          </select>
          <select v-model="mode" aria-label="筛选模式">
            <option value="">全部模式</option>
            <option value="countdown">倒计时</option>
            <option value="pomodoro">番茄钟</option>
          </select>
        </div>
        <p v-if="!history.length" class="local">没有符合筛选条件的记录</p>
        <article v-for="r in rows" :key="r.id">
          <img :src="getSceneById(r.sceneId)?.cover" alt="" />
          <div>
            <h3>{{ r.goal || r.workName || getSceneById(r.sceneId)?.title }}</h3>
            <div v-if="r.goal || r.workName || r.pomodoro" class="metadata">
              {{ getSceneById(r.sceneId)?.title }}{{ r.workName && r.goal ? ' · ' + r.workName : ''
              }}{{ r.pomodoro ? ' · 番茄钟第 ' + r.round + ' 轮' : '' }}
            </div>
            <time :datetime="new Date(r.completedAt).toISOString()">{{
              date.format(r.completedAt)
            }}</time>
          </div>
          <span>{{ r.minutes }} 分钟</span>
          <button v-if="!focus.timer" @click="again(r)">再来一次<ArrowUpRight :size="16" /></button>
          <button
            class="remove"
            :aria-label="'删除记录 ' + date.format(r.completedAt)"
            title="删除记录"
            @click="pending = r"
          >
            <Trash2 :size="16" />
          </button>
        </article>
        <FocusConfirm
          v-if="pending"
          title="删除这条记录？"
          action="确认删除"
          @cancel="pending = undefined"
          @confirm="remove"
        >
          {{ date.format(pending.completedAt) }} ·
          {{ pending.goal || pending.workName || getSceneById(pending.sceneId)?.title }}（{{
            pending.minutes
          }}
          分钟）将从统计中移除，删除后无法恢复。
        </FocusConfirm>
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
  margin: 30px 0 0;
  padding: 28px 0;
  border-block: 1px solid #ffffff28;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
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
  margin: 34px 0 16px;
  justify-content: flex-start;
  flex-wrap: wrap;
}
.history button {
  margin-left: auto;
  color: var(--tint);
  font-size: 14px;
}
.filters {
  display: grid;
  grid-template-columns: 1fr 150px 150px;
  gap: 12px;
  margin-bottom: 16px;
}
.filters label,
.filters select {
  color-scheme: dark;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  border: 1px solid #ffffff2b;
  border-radius: 8px;
  color: #e0ebeb;
  background: #ffffff08;
  font-size: 14px;
  padding-inline: 12px;
  min-width: 0;
}
.filters option {
  background: #142028;
}
.filters label:focus-within {
  outline: 2px solid var(--tint);
}
.filters input {
  background: none;
  border: 0;
  color: inherit;
  min-width: 0;
  flex: 1;
  outline: 0;
}
.filters input::placeholder {
  color: #b4c5c6;
}
article .remove {
  color: #c2cdcd;
  margin: 0;
  width: 44px;
  flex-shrink: 0;
  justify-content: center;
}
article .remove:hover {
  color: #ffbfad;
  background: #ffad9115;
  border-radius: 8px;
}
article > div {
  min-width: 0;
  overflow-wrap: anywhere;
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
@media (max-width: 740px) {
  .filters {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .filters label {
    grid-column: 1/-1;
  }
  .filters input {
    font-size: 16px;
  }
  .focus-stats {
    padding-inline: 16px;
  }
  dl div + div {
    padding-left: 10%;
  }
  dl {
    padding: 20px 0;
    margin: 22px 0 0;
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
  article button:not(.remove) svg {
    display: none;
  }
}
@media (max-width: 480px) {
  dl {
    grid-template-columns: 1fr 1fr;
    row-gap: 20px;
  }
  dl div:nth-child(3) {
    padding-left: 0;
    border-left: 0;
  }
  small {
    display: inline;
    margin-left: 4px;
  }
  article {
    display: grid;
    grid-template-columns: 1fr auto 44px;
    gap: 0 6px;
  }
  article img {
    display: none;
  }
  article > div {
    grid-row: 1/3;
  }
  article span {
    grid-column: 2;
    grid-row: 1;
  }
  article button:not(.remove) {
    grid-row: 2;
    grid-column: 2;
  }
  article .remove {
    grid-column: 3;
    grid-row: 1/3;
  }
}
</style>
