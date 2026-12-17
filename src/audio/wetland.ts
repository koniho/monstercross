import { randomSource, TAU } from '../game/math.ts'

// Build the distant calls once on entering Blackwater. Two banks of
// frogs answer each other over a quieter bed of cricket chirps.
export function marshCalls(ac: AudioContext, bus: AudioNode) {
  const rate = 16000
  const length = rate * 17
  const tape = ac.createBuffer(2, length, rate)
  const random = randomSource(25971)
  const left = tape.getChannelData(0)
  const right = tape.getChannelData(1)
  const note = (t: number, duration: number, pitch: number, pan: number, amplitude: number, frog: boolean) => {
    let phase = 0
    const first = Math.floor(t * rate)
    const samples = Math.ceil(rate * duration)
    for (let i = 0; i < samples; i++) {
      const u = i / samples
      const wave = Math.sin(Math.PI * u)
      const amp = amplitude * wave * wave
      phase += ((TAU * pitch) / rate) * (frog ? 1.13 - 0.23 * u + 0.022 * Math.sin(49 * u) : 1 + 0.045 * u)
      const breath = random() - 0.5
      const call = frog
        ? (0.61 + 0.39 * Math.sin(u * 76)) *
          (0.42 * Math.sin(phase) +
            Math.sin(phase * 2) +
            0.64 * Math.sin(phase * 3) +
            0.17 * Math.sin(phase * 5) +
            0.08 * breath)
        : Math.sin(phase)
      // Fold tails across the splice to keep the loop continuous.
      const index = (first + i) % length
      left[index] += amp * call * (1 - pan)
      right[index] += amp * call * (1 + pan)
    }
  }
  for (let i = 0; i < 45; i++) {
    const t = random() * 17,
      pitch = 2820 + random() * 840,
      pan = random() - 0.5
    for (let j = 0; j < 4; j++) note(t + j * 0.041, 0.032, pitch, pan, 0.006, false)
  }
  for (let t = 0.21; t < 17; t += 1.7 + random() * 1.73) {
    const pitch = 171 + random() * 47
    note(t, 0.37, pitch, -0.36, 0.087, true)
    note(t + 0.36, 0.23, pitch * 0.91, -0.36, 0.066, true)
    note(t + 0.87 + random() * 0.44, 0.31, pitch * 1.34, 0.43, 0.059, true)
  }
  const voice = ac.createBufferSource()
  const level = ac.createGain()
  level.gain.value = 0
  voice.buffer = tape
  voice.loop = true
  voice.connect(level).connect(bus)
  voice.start()
  return level.gain
}
