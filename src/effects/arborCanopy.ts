import type { CursorField } from './cursorField'

export interface CanopyJourney {
  readonly time: number
  readonly gather: number
  readonly originX: number
  readonly originY: number
  readonly radius: number
}

export interface CanopyFrame {
  time: number
  travel: number
  burst: number
  cursor: CursorField
  journey?: CanopyJourney
}

interface ArborCanopy {
  resize(width: number, height: number, pixelRatio: number): void
  render(frame: CanopyFrame): void
  dispose(): void
}

const vertexSource = `
  precision mediump float;

  attribute vec3 aPosition;
  attribute vec3 aColor;
  attribute vec4 aSprite;
  attribute vec2 aScatter;

  uniform vec2 uViewport;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uDwell;
  uniform vec2 uParallax;
  uniform vec4 uRipple0;
  uniform vec4 uRipple1;
  uniform vec4 uRipple2;
  uniform float uFieldRadius;
  uniform float uCoreRadius;
  uniform float uRippleReach;
  uniform float uTime;
  uniform float uTravel;
  uniform float uBurst;
  uniform float uGather;
  uniform vec2 uJourneyOrigin;
  uniform float uButtonRadius;
  uniform float uScale;
  uniform float uMaxSpriteSize;

  varying vec3 vColor;
  varying vec4 vSprite;
  varying float vJourneyGlow;

  vec2 ripplePush(vec2 point, vec4 ripple, vec2 axes) {
    if (ripple.w <= 0.0) return vec2(0.0);
    vec2 offset = (point - ripple.xy) * axes;
    float distance = length(offset);
    float front = ripple.z * uRippleReach;
    float width = .05 + .06 * ripple.z;
    float band = exp(-pow((distance - front) / width, 2.0));
    float fade = (1.0 - ripple.z) * (1.0 - ripple.z);
    return (offset / max(distance, .001)) * band * fade * ripple.w;
  }

  void main() {
    float depth = aPosition.z;
    float seed = aSprite.y;
    float breath = sin(uTime * .31) * .018;
    float dolly = sin(uTravel * 1.16) * .35 + breath;
    float lensScale = 1.0 / (1.0 - dolly * (1.0 - depth * .62));
    vec2 point = (aPosition.xy - .5) * lensScale + .5;
    point.x += sin(uTime * .62 + aPosition.x * 14.0 + depth * 3.0) * (.003 + seed * .0023);
    point.y += sin(uTime * .36 + aPosition.x * 6.0) * .009 * (1.0 - depth * .67);

    float aspect = uViewport.x / uViewport.y;
    vec2 axes = vec2(aspect, 1.0);

    // Ambient parallax: nearer blossoms shift more than the far canopy.
    point -= (uParallax * 2.0 * mix(12.0, 3.0, depth)) / uViewport;

    // Magnetic field: pull toward the cursor with a soft orbit, never collapsing onto it.
    vec2 fromPointer = (point - uPointer) * axes;
    float pointerDistance = length(fromPointer);
    float reach = (1.0 - smoothstep(0.0, uFieldRadius, pointerDistance)) * uPointerStrength;
    float core = 1.0 - smoothstep(uCoreRadius * .55, uCoreRadius, pointerDistance);
    // The dwell vortex stays local: it fades out well inside the wider magnetic field.
    float vortex = 1.0 - smoothstep(uFieldRadius * .42, uFieldRadius * .62, pointerDistance);
    float pull = reach * .34 * (1.0 - .7 * core);
    float swirl = reach * (.45 + 1.2 * uDwell * vortex) * (1.0 - .35 * core);
    float cosSwirl = cos(swirl);
    float sinSwirl = sin(swirl);
    vec2 field = (mat2(cosSwirl, sinSwirl, -sinSwirl, cosSwirl) * fromPointer) * (1.0 - pull);
    vec2 ripples = ripplePush(point, uRipple0, axes) + ripplePush(point, uRipple1, axes) + ripplePush(point, uRipple2, axes);
    point = uPointer + (field + ripples * .05) / axes;

    float spread = smoothstep(.0, 1.0, uBurst);
    vec2 orbit = vec2(sin(uTime * .51 + seed * 23.0), cos(uTime * .42 + seed * 17.0)) * .013;
    vec2 outward = aPosition.xy - vec2(.5, .43);
    point = mix(point, aScatter + orbit, spread) + outward * sin(spread * 3.141593) * .25;

    float drift = sin(uTime * .85 + seed * 125.0) * .09 + .91;
    float sparse = step(.69, fract(seed * 437.13));
    float glow = 1.0 + (reach * .8 + core * .5 * uPointerStrength) * (1.0 - spread);
    float peakLight = mix(.055, 1.1, sparse) * step(.5, aSprite.z);
    float alpha = aSprite.w * drift * mix(1.0, peakLight, spread) * (1.0 + .25 * reach);
    float flowerSize = aSprite.x * clamp(lensScale, .65, 1.45) * (1.0 + .22 * reach);
    float orbSize = (max(aSprite.x * .65, 3.4) + seed * 5.0) * (1.0 + seed * .22);
    float size = mix(flowerSize, orbSize, spread);
    vec3 color = aColor;
    float journeyGlow = 0.0;

    if (uGather > 0.0) {
      // Rotate in screen space so the vortex keeps its proportions on narrow screens.
      vec2 axes = vec2(aspect, 1.0);
      vec2 fromOrigin = (point - uJourneyOrigin) * axes;
      float initialRadius = length(fromOrigin);
      float lag = depth * .09 + seed * .07;
      float pull = smoothstep(lag, .62 + lag, uGather);
      float coil = pull * pull;
      float radius = initialRadius * pow(1.0 - pull, 1.35);
      float turn = pull * (1.7 + initialRadius * 1.5 + depth * .8) + coil * 2.2;
      float c = cos(turn);
      float s = sin(turn);
      vec2 spiral = mat2(c, s, -s, c) * fromOrigin * (radius / max(initialRadius, .001));
      point = uJourneyOrigin + spiral / axes;

      journeyGlow = smoothstep(.08, .91, pull);
      float dotSize = 1.15 + seed * 3.4 + (1.0 - depth) * 1.3;
      size = mix(size, dotSize, smoothstep(.10, .78, pull));
      float cooling = smoothstep(.55, .98, pull);
      vec3 roseLight = mix(vec3(.83, .55, 1.0), vec3(1.0, .65, .84), depth);
      vec3 blueLight = mix(roseLight, vec3(.61, .76, 1.0), step(.57, seed) * .7);
      color = mix(color, blueLight, cooling);
      float keep = mix(.18, 1.02, step(.51, fract(seed * 97.13)) * step(.5, aSprite.z));
      alpha *= mix(1.0, keep, smoothstep(.27, .82, pull));

      // Absorb: shrink and brighten across the button edge, then vanish inside it.
      float engage = smoothstep(.15, .7, pull);
      float inside = (1.0 - smoothstep(uButtonRadius * .35, uButtonRadius * 1.6, radius)) * engage;
      size *= mix(1.0, .42, inside);
      glow = 1.0 + 1.7 * inside;
      alpha *= 1.0 - engage * smoothstep(uButtonRadius * .62, uButtonRadius * .18, radius);
    }

    gl_Position = vec4(point.x * 2.0 - 1.0, 1.0 - point.y * 2.0, 0.0, 1.0);
    gl_PointSize = clamp(size * uScale, 1.0, uMaxSpriteSize);
    vSprite = vec4(aSprite.z, seed, alpha, glow);
    vColor = color;
    vJourneyGlow = journeyGlow;
  }
`

