export interface AtmosphereFrame {
  width: number
  height: number
  time: number
  dt: number
  pointer: {
    x: number
    y: number
    vx: number
    vy: number
    wakeX: number
    wakeY: number
    spin: number
    strength: number
  }
  ripple: { x: number; y: number; age: number } | null
}

export interface AtmosphereSystem {
  resize(width: number, height: number): void
  render(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    frame: AtmosphereFrame,
  ): void
}
