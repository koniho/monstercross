import { onTape } from './turns.ts'
import type { Session } from './session.ts'
import { fieldExit, fieldPlank, practiceHill, sandPit } from './field.ts'
import { drills, type Drill } from './training.ts'
import { hopNow, isRunning, packedSandGrip } from './rider.ts'
import { upcomingGap } from './barriers.ts'
import { itemText } from './feedback.ts'
import { unsafeCarry } from './physics.ts'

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
  const pedal = input.label('pedal'),
    carry = touch ? 'the top button' : input.label('carry'),
    jump = touch ? 'the middle button' : input.label('jump')
  const sprint = touch ? 'the middle button' : input.label('sprint')
  const ride = 'Hold ' + pedal
  const brake = touch ? 'Hold the bottom button' : 'Hold ' + input.label('brake')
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
  const say = (title: string, tip: string, beat: 'call' | 'now' | 'win' = 'call') => ({ title, tip, beat })
  if (t.station === 'pedal') {
    if (race.launch === 'early' && race.time < 1.15)
      return say('Too soon!', again + ' or keep riding after the whistle.', 'now')
    if (race.phase === 'ready') return say('Wait for the whistle!', ride + ' when I say go.')
    if (!r.launched) return say('Go!', ride + ' to launch.', 'now')
    if (race.time < 1.36)
      return race.launch === 'late'
        ? say('A little late!', again + ' to work on your start.')
        : say(race.launch === 'perfect' ? 'Perfect start!' : 'Good start!', 'Keep pedaling.', 'win')
  }
  if (game.waitingForPedal) return say('Ready?', ride + ' or ' + carry + ' to resume.')
  if (r.crash || (r.boardHit && r.wobble))
    return r.sandFallTime
      ? say('You sank!', 'Sprint or shoulder the bike early.', 'now')
      : say('Ouch. One more go?', again + ' to line up again.', 'now')
  if (r.pivoting) return say('Turn on foot!', ride + ' to ride or ' + carry + ' to run.')
  if (
    Math.abs(r.position - fieldExit.x) < fieldExit.half + 1 &&
    r.side < fieldExit.z + 12 &&
    Math.sin(r.travelYaw) < -0.4
  )
    return say(
      'Heading out?',
      game.introTraining ? 'Ride through to pick your rider.' : 'Ride through to return to the title.',
    )
  if (next === 'carry' && unsafeCarry(race, r))
    return say('Too fast to lift!', brake + ' before you shoulder the bike.', 'now')
  if (r.blocked === onTape) return say('Ease off the tape!', turn + ' to ride away.', 'now')
  if (r.blocked) return say('Turn back into the field!', turn + '.')
  if (Math.abs(r.position - practiceHill.x) < 6 && !(t.last === 'hill' && t.celebrate)) {
    if (r.carry) return say('Ride this one!', 'Release ' + carry + ' and pedal over the hill.')
    if (Math.abs(r.side) < 5 && game.profile.motion)
      return say('Look over the crest!', 'The view opens up for the drop.')
    if (r.side * Math.sin(r.travelYaw) > 0) {
      if (r.speed < 1 && Math.abs(r.side) > practiceHill.run)
        return say('Back up the hill?', turn + ' and ride it the other way.')
      return say('Let it roll!', brake + ' before the fence.', 'now')
    }
    return say('Feel the climb!', 'Keep pedaling as gravity slows you down.')
  }
  if (!r.carry && (t.focus === 'turns' || t.turns.direction)) {
    const gate = t.turns.passed
    if (gate === 4) return say('Straighten up!', 'Ride out between the last two posts.')
    if (gate === 2) return say('Finish the turn!', 'Look through to the next bend.')
    if (gate >= 3) return say('Now left!', brake + ' before the second bend.')
    return say('First bend goes right!', brake + ' before you turn.')
  }
  const plank = fieldPlank(r)
  const gap = plank ? upcomingGap(race.course, r) : Infinity
  if (plank && gap < 17 && !r.carry && r.speed > 3) {
    const double = plank.z < 0
    const first = double && (Math.cos(r.yaw) > 0 ? plank.number === 1 : plank.number === 2)
    if (r.queuedHop || input.hopPending)
      return say('Hold that line!', first ? 'Get ready to tap again.' : 'Look ahead to the landing.')
    if (first && r.speed > 17 && gap > 12)
      return say('Ease off before the pair!', brake + ' so you can land between planks.', 'now')
    if (hopNow(r, gap, input.hopLead) && t.focus !== 'carry')
      return say('Hop now!', 'Tap ' + jump + (double && !first ? ' again!' : ' once.'), 'now')
    if (t.focus === 'carry') return say('Run it through!', 'Hold ' + carry + ' early. Get the bike up first.')
    return say(double ? 'One hop per plank.' : 'Line up the plank.', 'Tap ' + jump + ' when I call it.')
  }
  if (r.reach && r.heldItem) return say('Good catch!', itemText[r.heldItem.kind], 'win')
  if (next === 'boost' && r.surface !== 'sand' && (t.focus || !t.celebrate)) {
    const tip = touch
      ? 'Swipe up on the middle button.'
      : pad
        ? 'Press X to use a can.'
        : r.carry
          ? 'Hold ' + carry + ' and tap ' + sprint + ' to boost on foot.'
          : r.sprint
            ? 'Hold ' + sprint + ' and tap ' + carry + ' to boost your sprint.'
            : 'Press ' + input.label('boost') + ' together.'
    return say('Crack a Crossed Heart!', tip)
  }
  if (r.carry) {
    if (!isRunning(r) && r.surface === 'sand')
      return say('Keep pedaling!', 'Wait for the bike to reach your shoulder.')
    if (r.surface === 'sand') return say('Run to the grass!', 'Release ' + carry + ' on the far side.')
    const clearing = !!r.passedBoard && Math.abs(r.position - r.passedBoard) < 2.6
    if (r.hurdle || gap < 13 || clearing) return say('Run it through!', 'Hold ' + carry + ' until you’re clear.')
    if (r.boost && t.last === 'boost' && t.celebrate && !t.focus)
      return say(cheers.boost, 'Crossed Heart complete', 'win')
    if (!t.readyToMount) return say('Keep running!', 'Hold ' + carry + ' for a few strides.')
    return say('Back on the bike!', 'Release ' + carry + ' to remount.')
  }
  if (r.surface === 'sand') {
    if (r.sandGrip >= packedSandGrip) return say('On the wheel track!', 'Keep pedaling in the rut.')
    if (r.exhausted) return say('Out of legs!', 'Hold ' + carry + ' and keep pedaling until the bike is up.', 'now')
    return r.sprint
      ? say('Keep sprinting!', 'Ride it out or shoulder the bike.')
      : say('Loose sand!', 'Hold ' + sprint + ' to sprint or ' + carry + ' to run.', 'now')
  }
  if (t.celebrate && t.last && !t.focus) {
    if (t.done.size === drills.length)
      return say('You nailed all ' + drills.length + '!', 'Stay and ride as long as you like.', 'win')
    return say(cheers[t.last], drills.find((d) => d.id === t.last)!.label + ' complete', 'win')
  }
  if (r.side < -24 && r.position < 0 && r.position > -47)
    return say('Come up to the tents.', 'Ride beside an outstretched hand.')
  if (r.position > sandPit.start - 9 && r.position < sandPit.end + 9 && Math.abs(r.side - sandPit.z) < 8)
    return say('Hit the sand with speed!', 'Sprint or hold ' + carry + ' before the sand.')
  if (r.jump && r.manualHop && !r.hopped) return say('Turn in the air!', 'Land sideways for a skid.')
  if (next === 'turns') return say('Try the hairpins!', choose + ' and pick Taped turns.')
  if (next === 'hill') return say('Try the hill!', choose + ' and pick Hill & descent.')
  if (next === 'steer') return say('Try a turn!', turn + '.')
  if (next === 'brake')
    return r.speed < 3
      ? say('Let’s get rolling.', ride + ', then brake.')
      : say('Slow it down!', brake + ' until you feel it bite.')
  if (next === 'sprint')
    return say(
      'Full gas!',
      touch ? 'Hold the middle button to sprint.' : 'Hold ' + sprint + ' to sprint. Watch your legs.',
    )
  if (next === 'carry') return say('Bike on your shoulder!', 'Hold ' + carry + ' to run. Release to ride.')
  if (next === 'hop')
    return say(
      'Get some air!',
      touch || pad ? 'Tap ' + jump + ' for a bunny hop.' : 'Press Space or tap ' + sprint + ' to hop.',
    )
  if (next === 'skid') return say('Let’s skid!', 'Ride, tap ' + jump + ', then turn in the air.')
  if (next === 'handup') return say('See those tents?', 'Skim the fence beside the volunteers.')
  if (next === 'sand') return say('Cross the sand pit.', 'Hold ' + sprint + ' to sprint or ' + carry + ' to run.')
  if (next === 'plank' || next === 'double') {
    if (t.focus) return say('Ride at the ' + (next === 'double' ? 'pair.' : 'plank.'), ride + '. I’ll call the hop.')
    return say('Let’s try the planks!', choose + ' to line up, or ride over.')
  }
  return next
    ? say('Take it for a spin!', ride + ' to ride. Release to coast.')
    : say('The field’s yours!', choose + ' to try any skill again.')
}