const fragmentSource = `
  precision mediump float;

  uniform float uBurst;
  uniform float uTime;
  varying vec3 vColor;
  varying vec4 vSprite;
  varying float vJourneyGlow;

  float ellipse(vec2 p, vec2 center, vec2 radius) {
    return 1.0 - smoothstep(.69, 1.04, length((p - center) / radius));
  }

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float radiusSquared = dot(p, p);
    if (radiusSquared > 1.0) discard;

    float species = vSprite.x;
    float seed = vSprite.y;
    float corona = exp(-radiusSquared * 6.9) * (1.0 - smoothstep(.62, 1.0, radiusSquared));
    float orb = exp(-radiusSquared * 12.0) + exp(-radiusSquared * 3.8) * .26;
    float angle = (seed - .5) * 1.45 + sin(uTime * .74 + seed * 20.0) * .19;
    if (species < .5) angle += seed * 5.4;
    float c = cos(angle);
    float s = sin(angle);
    vec2 q = mat2(c, -s, s, c) * p;

    float body = 0.0;
    float highlight = 0.0;
    if (species < .5) {
      body = ellipse(q, vec2(.0), vec2(.20, .68));
      highlight = .18 * ellipse(q, vec2(-.045, -.12), vec2(.07, .46));
    } else if (species < 1.5) {
      float top = ellipse(q, vec2(-.045, -.20), vec2(.34, .23));
      float wing = ellipse(q, vec2(.20, .055), vec2(.22, .22));
      float lip = ellipse(q, vec2(-.10, .17), vec2(.23, .29));
      body = max(top, max(wing, lip));
      highlight = .51 * ellipse(q, vec2(-.135, -.26), vec2(.22, .12));
      highlight += .30 * ellipse(q, vec2(.12, .013), vec2(.13, .115));
    } else if (species < 2.5) {
      body = ellipse(q, vec2(.0), vec2(.44, .42));
      highlight = .72 * ellipse(q, vec2(-.15, -.16), vec2(.19, .14));
    } else {
      body = exp(-radiusSquared * 20.0);
      highlight = exp(-radiusSquared * 37.0) * .67;
    }

    float spread = max(vJourneyGlow, smoothstep(.18, 1.0, uBurst));
    float colorFalloff = .56 + .34 * (1.0 - smoothstep(-.37, .48, q.y));
    vec3 pigment = vColor * colorFalloff + vec3(.28, .22, .23) * highlight;
    vec3 emission = vColor * (corona * .26 + (vSprite.w - 1.0) * corona * .29);
    float solid = body * (.74 + .21 * seed);
    vec3 flower = pigment * solid + emission;
    vec3 scattered = mix(vColor, vec3(1.0, .79, .66), .32 * seed) * orb;
    float alpha = vSprite.z * mix(solid + corona * .10, orb, spread);

    gl_FragColor = vec4(mix(flower, scattered, spread) * vSprite.z * vSprite.w, min(alpha, .94));
  }
`

