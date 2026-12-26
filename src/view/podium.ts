import type { raceStages } from '../game/stages.ts'

// Adding a course also requires a stand and a matching prize.
export type PerStage<T> = readonly T[] & { length: (typeof raceStages)['length'] }

export const stepHeights = [2.8, 2.24, 1.83]

// One set of bounds for the live podium, printed results and hit targets.
// Coordinates are in HUD units, with (0, 0) at the top left.
export function podiumLayout(w: number, h: number, photos: boolean) {
  const tall = w / h < 1.25
  const span = Math.min(w, h * 2.46)
  const margin = (w - span) * 0.5 + span * 0.022
  const foot = tall ? h * 0.845 : h - Math.min(141, h * 0.15)
  const shelf = tall ? Math.min(h * 0.435, w * 0.91) : 0
  const boardW = tall ? (photos ? 0.577 : 0.89) * w : Math.min(span * 0.298, h * 0.62)
  const board = {
    x: tall && !photos ? (w - boardW) / 2 : w - margin - boardW,
    y: tall ? shelf : h * 0.041,
    w: boardW,
    h: foot - (tall ? shelf + 10 : h * 0.066),
  }
  const photo = {
    x: margin,
    y: board.y,
    w: tall ? board.x - margin * 1.93 : Math.min(span * 0.213, h * 0.448),
    h: board.h,
  }
  const left = photos ? photo.x + photo.w + 8 : margin
  const center = tall ? w / 2 : (left + board.x) / 2
  const bottom = tall ? shelf + 2 : foot + 4
  const height = Math.min(bottom * 0.798, (tall ? w * 1.065 : (board.x - left) * 1.128) * (10 / 14))
  const stand = { x: center, y: bottom - height / 2, w: height * 1.4, h: height }
  return { tall, margin, foot, photo, board, stand, heading: bottom - height }
}

export type PodiumLayout = ReturnType<typeof podiumLayout>
