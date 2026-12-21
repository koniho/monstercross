import type { SeasonPrint } from './album.ts'
import { avatarFor, roster } from './lineup.ts'
import { wrap } from './math.ts'
import { finalStage, scoreSeason, type Season } from './season.ts'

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
  private readonly firstPair: number
  private lastTopic = 0
  prints: SeasonPrint[] = []
  time = 0

  constructor(run: Season) {
    const { order, place } = scoreSeason(run)
    this.avatars = order.map((id) => avatarFor(id, run.avatar))
    this.place = place
    this.firstPair = place === 8 ? 2 : neighbours.findIndex(([a, b]) => a === place - 1 || b === place - 1)
  }

  // With no readable negatives (e.g. an old checkpoint), the riders
  // pass around a candid taken here at the podium instead.
  get count() {
    return Math.max(1, this.prints.length)
  }
  get closingAge() {
    return this.time - (firstPrint + this.count * printTime)
  }
  get shot() {
    const index = Math.floor((this.time - firstPrint) / printTime)
    const sharing = index >= 0 && index < this.count
    return {
      index,
      sharing,
      reverse: (index % 2 === 1) !== index >= neighbours.length,
      pair: neighbours[wrap(index + this.firstPair, neighbours.length)],
      age: sharing ? this.time - firstPrint - printTime * index : 0,
      photo: this.prints[index],
    }
  }

  // One nearby rider at a time. Their shoulders, face and audio all
  // react to the same moment, even when a photo is revisited by hand.
  laughAge(rank: number, motion = true) {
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
    const response = this.response
    if (!response) return
    const { rank, kind, sign } = response
    const { row, delay } = replies[kind]
    const age = response.age - delay
    if (age < 0 || age >= voiceTime) return
    const pan = this.shot.sharing ? sign * 0.32 : rank === 5 ? -0.54 : 0.24
    return { age, pan, take: row * roster.length + this.avatars[rank], cheer: kind === 'cheer' }
  }

  // Two friends at the edge of the group chat during the handoff, then
  // yield to the laugh. The wide shot leaves a gap for the opening sigh.
  get conversation() {
    const shot = this.shot
    const opening = this.time < highFiveAt && !this.lastTopic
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
    this.time = firstPrint + next * printTime + 0.44
  }

  advance(dt: number, motion: boolean, play: (effect: 'highFive' | 'pat' | 'paper') => void) {
    const last = this.time
    this.time += dt
    const crossed = (point: number) => last < point && this.time >= point
    if (motion && crossed(highFiveAt)) play('highFive')
    if (motion && pats.some(crossed)) play('pat')
    const { sharing, index } = this.shot
    if (sharing && crossed(firstPrint + index * printTime)) play('paper')
    // Linger together after the last print. Only the player can leave.
    if (this.closingAge >= closingTime) {
      this.time = 0
      // Only play the opener on entry. Continue the conversation reel
      // where this album ended, even with just the fallback candid.
      this.lastTopic += talkOnPrint.slice(0, this.count).filter(Boolean).length
    }
  }
}
