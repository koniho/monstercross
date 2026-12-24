import type { SeasonPrint } from './album.ts'
import { avatarFor, roster } from './lineup.ts'
import { wrap } from './math.ts'
import { categories, finalStage, scoreSeason, type Season } from './season.ts'

// Seconds on the post-race clock. Contact sounds and the two riders on
// either side of a gesture use the same moment, even at a low frame rate.
export const highFiveCut = 1.96
export const highFiveAt = highFiveCut + 0.82
export const patCut = highFiveCut + 2.48
export const pats = [patCut + 0.84, patCut + 1.29]
export const firstPrint = patCut + 2.5
export const printTime = 4.4
export const chuckleTime = 1.32
export const voiceTime = 0.96
export const closingTime = 4

// A World Cup title swaps the quiet opening for a medal party: a wide shot,
// the winner testing the gold with their teeth, two toasts, then a last
// round of jumps together. The same clock runs from the closing shot.
export const biteCut = 3
export const biteAt = 4.3
export const raiseAt = 5.45
export const toastCut = 6.4
export const toasts = [7.4, 8.5]
export const leapCut = 9.6
export const leaps = [-3.3, -2.3, -1.3, 10.4, 11.4, 12.4]
export const partyTime = 13.4
// Two friends open a Crossed Heart over the podium.
export const sprays = [
  [-4, 1.9],
  [10.05, partyTime + 1],
]
const partyLaugh = biteAt + 0.62
// Shouts from around the group, by season place. One voice at a time.
const shouts = [
  [-3.2, 4],
  [-2.1, 2],
  [-0.9, 5],
  [0.3, 0],
  [1.35, 6],
  [2.1, 3],
  [5.55, 0],
  [7.45, 1],
  [8.55, 2],
  [10.35, 7],
  [11.35, 0],
  [12.35, 4],
] as const
// Each row on the voice reel contains the whole roster. Time the breath
// to the action, leaving the first part of the wind-up silent.
const replies = {
  cheer: { row: 0, delay: -0.06 },
  flex: { row: 1, delay: 0.39 },
  wipe: { row: 2, delay: 0.76 },
} as const
const laughStarts = [
  highFiveAt + 0.14,
  highFiveAt + 0.42,
  highFiveAt,
  pats[0] + 0.13,
  pats[1] + 0.05,
  0.35,
  0.79,
  1.11,
]
const lastLaugh = [1.52, 1.69, 1.17, 2.03, 2.46, 0.65, 0.88, 1.29]

// Six question/answer pairs on the side conversation reel, one row per
// line in roster order. Leave a few prints to just the people in frame.
const conversations = 6
const talkOnPrint = [1, 2, undefined, 3, 4, undefined, 5]

// Pairs are zero-based season places, from camera left to right. The last
// person leans over the winner's shoulder to see the same print.
export const neighbours = [
  [1, 0],
  [5, 6],
  [0, 2],
  [3, 4],
] as const

export class Celebration {
  readonly stage = finalStage
  readonly avatars: number[]
  readonly place: number
  readonly champion: boolean
  private readonly firstPair: number
  private lastTopic = 0
  prints: SeasonPrint[] = []
  time = 0

  constructor(run: Season) {
    const { order, place } = scoreSeason(run)
    this.avatars = order.map((id) => avatarFor(id, run.avatar))
    this.place = place
    this.champion = place === 1 && run.category === categories.length - 1
    this.firstPair = place === 8 ? 2 : neighbours.findIndex(([a, b]) => a === place - 1 || b === place - 1)
  }

  // With no readable negatives (e.g. an old checkpoint), the riders
  // pass around a candid taken here at the podium instead.
  get count() {
    return Math.max(1, this.prints.length)
  }
  // Photos start once the opening scene is over.
  get opening() {
    return this.champion ? partyTime : firstPrint
  }
  // Seconds on the party clock, or nothing while photos are going around.
  // The closing shot counts up to zero and leads into the next opening.
  get partyAge() {
    if (!this.champion || this.shot.sharing) return
    return this.closingAge >= 0 ? this.closingAge - closingTime : this.time
  }
  // Reduced motion holds one clear pose for each shot.
  partyPose(motion: boolean) {
    const t = this.partyAge
    if (motion || t === undefined) return t
    if (t < biteCut) return 0
    if (t < toastCut) return biteAt + 0.1
    return t < leapCut ? toasts[0] : leapCut
  }
  get closingAge() {
    return this.time - (this.opening + this.count * printTime)
  }
  get shot() {
    const index = Math.floor((this.time - this.opening) / printTime)
    const sharing = index >= 0 && index < this.count
    return {
      index,
      sharing,
      reverse: (index % 2 === 1) !== index >= neighbours.length,
      pair: neighbours[wrap(index + this.firstPair, neighbours.length)],
      age: sharing ? this.time - this.opening - printTime * index : 0,
      photo: this.prints[index],
    }
  }

  // One nearby rider at a time. Their shoulders, face and audio all
  // react to the same moment, even when a photo is revisited by hand.
  laughAge(rank: number, motion = true) {
    const party = this.partyPose(motion)
    if (party !== undefined) return rank ? wrap(party + rank * 0.83, 3.1) - 0.7 : party - partyLaugh
    if (motion && this.closingAge >= 0) return this.closingAge - lastLaugh[rank]
    const { sharing, age, pair } = this.shot
    if (sharing) {
      const elapsed = (motion ? age : 2.9) - 2.28
      if (rank === pair[0]) return elapsed - 0.27
      if (rank === pair[1]) return elapsed
      if (rank === 7 && pair[1] === 2) return elapsed - 0.43
    }
    return (motion ? this.time : highFiveAt) - laughStarts[rank]
  }

