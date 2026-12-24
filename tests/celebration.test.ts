import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Euler, Quaternion, Vector3 } from 'three'
import {
  biteAt,
  biteCut,
  Celebration,
  closingTime,
  firstPrint,
  highFiveAt,
  leapCut,
  leaps,
  partyTime,
  pats,
  printTime,
  toastCut,
  toasts,
} from '../src/game/celebration.ts'
import type { SeasonPrint } from '../src/game/album.ts'
import { playable, roster } from '../src/game/lineup.ts'
import { eventAt, schedule } from '../src/game/season.ts'
import { stages } from '../src/game/stages.ts'
import { cardHeight, cardWidth, gather, seats } from '../src/view/friends.ts'
import { hangMedal, medalRadius } from '../src/view/medals.ts'

function partyAt(place: number, avatar = 1) {
  const order = roster.map((_, id) => id)
  order.splice(place - 1, 0, order.shift()!)
  const finish = { order, times: roster.map((_, id) => 60 + order.indexOf(id)), bestLap: 18, cash: 0 }
  const party = new Celebration({ avatar, category: 0, reverse: false, results: Array(8).fill(finish) })
  party.prints = Array.from({ length: 4 }, (_, seed) => ({ seed }) as SeasonPrint)
  return party
}

test('Every rider gets a place, and the first photo always includes the player, even in eighth', () => {
  for (const avatar of playable)
    for (let place = 1; place <= 8; place++) {
      const party = partyAt(place, avatar)
      assert.equal(stages[party.stage], eventAt(schedule.length - 2))
      assert.equal(party.avatars[place - 1], avatar)
      assert.deepEqual(
        [...party.avatars].sort(),
        roster.map((_, id) => id),
      )
      party.time = firstPrint + 2.93
      assert.equal(Math.floor(party.chuckle!.take / 2), avatar)
      assert.ok(gather(party, true).friends[place - 1].laugh > 0)
      const sharing = new Set<number>()
      for (let i = 0; i < 4; i++) {
        const { pair, photo } = party.shot
        assert.equal(photo.seed, i)
        pair.forEach((rank) => sharing.add(rank))
        if (pair[1] === 2) sharing.add(7)
        if (i === 0) assert.ok(sharing.has(place - 1))
        party.flip(1)
      }
      assert.equal(sharing.size, roster.length)
      assert.equal(party.shot.index, 0)
      party.flip(-1)
      assert.equal(party.shot.index, 3)
    }
})

test('The season ranking decides the podium even if another rider wins the last race', () => {
  const order = roster.map((_, id) => id)
  const win = { order, times: order.map((id) => 60 + id), bestLap: 20, cash: 0 }
  const last = { ...win, order: order.slice().reverse() }
  const party = new Celebration({ avatar: 3, category: 2, reverse: true, results: [...Array(7).fill(win), last] })
  assert.equal(party.place, 1)
  assert.deepEqual(party.avatars.slice(0, 3), [3, 1, 2])
  assert.equal(party.count, 1)
  party.flip(-1)
  assert.ok(party.shot.sharing)
  assert.ok(gather(party, true).card)
})

test('Each gesture has one contact sound, the prints run in order and reduced motion holds the poses', () => {
  for (const motion of [true, false]) {
    const party = partyAt(8)
    const sounds: string[] = []
    for (let i = 0; i < 180; i++) party.advance(0.15, motion, (s) => sounds.push(s))
    assert.deepEqual(sounds, [...(motion ? ['highFive', 'pat', 'pat'] : []), 'paper', 'paper', 'paper', 'paper'])
    assert.ok(!party.shot.sharing)
    for (let i = 0; i < 12; i++) party.advance(0.15, motion, () => {})
    assert.ok(party.time < 1)
    party.time = firstPrint + 0.1
    const start = gather(party, false)
    party.time += printTime - 0.2
    assert.deepEqual(gather(party, false), start)
  }
})

