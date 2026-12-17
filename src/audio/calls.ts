import type { Race } from '../game/race.ts'
import type { RaceEvent } from '../game/rider.ts'

// Start and duration, in seconds, in the single mono heckles recording.
// Each slice includes the last consonant, the outdoor decay and a guard gap.
export const calls = {
  grid: [
    [0, 1.94], // It's a race, you know!
    [1.94, 2], // Do you need a push?
    [3.94, 1.9], // Hurry up, I'm hungry!
    [5.84, 1.43], // Light it up!
  ],
  banter: [
    [7.27, 3.2], // Last one buys the beer!
    [10.47, 2.36], // Nice bike! Does it go?
    [12.83, 3.04], // You've got gears, use 'em!
    [20.04, 2.15], // Get the training wheels!
    [22.19, 2.16], // You call that a sprint?
    [24.35, 2.85], // Your delivery's late!
    [74.86, 2.72], // Hey! Your brakes are on!
    [102.74, 1.91], // Is your chain on?
  ],
  chase: [
    [15.87, 2.19], // I can walk faster!
    [18.06, 1.98], // My grandma's faster!
    [79.95, 2.2], // My grandpa passed you!
  ],
  carry: [
    [27.2, 2.6], // Nice day for a walk!
    [29.8, 2.63], // It's faster if you ride it!
    [32.43, 2.89], // Run, run, run!
    [77.58, 2.37], // Get back on your bike!
  ],
  contact: [
    [35.32, 1.91], // Pick a lane!
    [37.23, 2.15], // Oh, come on!
  ],
  crash: [
    [39.38, 1.8], // You can't park there!
    [41.18, 1.84], // Nice face plant!
    [43.02, 2.66], // Someone call a cab!
  ],
  mud: [
    [45.68, 2.66], // How's the mud taste?
    [48.34, 1.63], // Get a shovel!
    [49.97, 2.35], // Nice mud bath!
  ],
  splash: [
    [92.96, 2.07], // You missed a spot!
    [95.03, 1.99], // Nice splash!
    [97.02, 2.15], // You needed a bath!
    [104.65, 1.46], // Do it again!
  ],
  cheer: [
    [52.32, 2.4], // Yeah! Send it!
    [54.72, 2.35], // Ride it like you stole it!
    [59.42, 2.14], // Come on, you got this!
    [61.56, 1.92], // Use your legs!
    [63.48, 2.72], // Up, up, up, up!
    [66.2, 1.76], // On the inside!
    [71.43, 1.32], // Let's go!
    [72.75, 2.11], // Go! Go! Go!
  ],
  sprint: [
    [57.07, 2.35], // Go, go, go!
    [67.96, 1.96], // Throw the bike!
    [69.92, 1.51], // All the way!
    [99.17, 1.75], // Bring it home!
    [100.92, 1.82], // Beat 'em to the line!
  ],
  bellLap: [
    [82.15, 1.55], // One to go!
    [83.7, 3.64], // One more! Let's go!
  ],
  trackstand: [[87.34, 2.02]], // Go Trackstand, go!
  jett: [[89.36, 1.92]], // Let's go, Jett!
  bonk: [[91.28, 1.68]], // Let's go, Bonk!
} as const

export type Section = keyof typeof calls

// Remember the most recent use of each line across restarts. Randomly
// break ties, then exhaust a section before using the same call again.
export class CallBook {
  private readonly used = new Map<number, number>()
  private count = 0

  pick(section: Section, random: () => number) {
    const group = calls[section]
    let pick: readonly [number, number] = group[0]
    let best = Infinity
    for (const clip of group) {
      const score = (this.used.get(clip[0]) ?? 0) + random()
      if (score < best) {
        best = score
        pick = clip
      }
    }
    this.used.set(pick[0], ++this.count)
    return pick
  }
}

export function sectionFor(race: Race, event: RaceEvent | undefined, sprint: boolean, chance: number): Section {
  if (race.phase === 'ready') return 'grid'
  if (event === 'crash') return 'crash'
  if (sprint) return 'sprint'
  const rider = race.player
  if (event === 'lap') return rider.avatar === 0 ? 'trackstand' : rider.avatar === 1 ? 'jett' : 'bonk'
  if (event === 'last') return 'bellLap'
  if (rider.carry || event === 'carry') return 'carry'
  if (event === 'splash') return 'splash'
  if (rider.surface === 'mud') return 'mud'
  if (event === 'bump' || event === 'check' || event === 'rail') return 'contact'
  if (event === 'pass' || event === 'clean' || event === 'boost') return 'cheer'
  if ((rider.chasing || rider.speed < 7) && chance < 0.48) return 'chase'
  return chance < 0.56 ? 'banter' : 'cheer'
}