  // Pick the speaker for the whole shot, including the silent lead-in.
  // Their friend can start a different reaction before the laugh begins.
  get speaker() {
    if (this.partyAge !== undefined) return 0
    const { sharing, pair, index } = this.shot
    if (sharing) {
      // The winner sits in two pairs. Give the other neighbour a turn
      // if the player has already laughed at the first picture.
      const side = (index + Math.floor(index / neighbours.length)) % 2
      const player = this.place - 1
      return index === 0 ? player : pair[side] === player ? pair[1 - side] : pair[side]
    }
    if (this.closingAge >= 0) return 7
    return this.time < patCut ? 1 : 3
  }

  get chuckle() {
    const { sharing, pair, index } = this.shot
    const rank = this.speaker
    const age = this.laughAge(rank)
    if (age < 0 || age >= chuckleTime) return
    const pan = rank === 7 ? 0 : sharing ? (rank === pair[0] ? -0.23 : 0.23) : -0.21
    const take = this.avatars[rank] * 2 + Number(!sharing || index >= neighbours.length)
    return { age, pan, take }
  }

  // The rider across from the one laughing answers with their free arm.
  // Let the next visit to a pair play differently if all eight prints survived.
  get response() {
    if (this.partyAge !== undefined) return
    const { sharing, pair, reverse, age } = this.shot
    if (sharing) {
      const right = pair[0] === this.speaker
      return {
        rank: pair[right ? 1 : 0],
        sign: right ? 1 : -1,
        kind: reverse ? 'wipe' : 'flex',
        age: age - 2.4,
      } as const
    }
    if (this.time < highFiveCut) return { rank: 2, sign: -1, kind: 'wipe', age: this.time } as const
    if (this.time < patCut) return { rank: 0, sign: 1, kind: 'cheer', age: this.time - highFiveAt } as const
    if (this.closingAge >= 0) return { rank: 5, sign: -1, kind: 'cheer', age: this.closingAge - 0.71 } as const
  }

  get voice() {
    const party = this.partyAge
    if (party !== undefined) {
      const shout = shouts.find(([at]) => party >= at && party < at + voiceTime)
      if (!shout) return
      const [at, rank] = shout
      const pan = [0.05, -0.24, 0.24, 0.4, 0.58, -0.58, -0.4, 0.12][rank]
      return { age: party - at, pan, rank, take: this.avatars[rank], cheer: true }
    }
    const response = this.response
    if (!response) return
    const { rank, kind, sign } = response
    const { row, delay } = replies[kind]
    const age = response.age - delay
    if (age < 0 || age >= voiceTime) return
    const pan = this.shot.sharing ? sign * 0.32 : rank === 5 ? -0.54 : 0.24
    return { age, pan, rank, take: row * roster.length + this.avatars[rank], cheer: kind === 'cheer' }
  }

  // Two friends at the edge of the group chat during the handoff, then
  // yield to the laugh. The wide shot leaves a gap for the opening sigh.
  get conversation() {
    const shot = this.shot
    const opening = !this.champion && this.time < highFiveAt && !this.lastTopic
    const exchange = opening ? 0 : shot.sharing ? talkOnPrint[shot.index] : undefined
    if (exchange === undefined) return
    // Never borrow a voice from the featured pair, or the rider peeking
    // over the podium. The overhead view looks from the other side.
    const left = !opening && (shot.pair === neighbours[0] || shot.pair === neighbours[3])
    const pair = left ? neighbours[1] : neighbours[3]
    const topic = (exchange + this.lastTopic) % conversations
    const t = opening ? this.time : shot.age
    const answer = opening ? replies.wipe.delay + voiceTime : this.speaker === shot.pair[1] ? 1.27 : 1.46
    const end = answer + voiceTime
    if (t >= end) return
    const second = t >= answer
    const age = t - (second ? answer : opening ? 0.04 : 0.3)
    const length = opening && !second ? replies.wipe.delay - 0.06 : voiceTime
    // Keep looking at the other rider during the pause between lines.
    if (age < 0 || age >= length) return { pair, t, end }
    const i = (topic + 1 + Number(second)) % 2
    const rank = pair[i]
    const pan = ((left ? -0.63 : 0.63) + (i ? 0.09 : -0.09)) * (!opening && shot.reverse ? -1 : 1)
    const row = topic * 2 + Number(second)
    const line = { age, pan, rank, other: pair[1 - i], take: row * roster.length + this.avatars[rank] }
    return { pair, t, end, line }
  }

  flip(direction: number) {
    const { index, sharing } = this.shot
    const next = sharing ? wrap(index + direction, this.count) : direction < 0 ? this.count - 1 : 0
    this.time = this.opening + next * printTime + 0.44
  }

  advance(
    dt: number,
    motion: boolean,
    play: (effect: 'highFive' | 'pat' | 'paper' | 'bite' | 'toast' | 'spray') => void,
  ) {
    const last = this.time
    this.time += dt
    const crossed = (point: number) => last < point && this.time >= point
    if (motion && this.champion) {
      if (crossed(biteAt)) play('bite')
      if (toasts.some(crossed)) play('toast')
      if (crossed(sprays[1][0])) play('spray')
    } else if (motion) {
      if (crossed(highFiveAt)) play('highFive')
      if (pats.some(crossed)) play('pat')
    }
    const { sharing, index } = this.shot
    if (sharing && crossed(this.opening + index * printTime)) play('paper')
    // Linger together after the last print. Only the player can leave.
    if (this.closingAge >= closingTime) {
      this.time = 0
      // Only play the opener on entry. Continue the conversation reel
      // where this album ended, even with just the fallback candid.
      this.lastTopic += talkOnPrint.slice(0, this.count).filter(Boolean).length
    }
  }
}