test('The high five connects, both pats reach the shoulder and every build can hold a photo', () => {
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      if (i === j) continue
      const party = partyAt(1)
      // Exercise each pair of builds on every step and both ends of the group.
      party.avatars.splice(0, 8, i, j, j, i, j, i, j, i)
      party.time = highFiveAt
      const {
        friends: [first, second],
      } = gather(party, true)
      const gap = first.world(first.arm(1).hand).distanceTo(second.world(second.arm(-1).hand))
      assert.ok(gap > 0.17 && gap < 0.24)
      for (const at of pats) {
        party.time = at
        const { friends } = gather(party, true)
        const shoulder = friends[3].world(friends[3].arm(-1).top)
        const pat = friends[4].world(friends[4].arm(1).hand)
        assert.ok(shoulder.distanceTo(pat) < 0.38 && pat.y > shoulder.y)
      }
      party.prints.push(...party.prints)
      for (let t = 0; t < firstPrint + printTime * 8 + closingTime; t += 0.15) {
        party.time = t
        const { friends, card } = gather(party, true)
        for (const friend of friends)
          for (const { hand, top, grip, amount } of friend.arms) {
            const distance = friend.world(hand).distanceTo(friend.world(top))
            assert.ok(distance <= friend.build.arm * 2 * friend.scale + 0.001)
            if (card && grip && amount === 1) {
              const wrist = friend.world(hand).sub(card.center)
              assert.ok(wrist.length() < 1)
            }
          }
      }
    }
})

test('Both riders reach across with their outside hands, even when the camera changes sides', () => {
  const party = partyAt(1)
  party.prints.push(...party.prints)
  for (const motion of [true, false])
    for (let i = 0; i < party.count; i++) {
      party.time = firstPrint + i * printTime + 1.26
      const { friends, card } = gather(party, motion)
      assert.ok(card)
      const inverse = new Quaternion().setFromEuler(card.tilt).invert()
      for (const [side, rank] of party.shot.pair.entries()) {
        const rider = friends[rank]
        const outside = side === 0 ? 1 : -1
        const arm = rider.arm(outside)
        assert.ok(arm.grip)
        assert.equal(arm.amount, 1)
        assert.equal(rider.arm(-outside).gesture, 'rest')
        assert.ok((arm.hand[2] - arm.top[2]) * outside < 0)
        const wrist = rider.world(arm.hand).sub(card.center).applyQuaternion(inverse)
        const edge = card.reverse ? outside : -outside
        assert.equal(arm.grip.side, edge)
        assert.ok(Math.abs(wrist.z) < 0.01)
        assert.ok(Math.abs(wrist.x - (edge * cardWidth) / 2) < 0.14)
      }
    }
})

test('The quiet rider keeps a grip while flexing or shaking their head and wiping their brow', () => {
  for (let place = 1; place <= roster.length; place++) {
    const party = partyAt(place)
    party.prints.push(...party.prints)
    for (let i = 0; i < party.count; i++) {
      const start = firstPrint + i * printTime
      party.time = start + 3.26
      const { rank, sign, kind } = party.response!
      const { friends } = gather(party, true)
      const rider = friends[rank]
      const hand = rider.arm(sign)
      assert.notEqual(rank, party.speaker)
      assert.equal(rider.laugh, 0)
      assert.equal(hand.gesture, party.shot.reverse ? 'wipe' : 'flex')
      assert.equal(hand.amount, 1)
      assert.equal(rider.arm(-sign).gesture, 'hold')
      assert.equal(rider.arm(-sign).amount, 1)
      assert.equal(gather(party, false).friends[rank].arm(sign).gesture, 'rest')
      assert.equal(party.voice?.take, (kind === 'flex' ? 8 : 16) + rider.id)
      if (kind === 'flex') {
        assert.ok(hand.hand[1] > hand.top[1] + rider.build.arm * 0.74)
        assert.ok((hand.hand[2] - hand.top[2]) * sign > 0.15)
      } else {
        const pose = (age: number) => {
          party.time = start + age
          return gather(party, true).friends[rank]
        }
        assert.ok(Math.abs(pose(2.81).glance - pose(3.07).glance) > 0.55)
        // Measure in the moving head frame, so a stationary glove and
        // a bobbing head alone cannot satisfy the sweep.
        const brow = (age: number) => {
          const p = pose(age)
          const head = new Quaternion().setFromEuler(new Euler(p.tilt, p.glance, p.nod, 'YZX'))
          const wrist = new Vector3(...p.arm(sign).hand).sub(new Vector3(...p.head))
          wrist.applyQuaternion(head.invert()).divideScalar(p.build.head)
          assert.ok(wrist.y > 0.2 && wrist.x > 0.45)
          return wrist.z * sign
        }
        assert.ok(brow(3.2) < -0.2 && brow(3.77) > 0.3)
      }
    }
  }
})

