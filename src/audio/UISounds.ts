import type { AudioPageId } from './audioConfig'

export type UISoundCue =
  'home-tap' | 'particle-whoosh' | 'crystal-chime' | 'world-tap' | 'scene-whoosh'

interface Resonance {
  frequency: number
  level: number
  duration: number
  attack: number
  delay?: number
  pan?: number
}

interface AirGesture {
  from: number
  to: number
  level: number
  duration: number
  attack: number
  stereoTravel?: readonly [number, number]
}

const silence = 0.0001
const sceneTimbre: Partial<Record<AudioPageId, number>> = {
  'midnight-city': 1,
  'arctic-cabin': 0.85,
  'quiet-forest': 1.13,
}

function makeAirTexture(context: AudioContext) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 1.4), context.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 761837
  let low = 0
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const white = seed / 2147483648 - 1
    low += (white - low) * 0.16
    samples[i] = white * 0.61 + low * 0.39
  }
  return buffer
}

/** Original modal percussion and filtered air textures made on the shared audio graph. */
export function createUISounds(context: AudioContext, destination: AudioNode) {
  const texture = makeAirTexture(context)

  function play(cue: UISoundCue, scene?: AudioPageId, onEnded?: () => void): () => void {
    const now = context.currentTime
    const output = context.createGain()
    output.connect(destination)
    const nodes: AudioNode[] = [output]
    const sources = new Set<AudioScheduledSourceNode>()
    let stopped = false

    function begin(source: AudioScheduledSourceNode, start: number, end: number) {
      nodes.push(source)
      sources.add(source)
      source.onended = () => {
        source.onended = null
        sources.delete(source)
        if (!sources.size) {
          for (const node of nodes) node.disconnect()
          nodes.length = 0
          onEnded?.()
        }
      }
      source.start(start)
      source.stop(end)
    }

    function envelope(
      start: number,
      attack: number,
      duration: number,
      level: number,
      target: AudioNode,
      swell = false,
    ) {
      const gain = context.createGain()
      nodes.push(gain)
      gain.gain.setValueAtTime(silence, start)
      if (swell) {
        gain.gain.linearRampToValueAtTime(level * 0.08, start + attack * 0.28)
        gain.gain.linearRampToValueAtTime(level * 0.37, start + attack * 0.65)
      }
      gain.gain.exponentialRampToValueAtTime(level, start + attack)
      gain.gain.exponentialRampToValueAtTime(silence, start + duration)
      gain.connect(target)
      return gain
    }

    function spatialOutput(from: number, to: number, duration: number) {
      if (typeof context.createStereoPanner !== 'function') return output
      const panner = context.createStereoPanner()
      nodes.push(panner)
      panner.pan.setValueAtTime(from, now)
      panner.pan.linearRampToValueAtTime(to, now + duration)
      panner.connect(output)
      return panner
    }

    function ring({ frequency, level, duration, attack, delay = 0, pan = 0 }: Resonance) {
      const start = now + delay
      const oscillator = context.createOscillator()
      oscillator.frequency.value = frequency
      const target = pan ? spatialOutput(pan, pan, duration) : output
      oscillator.connect(envelope(start, attack, duration, level, target))
      begin(oscillator, start, start + duration)
    }

    function air({ from, to, level, duration, attack, stereoTravel }: AirGesture) {
      const source = context.createBufferSource()
      const filter = context.createBiquadFilter()
      nodes.push(filter)
      source.buffer = texture
      filter.type = 'bandpass'
      filter.Q.value = 0.68
      filter.frequency.setValueAtTime(from, now)
      filter.frequency.exponentialRampToValueAtTime(to, now + duration)
      const target = stereoTravel ? spatialOutput(...stereoTravel, duration) : output
      source.connect(filter)
      filter.connect(envelope(now, attack, duration, level, target, true))
      begin(source, now, now + duration)
    }

    const color = (scene && sceneTimbre[scene]) || 1
    switch (cue) {
      case 'home-tap':
        air({ from: 780, to: 470, level: 0.24, duration: 0.046, attack: 0.006 })
        ring({ frequency: 496, level: 0.21, duration: 0.104, attack: 0.008 })
        ring({ frequency: 1147, level: 0.085, duration: 0.092, attack: 0.004, pan: -0.19 })
        ring({ frequency: 1622, level: 0.05, duration: 0.12, attack: 0.007, pan: 0.23 })
        break
      case 'particle-whoosh':
        air({
          from: 290,
          to: 1260,
          level: 0.8,
          duration: 0.54,
          attack: 0.46,
          stereoTravel: [-0.62, 0],
        })
        air({
          from: 1800,
          to: 460,
          level: 0.36,
          duration: 0.55,
          attack: 0.48,
          stereoTravel: [0.69, 0],
        })
        break
      case 'crystal-chime':
        ring({ frequency: 454, level: 0.18, duration: 0.29, attack: 0.018 })
        ring({ frequency: 685, level: 0.18, duration: 0.36, attack: 0.025, pan: -0.16 })
        ring({
          frequency: 1019,
          level: 0.105,
          duration: 0.4,
          attack: 0.032,
          delay: 0.014,
          pan: 0.24,
        })
        ring({
          frequency: 1687,
          level: 0.037,
          duration: 0.38,
          attack: 0.023,
          delay: 0.044,
          pan: 0.36,
        })
        break
      case 'world-tap':
        air({ from: 840 * color, to: 420, level: 0.27, duration: 0.048, attack: 0.006 })
        ring({ frequency: 356 * color, level: 0.23, duration: 0.11, attack: 0.008 })
        ring({ frequency: 834 * color, level: 0.11, duration: 0.092, attack: 0.007 })
        break
      case 'scene-whoosh':
        air({
          from: 470 * color,
          to: 1020 * color,
          level: 0.74,
          duration: 0.34,
          attack: 0.12,
          stereoTravel: [-0.48, 0.43],
        })
        air({
          from: 1260 * color,
          to: 690 * color,
          level: 0.27,
          duration: 0.29,
          attack: 0.105,
          stereoTravel: [0, 0.55],
        })
        break
    }

    return () => {
      if (stopped || !sources.size) return
      stopped = true
      const at = context.currentTime
      const end = at + 0.035
      output.gain.setValueAtTime(1, at)
      output.gain.linearRampToValueAtTime(0, end)
      for (const source of sources) source.stop(end)
    }
  }

  return { play }
}