type Pigment = readonly [number, number, number]

const lilac: Pigment = [0.71, 0.49, 1]
const violet: Pigment = [0.54, 0.31, 0.95]
const rose: Pigment = [0.97, 0.41, 0.63]
const peach: Pigment = [1, 0.64, 0.43]
const wine: Pigment = [0.57, 0.23, 0.45]
const bronze: Pigment = [0.66, 0.37, 0.28]
const stride = 12

function canopyPoints() {
  let state = 5031281
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }

  const points: number[] = []

  function addPoint(
    x: number,
    y: number,
    depth: number,
    size: number,
    color: Pigment,
    species: number,
    opacity: number,
  ) {
    const seed = random()
    const tone = 0.6 + seed * 0.32 + Math.pow(random(), 4) * 0.16
    const scatterX = -0.32 + random() * 1.64
    const scatterY = -0.23 + random() * 1.46
    points.push(
      x,
      y,
      depth,
      color[0] * tone,
      color[1] * tone,
      color[2] * tone,
      size,
      seed,
      species,
      opacity,
      scatterX,
      scatterY,
    )
  }

  function addRaceme(x: number, y: number, depth: number, length: number, scale: number) {
    const tint = random()
    const grapes = tint < 0.11
    const color = grapes ? peach : tint < 0.32 ? rose : tint < 0.55 ? violet : lilac
    const lean = (random() - 0.5) * 0.09
    const sway = random() * Math.PI * 2
    const girth = (0.012 + random() * 0.014) * scale
    const brightness = 1 - depth * 0.49
    const count = Math.round(12 + length * 89 + scale * 4)

    for (let index = 0; index < count; index++) {
      const progress = (index + random()) / count
      const bend = lean * progress * progress + Math.sin(sway + progress * 4.4) * 0.012
      const taper = Math.pow(1 - progress, 0.8)
      const blossomX = x + bend + (random() - 0.5) * girth * (0.14 + taper * 1.85)
      const blossomY = y + progress * length + (random() - 0.5) * 0.018
      const size = (5 + 12 * random()) * (0.7 + taper * 0.46) * scale
      const clusterTint = random() < 0.14 && !grapes ? (color === lilac ? violet : lilac) : color
      addPoint(blossomX, blossomY, depth, size, clusterTint, grapes ? 2 : 1, brightness)

      if (index % 3 === 0) {
        addPoint(
          x + bend,
          blossomY,
          depth + 0.03,
          (7 + 5 * taper) * scale,
          wine,
          0,
          brightness * 0.6,
        )
      }
    }
  }

  const layers = [
    { depth: 0.84, count: 96, scale: 0.65 },
    { depth: 0.51, count: 66, scale: 0.94 },
    { depth: 0.19, count: 48, scale: 1.24 },
  ]

  for (const { depth, count, scale } of layers) {
    for (let index = 0; index < count; index++) {
      const x = ((index + random()) / count) * 1.13 - 0.065
      const edge = Math.min(1, Math.abs(x - 0.5) * 2)
      const arch = -0.025 + Math.pow(edge, 2.4) * 0.225
      const ridge = Math.sin(x * 21 + depth * 4.1) * 0.021
      const y = arch + ridge + (random() - 0.59) * 0.138 - depth * 0.047
      const length = (0.088 + Math.pow(edge, 1.6) * 0.36) * (0.46 + random() * 0.65)
      addRaceme(x, y, depth, length, scale)
    }

    for (let index = 0; index < 22; index++) {
      const edge = random()
      const x = index % 2 ? 0.009 + edge * 0.155 : 0.991 - edge * 0.155
      const y = 0.192 + random() * (0.43 - edge * 0.23)
      const length = (0.1 + random() * 0.14) * (1.0 - edge * 0.29)
      addRaceme(x, y, depth, length, scale)
    }

    for (let branch = 0; branch < 7; branch++) {
      for (let index = 0; index < 88; index++) {
        const t = index / 87
        const edge = Math.abs(t - 0.5) * 2
        const x = t + (random() - 0.5) * 0.041
        const y = -0.05 + Math.pow(edge, 2.2) * 0.32 + Math.sin(t * 14 + branch * 0.45) * 0.032
        addPoint(
          x,
          y + branch * 0.014,
          depth,
          6 + random() * 10,
          branch % 3 ? wine : bronze,
          0,
          0.32,
        )
      }
    }
  }

  for (let index = 0; index < 650; index++) {
    const x = random()
    const edge = Math.abs(x - 0.5) * 2
    const y = random() * (0.205 + Math.pow(edge, 2.1) * 0.63)
    addPoint(
      x,
      y,
      random(),
      2 + random() * 9,
      index % 4 === 0 ? peach : lilac,
      3,
      0.29 + random() * 0.36,
    )
  }

  return new Float32Array(points)
}