test('The free elbow sweeps continuously and the forearm stays behind the edges of the paper', () => {
  const party = partyAt(1)
  party.prints.push(...party.prints)
  for (const id of roster.keys()) {
    for (let i = 0; i < party.count; i++) {
      party.time = firstPrint + i * printTime
      const { rank, sign } = party.response!
      const previousRank = party.avatars.indexOf(id)
      party.avatars[previousRank] = party.avatars[rank]
      party.avatars[rank] = id
      let previous: Vector3 | undefined
      for (let frame = 142; frame < 264; frame++) {
        party.time = firstPrint + i * printTime + frame / 60
        const { friends, card } = gather(party, true)
        const rider = friends[rank]
        const arm = rider.arm(sign)
        const joint = rider.elbow(arm)
        if (previous) assert.ok(previous.distanceTo(joint) < 0.18, 'Elbow flipped during the lift')
        previous = joint
        const elbow = rider.world(joint.toArray())
        const wrist = rider.world(arm.hand)
        const inverse = new Quaternion().setFromEuler(card!.tilt).invert()
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const point = elbow.clone().lerp(wrist, u).sub(card!.center).applyQuaternion(inverse)
          const x = Math.max(0, Math.abs(point.x) - cardWidth / 2)
          const y = Math.max(0, Math.abs(point.y) - cardHeight / 2)
          assert.ok(Math.hypot(x, y, point.z) > 0.14, 'Arm passed through the print')
        }
      }
    }
  }
})

test('The opening exhale, high five and closing fist bump use those riders’ own voices', () => {
  const party = partyAt(8)
  party.prints = []
  party.time = 1
  assert.equal(party.voice?.take, 16 + party.avatars[2])
  assert.equal(gather(party, true).friends[2].arm(-1).gesture, 'wipe')
  party.time = highFiveAt
  assert.equal(party.voice?.take, party.avatars[0])
  assert.ok(party.voice?.cheer)
  party.time += 0.22
  assert.ok(gather(party, true).friends[0].jaw > 1)
  party.time = firstPrint + 2.99
  assert.ok(party.chuckle && party.voice)
  party.flip(1)
  assert.equal(party.voice, undefined)
  assert.equal(party.chuckle, undefined)
  party.time = firstPrint + printTime + 0.71
  assert.equal(party.voice?.take, party.avatars[5])
  assert.ok(party.voice?.cheer)
})

test('Other friends chat between reactions and follow the camera across the print', () => {
  for (const avatar of playable)
    for (let place = 1; place <= 8; place++) {
      const party = partyAt(place, avatar)
      party.prints.push(...party.prints)
      const topics = new Set<number>()
      for (let shot = -1; shot < party.count; shot++) {
        const opening = shot < 0
        const start = opening ? 0 : firstPrint + shot * printTime
        party.time = start + (opening ? 0.43 : 0.71)
        const question = party.conversation?.line
        if (!question) continue
        const { rank, other, take, pan } = question
        assert.equal(take % roster.length, party.avatars[rank])
        assert.notEqual(rank, other)
        topics.add(Math.floor(take / (2 * roster.length)))
        assert.ok(Math.abs(pan) > 0.5)
        const { pair, reverse } = party.shot
        const focus = opening ? [0, 1, 2] : [...pair, 7]
        assert.ok(!focus.includes(rank) && !focus.includes(other))
        const { friends } = gather(party, true)
        assert.equal(Math.sign(pan), Math.sign(friends[rank].x) * (!opening && reverse ? -1 : 1))
        assert.ok(friends[rank].jaw > 0.18)
        party.time = start + (opening ? 1.9 : 1.57)
        const answer = party.conversation!.line!
        assert.equal(answer.rank, other)
        assert.equal(answer.other, rank)
        assert.equal(answer.take % roster.length, party.avatars[other])
        assert.equal(Math.floor(answer.take / roster.length), Math.floor(take / roster.length) + 1)
        assert.ok(answer.pan * pan > 0 && answer.pan !== pan)
      }
      assert.equal(topics.size, 6)
    }
})

