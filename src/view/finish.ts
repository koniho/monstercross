import { mix, smooth, TAU } from '../game/math.ts'
import type { Batch, XYZ } from './batch.ts'

// Only the crossing shot supplies a rider. The podium and reunion borrow
// the expression timing, but have their own gestures.
function victory(avatar: number | undefined, t: number) {
  switch (avatar) {
    case 0: {
      // Opposite half-cycles, with the elbows leading and wrists trailing.
      const phase = (t - 0.84) * TAU * 1.19
      return {
        move: 'flap' as const,
        phase,
        chest: 0.86 + 0.024 * Math.cos(phase * 2),
        chin: 0.14 + 0.045 * Math.cos(phase),
        turn: 0.24 + 0.14 * Math.sin(phase),
      }
    }
    case 1: {
      // Jett follows the pointing finger with her eyes, keeping the near
      // hand on the brake hood. Give the reach a second small push.
      const reach = smooth((t - 0.58) / 0.53) - 0.32 * smooth((t - 1.54) / 0.37) + 0.32 * smooth((t - 1.91) / 0.36)
      return {
        move: 'point' as const,
        upper: 0.56 + 0.26 * reach,
        fore: 1.53 - 0.22 * reach,
        wrist: 1.49,
        chest: 0.57 + 0.06 * reach,
        chin: 0.34 + 0.6 * reach,
        turn: 0.26 - 0.19 * reach,
      }
    }
    case 3: {
      // Low double flex, high double flex, cross, then throw both arms wide.
      const up = smooth((t - 1.24) / 0.56)
      const out = smooth((t - 3.25) / 0.54)
      const cross = smooth((t - 2.26) / 0.53) * (1 - out)
      return {
        move: 'flex' as const,
        upper: mix(0.04, 0.21, up) + 0.08 * out,
        fore: mix(-1.99, 2.07, up) - 1.61 * smooth((t - 2.8) / 0.43),
        cross,
        chest: 0.79 + 0.1 * up - 0.105 * cross + 0.047 * out,
        chin: -0.13 + 0.25 * up - 0.28 * cross + 0.18 * out,
        turn: 0.22 - 0.16 * cross,
      }
    }
  }
}

// Time starts at each rider's own reaction, in seconds on screen. The
// camera side sets the glance and keeps the lifted arm clear of the face.
export function finishPose(place: number, t: number, side: number, avatar?: number) {
  const win = place === 1
  const happy = win || place === 3
  const angry = place === 2 || place === 4
  const tired = !happy && !angry
  const ease = (start: number, duration: number) => smooth((t - start) / duration)
  const hold = win && avatar !== undefined ? 1 : 0
  const amount = ease(0.12, 0.71) * (1 - ease(3.6 + hold, 1.1))
  // Draw the fist back and drive it down twice. The second knock is weaker.
  const knock = (at: number) => ease(at - 0.51, 0.37) - ease(at - 0.14, 0.14)
  const thump = (at: number) => ease(at - 0.11, 0.12) - ease(at + 0.01, 0.21)
  const fist = angry ? knock(1.39) + 0.72 * knock(2.36) : 0
  const recoil = angry ? thump(1.39) + 0.72 * thump(2.36) : 0
  const shake = angry ? Math.sin((t - 1) * 10.4) * ease(0.92, 0.32) * (1 - ease(2.53, 0.66)) : 0
  const lift = happy ? ease(0.19, 0.68) * (1 - ease(3.56 + hold, 0.76)) : 0
  const pump = happy ? 0.5 - 0.5 * Math.cos((t - 0.92) * 6.17) : 0
  const breath = Math.sin((t - 1.2) * 6.34)
  const joy = 1 - ease(1.03, 0.53) + ease(1.66, 0.46) - ease(2.37, 0.59)
  const jaw = happy ? 0.28 + 0.72 * joy : angry ? fist : 0.59 - 0.38 * breath
  const turn = happy ? 0.48 + 0.09 * breath : angry ? 0.52 + 0.32 * shake : 0.37 + 0.06 * breath
  const chin = happy ? 0.07 + jaw * 0.22 : angry ? -0.14 + 0.16 * fist - 0.27 * recoil : -0.58 + 0.23 * breath
  const gesture = win ? victory(avatar, t) : undefined
  return {
    win,
    happy,
    angry,
    tired,
    side,
    amount,
    fist,
    recoil,
    lift,
    pump,
    breath,
    jaw,
    turn: gesture?.turn ?? turn,
    chin: gesture?.chin ?? chin,
    gesture,
  }
}
export type FinishPose = ReturnType<typeof finishPose>
type Gesture = NonNullable<FinishPose['gesture']>

// Forward, up and out from the rider's body. Stagger Bonk's elbows
// in depth so one forearm passes over the other as his fists trade sides.
const frontArm = { upper: [0.89, -0.45, -0.12], fore: [0.38, 0.39, -0.84] }
const backArm = { upper: [0.7, -0.64, -0.32], fore: [-0.09, 0.76, -0.65] }

