import { init, use } from 'echarts/core'
import { PieChart } from 'echarts/charts'
use([PieChart])
export function createPreferenceChart(target: HTMLDivElement) {
  return init(target, undefined, { renderer: 'svg' })
}