test('The side conversation leaves room for featured voices and continues on the next pass', () => {
  for (const count of [0, 4, 8]) {
    const party = partyAt(1)
    party.prints = Array.from({ length: count }, () => ({}) as SeasonPrint)
    let previous = -1
    let questions = 0
    for (let pass = 0; pass < 3; pass++) {
      do {
        const chat = party.conversation?.line
        if (chat) {
          assert.ok(!party.voice && !party.chuckle)
          const row = Math.floor(chat.take / roster.length)
          if (row % 2 === 0 && chat.age < 1 / 30) {
            assert.equal(row / 2, (previous + 1) % 6)
            previous = row / 2
            questions++
          }
        }
        party.advance(1 / 30, true, () => {})
      } while (party.time > 0)
    }
    assert.equal(questions, 1 + 3 * (count === 8 ? 5 : count === 4 ? 3 : 1))
  }
})

test('The friends keep looking at each other through the pause for the opening sigh', () => {
  const party = partyAt(1)
  const glance = (time: number) => {
    party.time = time
    return gather(party, true).friends[3].glance
  }
  const asking = glance(0.52)
  const listening = glance(1.13)
  assert.ok(party.voice && !party.conversation?.line)
  const replying = glance(1.86)
  assert.ok(Math.min(asking, listening, replying) > 0.65)
  assert.ok(Math.abs(glance(0.73) - glance(0.75)) < 0.05)
  assert.ok(gather(party, false).friends[3].glance < 0)
})

test('All eight choices get a turn, then the group closes in and laughs together', () => {
  const party = partyAt(1)
  party.prints = Array.from({ length: 8 }, (_, seed) => ({ seed }) as SeasonPrint)
  for (let i = 0; i < 8; i++) {
    party.time = firstPrint + i * printTime + 1.87
    assert.equal(party.shot.photo.seed, i)
    assert.equal(gather(party, true).card?.reverse, i < 4 ? !!(i % 2) : !(i % 2))
  }
  party.time = firstPrint + 8 * printTime + 0.71
  const {
    friends: [, , , , , left, right],
  } = gather(party, true)
  assert.ok(left.world(left.arm(-1).hand).distanceTo(right.world(right.arm(1).hand)) < 0.35)
  party.time += 0.87
  const { friends, card } = gather(party, true)
  assert.equal(card, undefined)
  assert.equal(Math.floor(party.chuckle!.take / 2), party.avatars[7])
  for (const [rank, sign] of [
    [0, 1],
    [2, -1],
  ]) {
    const hand = friends[7].world(friends[7].arm(sign).hand)
    assert.ok(hand.distanceTo(friends[rank].world(friends[rank].arm(-sign).top)) < 0.4)
  }
})

function champion(avatar: number, place = 1, category = 2) {
  const party = partyAt(place, avatar)
  const { order, times } = { order: roster.map((_, id) => id), times: roster.map((_, id) => 60 + id) }
  order.splice(place - 1, 0, order.shift()!)
  const finish = { order, times, bestLap: 18, cash: 0 }
  const title = new Celebration({ avatar, category, reverse: false, results: Array(8).fill(finish) })
  title.prints = party.prints
  return title
}

test('Only a World Cup title opens with the medal party', () => {
  assert.ok(champion(1).champion)
  assert.equal(champion(1).partyAge, 0)
  for (const [place, category] of [
    [2, 2],
    [3, 2],
    [1, 1],
    [1, 0],
  ]) {
    const party = champion(1, place, category)
    assert.equal(party.champion, false)
    assert.equal(party.partyAge, undefined)
    assert.equal(party.opening, firstPrint)
    assert.ok(gather(party, true).friends[0].seated)
  }
})

