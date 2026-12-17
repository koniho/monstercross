import { smooth } from './math.ts'

// Dialogue reel in playback order. Each pair is one call and its reply.
// Entries are avatar IDs, so the voice follows the rider after a swap.
export type Line = readonly [avatar: number, text: string, start: number, seconds: number]
export const lines: readonly Line[] = [
  [3, "What's in the bag, Trackstand?", 0, 2],
  [0, 'A spare bike for you!', 2, 1.94],
  [1, 'Hey Bonk! Your brakes are on!', 3.94, 2.29],
  [3, "Just makin' it fair!", 6.23, 2.1],
  [0, "Jett! Your chain's squeaking!", 8.33, 1.88],
  [1, 'So are your knees!', 10.21, 1.37],
  [1, 'Trackstand! You moving house?', 11.58, 2.57],
  [0, "Nah, that's Bonk's lunch!", 14.15, 1.79],
  [3, 'Are you gonna ride it or carry it?', 15.94, 2.21],
  [1, "I'll walk it past you!", 18.15, 2.21],
  [0, 'Last one in buys breakfast!', 20.36, 2.17],
  [3, 'So, you. As usual.', 22.53, 2.34],
  [1, 'Hey Bonk! Pick a line!', 24.87, 2.44],
  [3, 'I like both!', 27.31, 1.29],
  [0, 'Jett! Hear that cowbell?', 28.6, 1.95],
  [1, "Yeah! I'm lapping you!", 30.55, 1.87],
]
export type Exchange = NonNullable<ReturnType<typeof banterAt>>

// The theme clock also works silently when the browser defers audio.
// Leave the song to play on its own for several bars between exchanges.
export function banterAt(time: number, onTitle = time) {
  const t = time - 1.9
  if (t < 0) return
  const pair = Math.floor(t / 11)
  const start = 2 * (pair % (lines.length / 2))
  const elapsed = t - pair * 11
  if (elapsed > onTitle) return
  const response = Math.max(1.95, lines[start][3] + 0.14)
  const second = elapsed >= response
  const line = lines[start + (second ? 1 : 0)]
  const age = second ? elapsed - response : elapsed
  const left = Math.max(1.78, line[3] + 0.04) - age
  if (left <= 0) return
  const strength = smooth(age / 0.16) * smooth(left / 0.26)
  return { line, other: lines[start + (second ? 0 : 1)][0], age, left, strength }
}