function direction(g: Gesture, sign: number, segment: 'upper' | 'fore'): XYZ {
  const fore = segment === 'fore'
  if (g.move === 'point') return [Math.cos(g[segment]), Math.sin(g[segment]), fore ? 0.045 : 0.19]
  const forward = fore ? 0.19 : -0.19
  if (g.move === 'flap') {
    const angle = fore ? 0.03 + sign * 0.84 * Math.cos(g.phase - 0.79) : 0.08 + sign * 0.68 * Math.cos(g.phase)
    return [forward, Math.sin(angle), Math.cos(angle)]
  }
  const across = (sign > 0 ? frontArm : backArm)[segment]
  return [
    mix(forward, across[0], g.cross),
    mix(Math.sin(g[segment]), across[1], g.cross),
    mix(Math.cos(g[segment]), across[2], g.cross),
  ]
}

// Swing each bone from its riding direction into the pose. Interpolating
// hand positions directly collapses the elbow as the arm passes the chest.
export function victoryArm(g: Gesture, sign: number, lift: number, arm: number, top: XYZ, elbow: XYZ, hand: XYZ) {
  const sweep = Math.sin(Math.PI * lift)
  const bone = (a: XYZ, b: XYZ, [forward, up, out]: XYZ): XYZ => {
    const x = mix(b[0] - a[0], arm * forward, lift)
    const y = mix(b[1] - a[1], arm * up, lift)
    const z = mix(b[2] - a[2], sign * arm * out, lift) + sign * 0.23 * sweep
    const length = Math.max(1e-6, Math.hypot(x, y, z))
    const scale = mix(1, arm / length, smooth(lift * 3))
    return [x * scale, y * scale, z * scale]
  }
  const upper = bone(top, elbow, direction(g, sign, 'upper'))
  const fore = bone(elbow, hand, direction(g, sign, 'fore'))
  for (let i = 0; i < 3; i++) {
    elbow[i] = top[i] + upper[i]
    hand[i] = elbow[i] + fore[i]
  }
}

export function victoryHand(b: Batch, g: Gesture, at: XYZ, sign: number, skin: string, lift: number) {
  const open = smooth((lift - 0.35) / 0.52)
  if (!open) return
  if (g.move === 'flex') {
    // Bare knuckles and the folded thumb on Bonk's fists.
    for (let i = -1.5; i <= 1.5; i++)
      b.ball(skin, at[0] + 0.062 * open, at[1] + i * 0.039 * open, at[2], 0.048, 0.034, 0.078)
    b.ball(skin, at[0] + 0.08 * open, at[1] + 0.017, at[2] - sign * 0.059 * open, 0.039, 0.067, 0.04)
    return
  }
  if (g.move === 'point') {
    b.push(...at, 0, 0, g.wrist - Math.PI / 2, open)
    // Palm faces the rider. The index is on the thumb side of the
    // fist, with the thumb folded across the three curled fingers.
    b.beam(skin, [-0.06, 0.027, 0], [-0.066, 0.147, 0], 0.032, 'taper')
    b.ball(skin, -0.066, 0.147, 0, 0.026)
    b.beam(skin, [-0.066, 0.147, 0], [-0.06, 0.231, -sign * 0.009], 0.026, 'taper')
    b.ball(skin, -0.06, 0.231, -sign * 0.009, 0.02)
    for (let i = 0; i < 3; i++) {
      const x = -0.012 + i * 0.046
      b.ball(skin, x, 0.061 - i * 0.01, -sign * 0.034, 0.027, 0.037, 0.049)
      b.ball(skin, x, 0.032 - i * 0.01, -sign * 0.066, 0.026, 0.041, 0.029)
    }
    b.beam(skin, [-0.066, -0.016, -sign * 0.045], [-0.018, 0.016, -sign * 0.094], 0.033)
    b.ball(skin, -0.018, 0.016, -sign * 0.094, 0.032)
    b.beam(skin, [-0.018, 0.016, -sign * 0.094], [0.039, 0.028, -sign * 0.092], 0.032, 'taper')
    b.ball(skin, 0.039, 0.028, -sign * 0.092, 0.024)
  } else {
    const wrist = -0.12 + sign * 0.81 * Math.cos(g.phase - 1.15)
    b.push(...at, -sign * wrist, 0, 0, open)
    for (let i = 0; i < 4; i++) {
      const x = (1.5 - i) * 0.042
      const end: XYZ = [x * 1.35, -0.024, sign * (0.211 - 0.013 * (i - 1) ** 2)]
      b.beam(skin, [x, 0, sign * 0.047], end, 0.023)
      b.ball(skin, ...end, 0.023)
    }
    b.beam(skin, [0.055, 0, 0], [0.139, -0.02, sign * 0.067], 0.028)
  }
  b.pop()
}
