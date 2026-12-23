import { tr } from '../i18n/index.ts'
import { onTape } from './turns.ts'
import type { Session } from './session.ts'
import { fieldExit, fieldPlank, practiceHill, sandPit } from './field.ts'
import { drills, type Drill } from './training.ts'
import { hopNow, isRunning, packedSandGrip } from './rider.ts'
import { upcomingGap } from './barriers.ts'
import { itemText } from './feedback.ts'
import { unsafeCarry } from './physics.ts'
import { roster } from './lineup.ts'

export function welcomeLine(avatar: number) {
  return [tr('Hey, {name}!', { name: roster[avatar].name }), tr('Ready to race?'), tr('Or should we train first?')]
}

// Cue the action Mika wants now. A reminder about an upcoming hop
// should still light the pedal key until it's time to jump.
const guides = {
  pedal: { touch: 'stick', keys: ['pedal'] },
  steer: { touch: 'stick', keys: ['left', 'right'] },
  resume: { touch: 'stick', keys: ['pedal', 'carry'] },
  brake: { touch: 'brake', keys: ['brake'] },
  left: { touch: 'turn', keys: ['brake', 'left'] },
  right: { touch: 'turn', keys: ['brake', 'right'] },
  hop: { touch: 'hop', keys: ['jump'] },
  sprint: { touch: 'hop', keys: ['sprint'] },
  carry: { touch: 'carry', keys: ['carry'] },
  release: { touch: 'release', keys: ['release'] },
  boost: { touch: 'boost', keys: ['sprint', 'carry'] },
  sand: { touch: 'sand', keys: ['sprint', 'carry'] },
} as const
type Guide = keyof typeof guides
export type TouchGuide = (typeof guides)[Guide]['touch']
export type TrainingKey = (typeof guides)[Guide]['keys'][number]

const cheers: Record<Drill, string> = {
  pedal: 'There you go!',
  steer: 'Looking sharp!',
  turns: 'Both bends nailed!',
  hill: 'Over the top!',
  brake: 'Nice and easy!',
  sprint: 'Save some for me!',
  hop: 'Both wheels up!',
  skid: 'Nice slide!',
  carry: 'Back in the saddle!',
  boost: 'See you at the fence!',
  plank: 'Clean over!',
  double: 'Two for two!',
  sand: 'You made it across!',
  handup: 'Good catch!',
}

