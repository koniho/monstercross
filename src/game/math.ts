export const TAU = Math.PI * 2
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrap = (v: number, limit: number) => ((v % limit) + limit) % limit
export const signed = (v: number, limit: number) => wrap(v + limit / 2, limit) - limit / 2

/** Separate streams keep scenery, effects and player actions out of AI decisions. */
export function randomSource(seed: number) {
  let x = seed >>> 0
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}
