// Sample the zeroes at the same size as the live digits, then release each speck once.
export function dissolve(canvas: HTMLCanvasElement, size: number, tint: string, done: () => void) {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    done()
    return () => {}
  }
  const scale = Math.min(2, window.devicePixelRatio)
  const w = (canvas.width = Math.round(canvas.clientWidth * scale))
  const h = (canvas.height = Math.round(canvas.clientHeight * scale))
  ctx.font = '400 ' + size * scale + 'px Inter, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.letterSpacing = -size * 0.065 * scale + 'px'
  ctx.fillStyle = '#fff'
  ctx.fillText('00:00', w / 2, h / 2)
  const mask = ctx.getImageData(0, 0, w, h).data
  const step = Math.max(2, Math.round((size * scale) / 36))
  const glow = document.createElement('canvas')
  glow.width = glow.height = 24
  const brush = glow.getContext('2d')!
  const light = brush.createRadialGradient(12, 12, 0, 12, 12, 12)
  light.addColorStop(0, '#fff')
  light.addColorStop(0.24, '#fff')
  light.addColorStop(0.43, tint + 'b0')
  light.addColorStop(1, tint + '00')
  brush.fillStyle = light
  brush.fillRect(0, 0, 24, 24)
  const points: {
    x: number
    y: number
    vx: number
    vy: number
    delay: number
    phase: number
    r: number
  }[] = []
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (mask[(y * w + x) * 4 + 3] < 100) continue
      const angle = Math.atan2(y - h / 2, x - w / 2) + (Math.random() - 0.5) * 2
      const speed = (0.1 + Math.random() * 0.24) * h
      points.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.62,
        delay: 0.15 * (x / w) + Math.random() * 0.14,
        phase: Math.random() * 6.28,
        r: step * (0.65 + Math.random() * 1.3),
      })
    }
  }
  const start = performance.now()
  let handle = 0
  function frame(now: number) {
    const t = (now - start) / 1700
    ctx!.clearRect(0, 0, w, h)
    if (t >= 1) {
      done()
      return
    }
    for (const p of points) {
      const f = Math.max(0, (t - p.delay) / (1 - p.delay))
      const x = p.x + p.vx * f + h * 0.04 * f * Math.sin(p.phase + f * 5)
      const y = p.y + p.vy * f - h * 0.18 * f * f
      const r = p.r * (1 - f)
      ctx!.globalAlpha = (1 - f) ** 1.45
      ctx!.drawImage(glow, x - r, y - r, r * 2, r * 2)
    }
    handle = requestAnimationFrame(frame)
  }
  handle = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(handle)
    ctx.clearRect(0, 0, w, h)
  }
}
