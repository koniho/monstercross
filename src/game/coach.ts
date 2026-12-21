import { onTape } from './turns.ts'
import type { Session } from './session.ts'
import { fieldExit, fieldPlank, practiceHill, sandPit } from './field.ts'
import { drills, type Drill } from './training.ts'
import { hopNow, isRunning, packedSandGrip } from './rider.ts'
import { upcomingGap } from './barriers.ts'
import { itemText } from './feedback.ts'
import { unsafeCarry } from './physics.ts'

// The same decision that picks Mika's line drives the touch highlights.
// In particular, mentioning a future hop isn't a cue to jump yet.
export type TouchGuide =
  'stick' | 'brake' | 'hop' | 'boost' | 'carry' | 'release' | 'sand' | 'turn' | 'drills' | 'retry'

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
  const carry = input.label('carry')
  const jump = input.label('jump')
  const sprint = input.label('sprint')
  const ride = 'Hold ' + input.label('pedal')
  const brake = 'Hold ' + input.label('brake')
  const turn = touch
    ? 'Point Pedal where you want to ride'
    : pad
      ? 'Tilt the left stick'
      : 'Steer with ' + input.label('left') + ' or ' + input.label('right')
  const again = touch ? 'Tap Retry' : pad ? 'Press LB' : 'Press R'
  const choose = touch
    ? 'Tap Drills'
    : pad
      ? 'Press RB'
      : 'Press ' + (Object.values(input.bindings ?? {}).includes('KeyT') ? 'Tab' : 'T')
  const next = t.focus ?? drills.find((d) => !t.done.has(d.id))?.id
  const say = (title: string, tip: string, beat: 'call' | 'now' | 'win' = 'call', guide?: TouchGuide) => ({
    title,
    tip,
    beat,
    guide: touch ? guide : undefined,
  })
  const cue = (guide: TouchGuide, title: string, tip: string, beat: 'call' | 'now' = 'call') => {
    // Never tell a rider to start a dismount that would immediately fail.
    if ((guide === 'carry' || guide === 'sand') && unsafeCarry(race, r)) {
      if (guide === 'sand' && !r.exhausted)
        return say('Sprint through!', 'Hold ' + sprint + ' to stay on the bike.', 'now', 'hop')
      return say('Easy does it!', brake + ' before you shoulder the bike.', 'now', 'brake')
    }
    return say(title, tip, beat, guide)
  }
  if (t.guideExit) {
    if (t.celebrate) return say('You nailed all ' + drills.length + '!', 'Follow the arrow to the exit.', 'win')
    return say(
      'Ride through the exit!',
      game.introTraining ? 'Follow the arrow to pick your rider.' : 'Follow the arrow back to the title.',
    )
  }
  if (r.carrySlide) return say('Too fast to carry!', 'Brake first, then lift the bike.', 'now')
  if (t.station === 'pedal') {
    if (race.launch === 'early' && race.time < 1.15)
      return cue('retry', 'Too soon!', again + ' or keep riding after the whistle.', 'now')
    if (race.phase === 'ready') return say('Wait for the whistle!', ride + ' when I say go.')
    if (!r.launched) return cue('stick', 'Go!', ride + ' to launch.', 'now')
    if (race.time < 1.36)
      return race.launch === 'late'
        ? cue('retry', 'A little late!', again + ' to work on your start.')
        : say(race.launch === 'perfect' ? 'Perfect start!' : 'Good start!', 'Keep pedaling.', 'win')
  }
  if (game.waitingForPedal) return cue('stick', 'Ready?', ride + ' or ' + carry + ' to resume.')
  if (r.crash || (r.boardHit && r.wobble))
    return r.sandFallTime
      ? say('You sank!', 'Sprint or shoulder the bike early.', 'now')
      : cue('retry', 'Ouch. One more go?', again + ' to line up again.', 'now')
  if (r.pivoting) return cue('stick', 'Turn on foot!', ride + ' to ride or ' + carry + ' to run.')
  if (
    Math.abs(r.position - fieldExit.x) < fieldExit.half + 1 &&
    r.side < fieldExit.z + 12 &&
    Math.sin(r.travelYaw) < -0.4
  )
    return cue(
      'stick',
      'Heading out?',
      game.introTraining ? 'Ride through to pick your rider.' : 'Ride through to return to the title.',
    )
  if (r.blocked === onTape) return cue('stick', 'Ease off the tape!', turn + ' to ride away.', 'now')
  if (r.blocked) return cue('stick', 'Turn back into the field!', turn + '.')
  if (Math.abs(r.position - practiceHill.x) < 6 && !(t.last === 'hill' && t.celebrate)) {
    if (r.carry) return cue('release', 'Ride this one!', 'Release ' + carry + ' and pedal over the hill.')
    if (Math.abs(r.side) < 5 && game.profile.motion)
      return say('Look over the crest!', 'The view opens up for the drop.')
    if (r.side * Math.sin(r.travelYaw) > 0) {
      if (r.speed < 1 && Math.abs(r.side) > practiceHill.run)
        return cue('stick', 'Back up the hill?', turn + ' and ride it the other way.')
      return cue('brake', 'Let it roll!', brake + ' before the fence.', 'now')
    }
    return cue('stick', 'Feel the climb!', 'Keep pedaling as gravity slows you down.')
  }
  if (!r.carry && (t.focus === 'turns' || t.turns.direction)) {
    const gate = t.turns.passed
    if (gate === 4) return cue('stick', 'Straighten up!', 'Ride out between the last two posts.')
    if (gate === 2) return cue('stick', 'Finish the turn!', 'Look through to the next bend.')
    const bend = r.speed < 3 ? 'stick' : 'turn'
    if (gate >= 3) return cue(bend, 'Now left!', brake + ' before the second bend.')
    return cue(bend, 'First bend goes right!', brake + ' before you turn.')
  }
  const plank = fieldPlank(r)
  const gap = plank ? upcomingGap(race.course, r) : Infinity
  if (plank && gap < 17 && !r.carry && r.speed > 3) {
    const double = plank.z < 0
    const first = double && (Math.cos(r.yaw) > 0 ? plank.number === 1 : plank.number === 2)
    if (r.queuedHop || input.hopPending)
      return say('Hold that line!', first ? 'Get ready to tap again.' : 'Look ahead to the landing.')
    if (first && r.speed > 17 && gap > 12)
      return cue('brake', 'Ease off before the pair!', brake + ' so you can land between planks.', 'now')
    if (hopNow(r, gap, input.hopLead) && t.focus !== 'carry')
      return cue('hop', 'Hop now!', 'Tap ' + jump + (double && !first ? ' again!' : ' once.'), 'now')
    if (t.focus === 'carry')
      return cue('carry', 'Run it through!', 'Hold ' + carry + ' early. Get the bike up first.')
    return cue('stick', double ? 'One hop per plank.' : 'Line up the plank.', 'Tap ' + jump + ' when I call it.')
  }
  if (r.reach && r.heldItem) return say('Good catch!', itemText[r.heldItem.kind], 'win')
  if (next === 'boost' && r.surface !== 'sand' && (t.focus || !t.celebrate)) {
    const tip = touch
      ? 'Swipe up on ' + (r.sprint ? 'Sprint' : jump) + '.'
      : pad
        ? 'Press X to use a can.'
        : r.carry
          ? 'Hold ' + carry + ' and tap ' + sprint + ' to boost on foot.'
          : r.sprint
            ? 'Hold ' + sprint + ' and tap ' + carry + ' to boost your sprint.'
            : 'Press ' + input.label('boost') + ' together.'
    return say('Crack a Crossed Heart!', tip, 'call', r.cans ? 'boost' : undefined)
  }
  if (r.carry) {
    if (!isRunning(r) && r.surface === 'sand')
      return cue('stick', 'Keep pedaling!', 'Wait for the bike to reach your shoulder.')
    if (r.surface === 'sand') return cue('carry', 'Run to the grass!', 'Release ' + carry + ' on the far side.')
    const clearing = !!r.passedBoard && Math.abs(r.position - r.passedBoard) < 2.6
    if (r.hurdle || gap < 13 || clearing)
      return cue('carry', 'Run it through!', 'Hold ' + carry + ' until you’re clear.')
    if (r.boost && t.last === 'boost' && t.celebrate && !t.focus)
      return say(cheers.boost, 'Crossed Heart complete', 'win')
    if (!t.readyToMount) return cue('carry', 'Keep running!', 'Hold ' + carry + ' for a few strides.')
    return cue('release', 'Back on the bike!', 'Release ' + carry + ' to remount.')
  }
  if (r.surface === 'sand') {
    if (r.sandGrip >= packedSandGrip) return cue('stick', 'On the wheel track!', 'Keep pedaling in the rut.')
    if (r.exhausted)
      return cue('carry', 'Out of legs!', 'Hold ' + carry + ' and keep pedaling until the bike is up.', 'now')
    return r.sprint
      ? cue('hop', 'Keep sprinting!', 'Hold on until you hit grass.')
      : cue('sand', 'Loose sand!', 'Hold ' + sprint + ' to sprint or ' + carry + ' to run.', 'now')
  }
  if (t.celebrate && t.last && !t.focus)
    return say(cheers[t.last], drills.find((d) => d.id === t.last)!.label + ' complete', 'win')
  if (r.side < -24 && r.position < 0 && r.position > -47)
    return cue('stick', 'Come up to the tents.', 'Ride beside an outstretched hand.')
  if (r.position > sandPit.start - 9 && r.position < sandPit.end + 9 && Math.abs(r.side - sandPit.z) < 8)
    return cue('sand', 'Hit the sand with speed!', 'Sprint or hold ' + carry + ' before the sand.')
  if (r.jump && r.manualHop && !r.hopped) return cue('stick', 'Turn in the air!', 'Land sideways for a skid.')
  if (next === 'turns') return cue('drills', 'Try the hairpins!', choose + ' and pick Taped turns.')
  if (next === 'hill') return cue('drills', 'Try the hill!', choose + ' and pick Hill & descent.')
  if (next === 'steer') return cue('stick', 'Try a turn!', turn + '.')
  if (next === 'brake')
    return r.speed < 3
      ? cue('stick', 'Let’s get rolling.', ride + ', then brake.')
      : cue('brake', 'Slow it down!', brake + ' until you feel it bite.')
  if (next === 'sprint')
    return cue('hop', 'Full gas!', 'Hold ' + sprint + ' to sprint.' + (touch ? '' : ' Watch your legs.'))
  if (next === 'carry') return cue('carry', 'Bike on your shoulder!', 'Hold ' + carry + ' to run. Release to ride.')
  if (next === 'hop')
    return cue(
      'hop',
      'Get some air!',
      touch || pad ? 'Tap ' + jump + ' for a bunny hop.' : 'Press Space or tap ' + sprint + ' to hop.',
    )
  if (next === 'skid')
    return cue(r.speed < 3 ? 'stick' : 'hop', 'Let’s skid!', 'Ride, tap ' + jump + ', then turn in the air.')
  if (next === 'handup') return cue('stick', 'See those tents?', 'Skim the fence beside the volunteers.')
  if (next === 'sand')
    return cue('sand', 'Cross the sand pit.', 'Hold ' + sprint + ' to sprint or ' + carry + ' to run.')
  if (next === 'plank' || next === 'double') {
    if (t.focus)
      return cue('stick', 'Ride at the ' + (next === 'double' ? 'pair.' : 'plank.'), ride + '. I’ll call the hop.')
    return cue('drills', 'Let’s try the planks!', choose + ' to line up, or ride over.')
  }
  return cue('stick', 'Take it for a spin!', ride + ' to ride. Release to coast.')
}