export function coachLine(game: Session) {
  const { race, input } = game
  const r = race.player,
    t = race.training!
  const touch = input.usingTouch,
    pad = input.usingPad
  const turn = touch
    ? 'Point Pedal where you want to ride'
    : input.pointing
      ? 'Point the left stick where you want to ride'
      : pad
        ? 'Tilt the left stick'
        : 'Steer with {left} or {right}'
  const controls = {
    pedal: input.label('pedal'),
    brake: input.label('brake'),
    left: input.label('left'),
    right: input.label('right'),
    carry: input.label('carry'),
    jump: input.label('jump'),
    sprint: input.label('sprint'),
    boost: input.label('boost'),
    count: drills.length,
    drill: t.last ? tr(drills.find((d) => d.id === t.last)!.label) : '',
  }
  const next = t.nextDrill
  const say = (title: string, tip: string, beat: 'call' | 'now' | 'win' = 'call', guide?: Guide) => ({
    title: tr(title, controls),
    tip: tr(input.pointing ? tip.replace('{pedal}', 'the left stick') : tip, controls),
    beat,
    guide: touch && guide ? guides[guide].touch : undefined,
    keys: game.trainingKeyboard && guide ? guides[guide].keys : undefined,
  })
  const cue = (guide: Guide, title: string, tip: string, beat: 'call' | 'now' = 'call') => {
    // Never tell a rider to start a dismount that would immediately fail.
    if ((guide === 'carry' || guide === 'sand') && unsafeCarry(race, r)) {
      if (guide === 'sand' && !r.exhausted)
        return say('Sprint through!', 'Hold {sprint} to stay on the bike.', 'now', 'sprint')
      return say('Easy does it!', 'Hold {brake} before you shoulder the bike.', 'now', 'brake')
    }
    return say(title, tip, beat, guide)
  }
  if (t.guideExit) {
    if (t.celebrate) return say('You nailed all {count}!', 'Follow the arrow to the exit.', 'win')
    return say(
      'Ride through the exit!',
      game.introTraining ? 'Follow the arrow to start your season.' : 'Follow the arrow back to the title.',
    )
  }
  if (r.carrySlide) return say('Too fast to carry!', 'Brake first, then lift the bike.', 'now')
  if (game.waitingForPedal) return cue('resume', 'Ready?', 'Hold {pedal} or {carry} to resume.')
  if (r.crash || (r.boardHit && r.wobble))
    return r.sandFallTime
      ? say('You sank!', 'Sprint or shoulder the bike early.', 'now')
      : cue('pedal', 'Ouch!', 'Keep pedaling.', 'now')
  if (r.pivoting) return cue('resume', 'Turn on foot!', 'Hold {pedal} to ride or {carry} to run.')
  if (
    Math.abs(r.position - fieldExit.x) < fieldExit.half + 1 &&
    r.side < fieldExit.z + 12 &&
    Math.sin(r.travelYaw) < -0.4
  )
    return cue(
      'pedal',
      'Heading out?',
      game.introTraining ? 'Ride through to start your season.' : 'Ride through to return to the title.',
    )
  if (r.blocked === onTape) return cue('steer', 'Ease off the tape!', turn + ' to ride away.', 'now')
  if (r.blocked) return cue('steer', 'Turn back into the field!', turn + '.')
  if (Math.abs(r.position - practiceHill.x) < 6 && !(t.last === 'hill' && t.celebrate)) {
    if (r.carry) return cue('release', 'Ride this one!', 'Release {carry} and pedal over the hill.')
    if (Math.abs(r.side) < 5 && game.profile.motion)
      return say('Look over the crest!', 'The view opens up for the drop.')
    if (r.side * Math.sin(r.travelYaw) > 0) {
      if (r.speed < 1 && Math.abs(r.side) > practiceHill.run)
        return cue('steer', 'Back up the hill?', turn + ' and ride it the other way.')
      return cue('brake', 'Let it roll!', 'Hold {brake} before the fence.', 'now')
    }
    return cue('pedal', 'Feel the climb!', 'Keep pedaling as gravity slows you down.')
  }
  if (!r.carry && t.turns.direction) {
    const gate = t.turns.passed
    if (gate === 4) return cue('pedal', 'Straighten up!', 'Ride out between the last two posts.')
    if (gate === 2) return cue('steer', 'Finish the turn!', 'Look through to the next bend.')
    if (r.speed < 3 && game.trainingKeyboard)
      return cue(
        'pedal',
        gate >= 3 ? 'Now left!' : 'First bend goes right!',
        'Hold {pedal}, then brake before the bend.',
      )
    if (gate >= 3) return cue(r.speed < 3 ? 'pedal' : 'left', 'Now left!', 'Hold {brake} before the second bend.')
    return cue(r.speed < 3 ? 'pedal' : 'right', 'First bend goes right!', 'Hold {brake} before you turn.')
  }
  const plank = fieldPlank(r)
  const gap = plank ? upcomingGap(race.course, r) : Infinity
  if (plank && gap < 17 && !r.carry && r.speed > 3) {
    const double = plank.z < 0
    const first = double && (Math.cos(r.yaw) > 0 ? plank.number === 1 : plank.number === 2)
    if (r.queuedHop || input.hopPending)
      return say('Hold that line!', first ? 'Get ready to tap again.' : 'Look ahead to the landing.')
    if (first && r.speed > 17 && gap > 12)
      return cue('brake', 'Ease off before the pair!', 'Hold {brake} so you can land between planks.', 'now')
    if (hopNow(r, gap, input.hopLead))
      return cue('hop', 'Hop now!', double && !first ? 'Tap {jump} again!' : 'Tap {jump} once.', 'now')
    return cue('pedal', double ? 'One hop per plank.' : 'Line up the plank.', 'Tap {jump} when I call it.')
  }
  if (r.reach && r.heldItem) return say('Good catch!', itemText[r.heldItem.kind], 'win')
  if (next === 'boost' && r.surface !== 'sand' && !t.celebrate) {
    const tip = touch
      ? r.sprint
        ? 'Swipe up on Sprint.'
        : 'Swipe up on {jump}.'
      : pad
        ? 'Press {boost} to use a can.'
        : r.carry
          ? 'Hold {carry} and tap {sprint} to boost on foot.'
          : r.sprint
            ? 'Hold {sprint} and tap {carry} to boost your sprint.'
            : 'Press {boost} together.'
    return say('Crack a Crossed Heart!', tip, 'call', r.cans ? 'boost' : undefined)
  }
  if (r.carry) {
    if (!isRunning(r) && r.surface === 'sand')
      return cue('pedal', 'Keep pedaling!', 'Wait for the bike to reach your shoulder.')
    if (r.surface === 'sand') return cue('carry', 'Run to the grass!', 'Release {carry} on the far side.')
    const clearing = !!r.passedBoard && Math.abs(r.position - r.passedBoard) < 2.6
    if (r.hurdle || gap < 13 || clearing) return cue('carry', 'Run it through!', 'Hold {carry} until you’re clear.')
    if (r.boost && t.last === 'boost' && t.celebrate) return say(cheers.boost, 'Crossed Heart complete', 'win')
    if (!t.readyToMount) return cue('carry', 'Keep running!', 'Hold {carry} for a few strides.')
    return cue('release', 'Back on the bike!', 'Release {carry} to remount.')
  }
  if (r.surface === 'sand') {
    if (r.sandGrip >= packedSandGrip) return cue('pedal', 'On the wheel track!', 'Keep pedaling in the rut.')
    if (r.exhausted)
      return cue('carry', 'Out of legs!', 'Hold {carry} and keep pedaling until the bike is up.', 'now')
    return r.sprint
      ? cue('sprint', 'Keep sprinting!', 'Hold on until you hit grass.')
      : cue('sand', 'Loose sand!', 'Hold {sprint} to sprint or {carry} to run.', 'now')
  }
  if (t.celebrate && t.last) return say(cheers[t.last], '{drill} complete', 'win')
  if (r.side < -24 && r.position < 0 && r.position > -47)
    return cue('pedal', 'Come up to the tents.', 'Ride beside an outstretched hand.')
  if (r.position > sandPit.start - 9 && r.position < sandPit.end + 9 && Math.abs(r.side - sandPit.z) < 8)
    return cue('sand', 'Hit the sand with speed!', 'Sprint or hold {carry} before the sand.')
  if (r.jump && r.manualHop && !r.hopped) return cue('steer', 'Turn in the air!', 'Land sideways for a skid.')
  if (next === 'turns') return cue('pedal', 'Try the hairpins!', 'Ride into the taped lane beside the exit.')
  if (next === 'hill') return cue('pedal', 'Try the hill!', 'Ride over the ridge by the west fence.')
  if (next === 'steer') return cue('steer', 'Try a turn!', turn + '.')
  if (next === 'brake')
    return r.speed < 3
      ? cue('pedal', 'Let’s get rolling.', 'Hold {pedal}, then brake.')
      : cue('brake', 'Slow it down!', 'Hold {brake} until you feel it bite.')
  if (next === 'sprint')
    return cue(
      'sprint',
      'Full gas!',
      touch ? 'Hold {sprint} to sprint.' : 'Hold {sprint} to sprint. Watch your legs.',
    )
  if (next === 'carry') return cue('carry', 'Bike on your shoulder!', 'Hold {carry} to run. Release to ride.')
  if (next === 'hop')
    return cue(
      'hop',
      'Get some air!',
      touch || pad ? 'Tap {jump} for a bunny hop.' : 'Press Space or tap {sprint} to hop.',
    )
  if (next === 'skid')
    return cue(r.speed < 3 ? 'pedal' : 'hop', 'Let’s skid!', 'Ride, tap {jump}, then turn in the air.')
  if (next === 'handup') return cue('pedal', 'See those tents?', 'Skim the fence beside the volunteers.')
  if (next === 'sand') return cue('sand', 'Cross the sand pit.', 'Hold {sprint} to sprint or {carry} to run.')
  if (next === 'plank' || next === 'double') {
    return next === 'double'
      ? cue('pedal', 'Take on the pair!', 'Ride toward the two planks near the tents.')
      : cue('pedal', 'Try a plank!', 'Ride toward the single plank in the middle.')
  }
  return cue('pedal', 'Take it for a spin!', 'Hold {pedal} to ride. Release to coast.')
}
