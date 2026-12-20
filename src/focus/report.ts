import { scenes } from '../data/scenes'
import { dailyMinutes, type FocusRecord } from './session'

// Draw a standalone 4:5 poster from local assets. Task text stays private.
export async function renderReport(
  canvas: HTMLCanvasElement,
  records: FocusRecord[],
  today: number,
  days: number,
) {
  const series = dailyMinutes(records, today, days)
  const end = new Date(today).setHours(24, 0, 0, 0)
  const list = records.filter((r) => r.completedAt >= series[0].day && r.completedAt < end)
  const totals = scenes.map((scene) => ({
    scene,
    minutes: list.reduce((s, r) => s + (r.sceneId === scene.id ? r.minutes : 0), 0),
  }))
  const { scene } = totals.sort((a, b) => b.minutes - a.minutes)[0]
  const image = new Image()
  image.src = scene.cover
  await Promise.all([image.decode(), document.fonts.ready])
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Canvas unavailable')
  const w = (canvas.width = 1080),
    h = (canvas.height = 1350)
  const scale = Math.max(w / image.width, h / image.height)
  const crop = scene.id === 'quiet-forest' ? 0.4 : 0.69
  ctx.drawImage(
    image,
    (w - image.width * scale) * crop,
    0,
    image.width * scale,
    image.height * scale,
  )
  const shade = ctx.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#050911b8')
  shade.addColorStop(0.28, '#070e16a3')
  shade.addColorStop(0.48, '#040c142b')
  shade.addColorStop(0.68, '#09121be6')
  shade.addColorStop(1, scene.theme.background)
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign = 'left',
    color = '#fafbf7',
    font = 'Inter, "Microsoft YaHei", sans-serif',
  ) => {
    ctx.fillStyle = color
    ctx.font = '500 ' + size + 'px ' + font
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }
  const muted = '#c5d1d2'
  const tint = scene.theme.accent
  text('SoundScape', 72, 107, 56, 'left', '#fcfcfa', '"Cormorant Garamond", Georgia, serif')
  text('专注报告', 1008, 100, 32, 'right')
  const date = (v: number) =>
    new Date(v)
      .toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .replaceAll('/', '.')
  const minutes = series.reduce((sum, d) => sum + d.minutes, 0)
  text(date(series[0].day) + '   —   ' + date(today), 540, 246, 31, 'center')
  text(String(minutes), 540, 441, minutes >= 10000 ? 162 : 196, 'center')
  text('专注分钟', 540, 516, 38, 'center')
  const stats = [
    ['完成次数', String(list.length)],
    ['专注天数', String(series.filter((d) => d.minutes).length)],
    ['最长专注场景', scene.title],
  ]
  stats.forEach(([title, value], i) => {
    const x = 202 + i * 338
    text(title, x, 835, 30, 'center', muted)
    text(value, x, 913, i === 2 ? 48 : 58, 'center')
  })
  ctx.fillStyle = '#ffffff35'
  ctx.fillRect(72, 976, 936, 2)
  text('每日专注', 72, 1052, 34)
  text('近 ' + days + ' 天', 1008, 1052, 29, 'right', muted)
  const max = Math.max(...series.map((d) => d.minutes), 1)
  const step = 936 / series.length
  const width = Math.min(64, step * 0.65)
  series.forEach((d, i) => {
    const amount = Math.max(5, Math.round((138 * d.minutes) / max))
    ctx.fillStyle = d.minutes ? tint : '#ffffff4d'
    ctx.beginPath()
    ctx.roundRect(
      72 + (i + 0.5) * step - width / 2,
      1230 - amount,
      width,
      amount,
      Math.min(6, amount / 2),
    )
    ctx.fill()
  })
  text(series[0].label, 72, 1290, 26, 'left', muted)
  text(series[days - 1].label, 1008, 1290, 26, 'right', muted)
  return {
    filename: 'SoundScape-' + date(today) + '-' + days + '天.png',
    description:
      '近' +
      days +
      '天共专注' +
      minutes +
      '分钟，完成' +
      list.length +
      '次，时长最多的场景为' +
      scene.title,
  }
}