function compile(gl: WebGLRenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind)
  if (!shader) return undefined
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  gl.deleteShader(shader)
}

function createProgram(gl: WebGLRenderingContext) {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  const program = vertex && fragment ? gl.createProgram() : null

  if (program && vertex && fragment) {
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
  }

  if (vertex) gl.deleteShader(vertex)
  if (fragment) gl.deleteShader(fragment)
  if (!program) return undefined
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  gl.deleteProgram(program)
}

export function createArborCanopy(canvas: HTMLCanvasElement): ArborCanopy | undefined {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
  })
  if (!gl) return undefined

  const program = createProgram(gl)
  if (!program) return undefined
  const buffer = gl.createBuffer()
  if (!buffer) {
    gl.deleteProgram(program)
    return undefined
  }

  const points = canopyPoints()
  const pointCount = points.length / stride
  const floatSize = Float32Array.BYTES_PER_ELEMENT
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)

  for (const { name, size, offset } of [
    { name: 'aPosition', size: 3, offset: 0 },
    { name: 'aColor', size: 3, offset: 3 },
    { name: 'aSprite', size: 4, offset: 6 },
    { name: 'aScatter', size: 2, offset: 10 },
  ]) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * floatSize, offset * floatSize)
  }

  const uniforms = {
    viewport: gl.getUniformLocation(program, 'uViewport'),
    pointer: gl.getUniformLocation(program, 'uPointer'),
    pointerStrength: gl.getUniformLocation(program, 'uPointerStrength'),
    dwell: gl.getUniformLocation(program, 'uDwell'),
    parallax: gl.getUniformLocation(program, 'uParallax'),
    ripple0: gl.getUniformLocation(program, 'uRipple0'),
    ripple1: gl.getUniformLocation(program, 'uRipple1'),
    ripple2: gl.getUniformLocation(program, 'uRipple2'),
    fieldRadius: gl.getUniformLocation(program, 'uFieldRadius'),
    coreRadius: gl.getUniformLocation(program, 'uCoreRadius'),
    rippleReach: gl.getUniformLocation(program, 'uRippleReach'),
    time: gl.getUniformLocation(program, 'uTime'),
    travel: gl.getUniformLocation(program, 'uTravel'),
    burst: gl.getUniformLocation(program, 'uBurst'),
    gather: gl.getUniformLocation(program, 'uGather'),
    journeyOrigin: gl.getUniformLocation(program, 'uJourneyOrigin'),
    buttonRadius: gl.getUniformLocation(program, 'uButtonRadius'),
    scale: gl.getUniformLocation(program, 'uScale'),
  }
  const pointSizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array
  gl.uniform1f(gl.getUniformLocation(program, 'uMaxSpriteSize'), pointSizeRange[1])

  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  return {
    resize(width, height, pixelRatio) {
      canvas.width = Math.max(1, Math.round(width * pixelRatio))
      canvas.height = Math.max(1, Math.round(height * pixelRatio))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uniforms.viewport, canvas.width, canvas.height)
      const sceneScale = Math.max(0.57, Math.min(width / 1250, height / 820))
      gl.uniform1f(uniforms.scale, sceneScale * pixelRatio)
    },
    render(frame) {
      if (gl.isContextLost()) return
      const cursor = frame.cursor
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(uniforms.pointer, cursor.x, cursor.y)
      gl.uniform1f(uniforms.pointerStrength, cursor.strength)
      gl.uniform1f(uniforms.dwell, cursor.dwell)
      gl.uniform2f(uniforms.parallax, cursor.parallaxX, cursor.parallaxY)
      gl.uniform1f(uniforms.fieldRadius, cursor.fieldRadius)
      gl.uniform1f(uniforms.coreRadius, cursor.coreRadius)
      gl.uniform1f(uniforms.rippleReach, cursor.rippleReach)
      for (const [index, location] of [uniforms.ripple0, uniforms.ripple1, uniforms.ripple2].entries()) {
        const ripple = cursor.ripples[index]
        gl.uniform4f(
          location,
          ripple?.x ?? 0,
          ripple?.y ?? 0,
          ripple?.age ?? 1,
          ripple?.strength ?? 0,
        )
      }
      gl.uniform1f(uniforms.time, frame.time)
      gl.uniform1f(uniforms.travel, frame.travel)
      gl.uniform1f(uniforms.burst, frame.burst)
      gl.uniform1f(uniforms.gather, frame.journey?.gather ?? 0)
      gl.uniform1f(uniforms.buttonRadius, frame.journey?.radius ?? 0.06)
      gl.uniform2f(
        uniforms.journeyOrigin,
        frame.journey?.originX ?? 0.5,
        frame.journey?.originY ?? 0.5,
      )
      gl.drawArrays(gl.POINTS, 0, pointCount)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}
