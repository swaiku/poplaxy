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
let rest: ReturnType<typeof setTimeout> | undefined
const buffers = new Map<SoundName, AudioBuffer>()

export function sound(name: SoundName) {
  const context = (audio ??= new AudioContext())
  let buffer = buffers.get(name)
  if (!buffer) {
    const data = render(SOUNDS[name] as Kernel[])
    buffer = context.createBuffer(1, data.length, RATE)
    buffer.copyToChannel(data, 0)
    buffers.set(name, buffer)
  }
  if (context.state === 'suspended') context.resume()
  const source = new AudioBufferSourceNode(context, { buffer, playbackRate: 0.92 + Math.random() * 0.16 }) // no two kernels pop alike
  source.connect(context.destination)
  source.start()
  // Gives the audio output back to the player, and the processor back to the TV.
  clearTimeout(rest)
  rest = setTimeout(() => context.suspend(), 3000)
}
