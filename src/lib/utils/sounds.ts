import { timer } from './timer'

// Interface sounds, computed here: no file, so no license to worry about. Muffled popcorn kernels popping.
const RATE = 48000

/** Start in s, first and last pitch in Hz, volume, ring time in s. The pitch glide is what makes it "pop". */
type Kernel = [at: number, from: number, to: number, volume: number, ring: number]

export const SOUNDS = {
  move: [[0, 300, 520, 0.05, 0.013]],
  select: [
    [0, 280, 500, 0.075, 0.017],
    [0.065, 360, 680, 0.06, 0.015],
    [0.105, 320, 600, 0.03, 0.013],
  ],
  back: [[0, 460, 250, 0.075, 0.021]],
  // Follows Intro.svelte: the big kernel, smaller ones while the galaxy unwinds, then a soft chord with the letters.
  intro: [
    [0.14, 170, 420, 0.13, 0.035],
    [0.34, 300, 560, 0.05, 0.015],
    [0.45, 340, 640, 0.045, 0.014],
    [0.53, 300, 600, 0.035, 0.013],
    [0.66, 380, 720, 0.035, 0.013],
    [0.82, 420, 780, 0.025, 0.012],
    [1.12, 262, 262, 0.05, 0.22],
    [1.18, 392, 392, 0.04, 0.22],
    [1.24, 523, 523, 0.035, 0.26],
  ],
} satisfies Record<string, Kernel[]>

export type SoundName = keyof typeof SOUNDS

export function render(kernels: Kernel[]) {
  const end = Math.max(...kernels.map(([at, , , , ring]) => at + ring * 7)) // a thousand times quieter by then
  const out = new Float32Array(Math.ceil(end * RATE))
  for (const [at, from, to, volume, ring] of kernels) {
    let phase = 0
    for (let i = Math.ceil(at * RATE); i < out.length; i++) {
      const t = i / RATE - at
      out[i] += volume * Math.min(1, t / 0.004) * Math.sin(phase) * Math.exp(-t / ring) // 4 ms fade in, it would click otherwise
      phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / 0.012))) / RATE
    }
  }
  return out
}

let audio: AudioContext | undefined
const rest = timer()
const IDLE = 3000
const buffers = new Map<SoundName, AudioBuffer>()

const LATE = 500 // ms: a browser may hold the sound back until the first click, when it no longer means anything

export async function sound(name: SoundName) {
  const context = (audio ??= new AudioContext())
  let buffer = buffers.get(name)
  if (!buffer) {
    const data = render(SOUNDS[name] as Kernel[])
    buffer = context.createBuffer(1, data.length, RATE)
    buffer.copyToChannel(data, 0)
    buffers.set(name, buffer)
  }
  if (context.state === 'suspended') {
    const asked = performance.now()
    await context.resume()
    if (performance.now() - asked > LATE) return
  }
  const playbackRate = name === 'intro' ? 1 : 0.92 + Math.random() * 0.16 // no two kernels pop alike
  const source = new AudioBufferSourceNode(context, { buffer, playbackRate })
  source.connect(context.destination)
  source.start()
  // Gives the audio output back to the player, and the processor back to the TV.
  rest.start(() => context.suspend(), IDLE)
}
