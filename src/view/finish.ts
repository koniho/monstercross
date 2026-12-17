import { smooth } from '../game/math.ts'

// Time starts at each rider's own crossing, in seconds on screen. The
// camera side sets the glance and keeps the lifted arm clear of the face.
export function finishPose(place: number, t: number, side: number) {
  const win = place === 1
  const happy = win || place === 3
  const angry = place === 2 || place === 4
  const tired = !happy && !angry
  const ease = (start: number, duration: number) => smooth((t - start) / duration)
  const amount = ease(0.12, 0.71) * (1 - ease(3.6, 1.1))
  // Draw the fist back and drive it down twice. The second knock is weaker.
  const knock = (at: number) => ease(at - 0.51, 0.37) - ease(at - 0.14, 0.14)
  const thump = (at: number) => ease(at - 0.11, 0.12) - ease(at + 0.01, 0.21)
  const fist = angry ? knock(1.39) + 0.72 * knock(2.36) : 0
  const recoil = angry ? thump(1.39) + 0.72 * thump(2.36) : 0
  const shake = angry ? Math.sin((t - 1) * 10.4) * ease(0.92, 0.32) * (1 - ease(2.53, 0.66)) : 0
  const lift = happy ? ease(0.19, 0.68) * (1 - ease(3.56, 0.76)) : 0
  const pump = happy ? 0.5 - 0.5 * Math.cos((t - 0.92) * 6.17) : 0
  const breath = Math.sin((t - 1.2) * 6.34)
  const joy = 1 - ease(1.03, 0.53) + ease(1.66, 0.46) - ease(2.37, 0.59)
  const jaw = happy ? 0.28 + 0.72 * joy : angry ? fist : 0.59 - 0.38 * breath
  const turn = happy ? 0.48 + 0.09 * breath : angry ? 0.52 + 0.32 * shake : 0.37 + 0.06 * breath
  const chin = happy ? 0.07 + jaw * 0.22 : angry ? -0.14 + 0.16 * fist - 0.27 * recoil : -0.58 + 0.23 * breath
  return { win, happy, angry, tired, side, amount, fist, recoil, lift, pump, breath, jaw, turn, chin }
}
export type FinishPose = ReturnType<typeof finishPose>