test('The medal party has one sound per bite and toast, then the usual photos in order', () => {
  for (const motion of [true, false]) {
    const party = champion(0)
    const sounds: string[] = []
    const length = partyTime + printTime * 4 + closingTime
    for (let i = 0; i < length / 0.1 - 1; i++) party.advance(0.1, motion, (s) => sounds.push(s))
    const prints = Array(4).fill('paper')
    assert.deepEqual(sounds, [...(motion ? ['bite', 'toast', 'toast', 'spray'] : []), ...prints])
    party.time = 1
    party.flip(1)
    assert.ok(party.shot.sharing)
    assert.equal(party.shot.index, 0)
    assert.equal(party.partyAge, undefined)
    const { friends } = gather(party, motion)
    // Everybody sits back down, with the medals around their necks.
    for (const rank of [0, 1, 2]) {
      assert.ok(friends[rank].seated && friends[rank].y === 0)
      const { at, from } = hangMedal(friends[rank], rank, undefined)
      assert.equal(from.length, 2)
      assert.ok(at.y < friends[rank].world(friends[rank].shoulders).y)
    }
  }
})

test('The gold reaches the winner’s teeth and both toasts make contact, whoever wins', () => {
  for (const avatar of playable) {
    const party = champion(avatar)
    party.time = biteAt + 0.1
    const winner = gather(party, true).friends[0]
    const gold = hangMedal(winner, 0, party.time)
    assert.ok(gold.held)
    assert.ok(gold.at.distanceTo(winner.mouth) < medalRadius + 0.12)
    for (const [i, at] of toasts.entries()) {
      party.time = at
      const { friends } = gather(party, true)
      const gap = hangMedal(friends[0], 0, at).at.distanceTo(hangMedal(friends[i + 1], i + 1, at).at)
      assert.ok(Math.abs(gap - 2 * medalRadius) < 0.08, String(gap))
    }
  }
})

test('Everyone leaps together and nobody snaps, sinks into a step or stretches an arm', () => {
  for (const avatar of playable) {
    const party = champion(avatar)
    for (const at of leaps.filter((at) => at > 0)) {
      party.time = at + 0.3
      assert.ok(gather(party, true).friends.every((p) => p.hop > 0.7))
    }
    let last: Vector3[] | undefined
    let shot = 0
    const start = -closingTime
    for (let i = 0; i < (partyTime + closingTime) * 60; i++) {
      const t = start + i / 60
      party.time = t < 0 ? party.opening + printTime * party.count + closingTime + t : t
      const age = party.partyAge
      assert.ok(age !== undefined && Math.abs(age - t) < 1e-6)
      const { friends, card } = gather(party, true)
      assert.equal(card, undefined)
      const points = friends.flatMap((p, rank) => {
        const floor = seats[rank]?.y ?? 0
        for (const { ankle } of p.legs) assert.ok(p.world(ankle).y > floor + 0.1)
        for (const { hand, top } of p.arms)
          assert.ok(p.world(hand).distanceTo(p.world(top)) <= p.build.arm * 2 * p.scale + 0.001)
        const medal = rank < 3 ? [hangMedal(p, rank, age).at] : []
        return [p.world(p.head), ...p.arms.map(({ hand }) => p.world(hand)), ...medal]
      })
      const now = Number(t >= biteCut) + Number(t >= toastCut) + Number(t >= leapCut)
      if (last && now === shot) points.forEach((p, j) => assert.ok(p.distanceTo(last![j]) < 0.55, `${j} at ${t}`))
      last = points
      shot = now
    }
  }
})

test('Reduced motion holds one pose in each shot of the medal party', () => {
  const party = champion(3)
  for (const [from, to] of [
    [0, biteCut],
    [biteCut, toastCut],
    [toastCut, leapCut],
    [leapCut, partyTime],
  ]) {
    party.time = from + 0.05
    const start = gather(party, false)
    party.time = to - 0.05
    assert.deepEqual(gather(party, false), start)
  }
})
