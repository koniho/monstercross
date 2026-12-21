import { mix, smooth, TAU } from '../game/math.ts'
import type { Batch, XYZ } from './batch.ts'

// Only the crossing shot supplies a rider. The podium and reunion borrow
// the expression timing, but have their own gestures.
function victory(avatar: number | undefined, t: number) {
  switch (avatar) {
    case 0: {
      // Trackstand leads each wingbeat with his elbows. The wrists trail.
      const phase = (t - 0.84) * TAU * 1.19
      const beat = Math.cos(phase)
      return {
        move: 'flap' as const,
        upper: 0.08 + 0.68 * beat,
        fore: 0.03 + 0.84 * Math.cos(phase - 0.79),
        wrist: -0.12 + 0.81 * Math.cos(phase - 1.15),
        chest: 0.86 + 0.049 * beat,
        chin: 0.14 + 0.055 * beat,
        turn: 0.24 + 0.14 * Math.sin(phase * 0.5),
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
        wrist: 1.41,
        chest: 0.57 + 0.06 * reach,
        chin: 0.34 + 0.6 * reach,
        turn: 0.26 - 0.19 * reach,
      }
    }
    case 3: {
      // Bonk throws his elbows wide, curls both fists in and squeezes again.
      const flex = smooth((t - 0.7) / 0.44) - 0.64 * smooth((t - 1.76) / 0.46) + 0.64 * smooth((t - 2.22) / 0.32)
      return {
        move: 'flex' as const,
        upper: -0.19 + 0.35 * flex,
        fore: 1.31 + 0.69 * flex,
        wrist: 0,
        chest: 0.82 + 0.085 * flex,
        chin: 0.23 - 0.16 * flex,
        turn: 0.31,
      }
    }
  }
}

// Time starts at each rider's own crossing, in seconds on screen. The
// camera side sets the glance and keeps the lifted arm clear of the face.
export function finishPose(place: number, t: number, side: number, avatar?: number) {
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

// Swing each bone from its riding direction into the pose. Interpolating
// hand positions directly collapses the elbow as the arm passes the chest.
export function victoryArm(g: Gesture, sign: number, lift: number, arm: number, top: XYZ, elbow: XYZ, hand: XYZ) {
  const sweep = Math.sin(Math.PI * lift)
  const bone = (a: XYZ, b: XYZ, angle: number, forward: number): XYZ => {
    const point = g.move === 'point'
    const x = mix(b[0] - a[0], arm * (point ? Math.cos(angle) : forward), lift)
    const y = mix(b[1] - a[1], arm * Math.sin(angle), lift)
    const z = mix(b[2] - a[2], sign * arm * (point ? forward : Math.cos(angle)), lift) + sign * 0.23 * sweep
    const length = Math.max(1e-6, Math.hypot(x, y, z))
    const scale = mix(1, arm / length, smooth(lift * 3))
    return [x * scale, y * scale, z * scale]
  }
  const upper = bone(top, elbow, g.upper, g.move === 'point' ? 0.19 : -0.19)
  const fore = bone(elbow, hand, g.fore, g.move === 'point' ? 0.045 : 0.19)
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
    // Place the index at the edge of the glove and curl the other three
    // fingers toward the camera. Leave the thumb visible in profile.
    b.beam(skin, [0.069, 0.02, 0], [0.083, 0.236, 0], 0.033)
    b.ball(skin, 0.083, 0.236, 0, 0.033)
    for (let i = 0; i < 3; i++) b.ball(skin, 0.025 - i * 0.047, 0.061 - i * 0.009, -sign * 0.056, 0.029, 0.039, 0.047)
    b.beam(skin, [-0.043, 0, -sign * 0.04], [-0.132, 0.048, -sign * 0.052], 0.034)
    b.ball(skin, -0.132, 0.048, -sign * 0.052, 0.033)
  } else {
    b.push(...at, -sign * g.wrist, 0, 0, open)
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
