import { randomSource, TAU } from '../game/math.ts'

// A continuous bed of low air noise and small, irregular jets. Splice
// each decay across the loop boundary so the hiss never restarts on a hop.
export function fireLine(ac: AudioContext, bus: AudioNode) {
  const random = randomSource(4357)
  const rate = 22050,
    length = rate * 5
  const sound = ac.createBuffer(1, length, rate)
  const data = sound.getChannelData(0)
  let rumble = 0,
    hiss = 0
  for (let i = 0; i < length; i++) {
    const n = random() * 2 - 1
    rumble += (n - rumble) * 0.061
    hiss += (n - hiss) * 0.43
    data[i] =
      (rumble * 0.97 + hiss * 0.083) *
      (0.73 + 0.14 * Math.sin((TAU * i * 7) / length) + 0.13 * Math.sin((TAU * i * 17) / length))
  }
  for (let j = 0; j < 156; j++) {
    const burst = Math.floor(random() * length)
    const duration = Math.floor(rate * (0.005 + random() ** 2 * 0.081))
    const strength = 0.04 + random() ** 3 * 0.41
    let noise = 0
    for (let k = 0; k < duration; k++) {
      noise += (random() * 2 - 1 - noise) * 0.66
      data[(burst + k) % length] += strength * noise * (1 - k / duration) ** 3
    }
  }
  const voice = ac.createBufferSource()
  voice.loop = true
  voice.buffer = sound
  const level = ac.createGain()
  level.gain.value = 0
  const side = ac.createStereoPanner()
  voice.connect(level).connect(side).connect(bus)
  voice.start()
  return { gain: level.gain, pan: side.pan }
}
