import { init, use } from 'echarts/core'
import { GridComponent } from 'echarts/components'
import { LineChart } from 'echarts/charts'
use([GridComponent, LineChart])
export function createTrendChart(target: HTMLDivElement) {
  return init(target, undefined, { renderer: 'svg' })
}
