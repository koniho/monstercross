import { freshProfile } from '../src/game/profile.ts'
import { enterSeason, finishRound, schedule } from '../src/game/season.ts'

// Finishing last in every race unlocks Reverse without promoting anyone
// or opening any additional stages.
export function afterSeason() {
  const profile = freshProfile()
  const run = enterSeason(profile.seasons, { avatar: 0, category: 0, reverse: false })
  for (const _ of schedule) {
    run.shop = false
    finishRound(profile.seasons, {
      order: [1, 2, 3, 4, 5, 6, 7, 0],
      times: [91, 84, 85, 86, 87, 88, 89, 90],
      cash: 0,
      bestLap: 29,
    })
  }
  return profile
}
