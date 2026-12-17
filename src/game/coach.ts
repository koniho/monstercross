import { onTape } from './turns.ts'
import type { Session } from './session.ts'
import { fieldPlank, sandPit } from './field.ts'
import { drills, type Drill } from './training.ts'
import { hopNow } from './rider.ts'
import { keyTapLead } from '../input.ts'
import { upcomingGap } from './barriers.ts'
import { itemText } from './feedback.ts'

const cheers: Record<Drill, string> = {
  pedal: 'There you go!',
  steer: 'Looking sharp!',
  turns: 'Both bends nailed!',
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
    carry = input.label('carry'),
    jump = input.label('jump')
  const sprint = input.label('sprint')
  const pointing = touch && t.steering === 'screen'
  const brake = pointing ? 'Hold Brake' : touch ? 'Pull down on Pedal' : 'Hold ' + input.label('brake')
  const turn = pointing
    ? 'Point Pedal where you want to ride'
    : touch
      ? 'Drag Pedal left or right'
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
    if (race.phase === 'ready') return say('Wait for the whistle!', 'Hold ' + pedal + ' when I say go.')
    if (!r.launched) return say('Go!', 'Hold ' + pedal + ' to launch.', 'now')
    if (race.time < 1.36)
      return race.launch === 'late'
        ? say('A little late!', again + ' to work on your start.')
        : say(race.launch === 'perfect' ? 'Perfect start!' : 'Good start!', 'Keep pedaling.', 'win')
  }
  if (game.waitingForPedal) return say('Ready?', 'Hold ' + pedal + ' or ' + carry + ' to resume.')
  if (r.crash || (r.boardHit && r.wobble))
    return r.sandFallTime
      ? say('Keep those legs moving!', 'Hold ' + pedal + ' or run with ' + carry + '.', 'now')
      : say('Ouch. One more go?', again + ' to line up again.', 'now')
  if (r.pivoting) return say('Turn on foot!', 'Hold ' + pedal + ' to ride or ' + carry + ' to run.')
  if (r.blocked === onTape) return say('Ease off the tape!', turn + ' to ride away.', 'now')
  if (r.blocked) return say('Turn back into the field!', turn + '.')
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
    if (hopNow(r, gap, pad || touch ? 0 : keyTapLead) && t.focus !== 'carry')
      return say('Hop now!', 'Tap ' + jump + (double && !first ? ' again!' : ' once.'), 'now')
    if (t.focus === 'carry') return say('Run it through!', 'Hold ' + carry + ' past the plank.')
    if (!touch && !pad && r.sprint) return say('Let go of ' + sprint + '!', 'Tap it again to hop.')
    return say(double ? 'One hop per plank.' : 'Line up the plank.', 'Tap ' + jump + ' when I call it.')
  }
  if (r.reach && r.heldItem) return say('Good catch!', itemText[r.heldItem.kind], 'win')
  if (next === 'boost' && r.surface !== 'sand' && !t.explainSteering && (t.focus || !t.celebrate)) {
    const tip = touch
      ? 'Swipe up from Hop.'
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
    if (r.surface === 'sand') return say('Run to the grass!', 'Release ' + carry + ' on the far side.')
    const clearing = !!r.passedBoard && Math.abs(r.position - r.passedBoard) < 2.6
    if (r.hurdle || gap < 13 || clearing) return say('Run it through!', 'Hold ' + carry + ' until you’re clear.')
    if (r.boost && t.last === 'boost' && t.celebrate && !t.focus)
      return say(cheers.boost, 'Crossed Heart complete', 'win')
    if (!t.readyToMount) return say('Keep running!', 'Hold ' + carry + ' for a few strides.')
    return say('Back on the bike!', 'Release ' + carry + ' to remount.')
  }
  if (r.surface === 'sand') return say('Don’t coast in the sand!', 'Hold ' + pedal + ' on the dark strip.')
  if (touch && t.explainSteering)
    return pointing
      ? say('Point where you want to go!', 'Drag Pedal to aim. Hold Brake to slow.')
      : say('Turn the bars!', 'Drag Pedal sideways. Pull down to brake.')
  if (t.celebrate && t.last && !t.focus) {
    if (t.done.size === drills.length)
      return say('You nailed all ' + drills.length + '!', 'Stay and ride as long as you like.', 'win')
    return say(cheers[t.last], drills.find((d) => d.id === t.last)!.label + ' complete', 'win')
  }
  if (r.side < -24 && r.position < 0 && r.position > -47)
    return say('Come up to the tents.', 'Ride beside an outstretched hand.')
  if (r.position > sandPit.start - 9 && r.position < sandPit.end + 9 && Math.abs(r.side - sandPit.z) < 8)
    return say('Hit the sand with speed!', 'Pedal the dark strip or hold ' + carry + '.')
  if (r.jump && r.manualHop && !r.hopped) return say('Turn in the air!', 'Land sideways for a skid.')
  if (next === 'turns') return say('Try the hairpins!', choose + ' and pick Taped turns.')
  if (next === 'steer')
    return say('Try a turn!', touch && !pointing ? 'Drag Pedal sideways. Center to straighten.' : turn + '.')
  if (next === 'brake')
    return r.speed < 3
      ? say('Let’s get rolling.', 'Hold ' + pedal + ', then brake.')
      : say('Slow it down!', brake + ' until you feel it bite.')
  if (next === 'sprint') return say('Full gas!', 'Hold ' + sprint + ' to sprint. Watch your legs.')
  if (next === 'carry') return say('Bike on your shoulder!', 'Hold ' + carry + ' to run. Release to ride.')
  if (next === 'hop') return say('Get some air!', 'Tap ' + jump + ' for a bunny hop.')
  if (next === 'skid') return say('Let’s skid!', 'Ride, tap ' + jump + ', then turn in the air.')
  if (next === 'handup') return say('See those tents?', 'Skim the fence beside the volunteers.')
  if (next === 'sand') return say('Cross the sand pit.', 'Keep pedaling or hold ' + carry + ' to run.')
  if (next === 'plank' || next === 'double') {
    if (t.focus)
      return say('Ride at the ' + (next === 'double' ? 'pair.' : 'plank.'), 'Hold ' + pedal + '. I’ll call the hop.')
    return say('Let’s try the planks!', choose + ' to line up, or ride over.')
  }
  return next
    ? say('Take it for a spin!', 'Hold ' + pedal + ' to ride. Release to coast.')
    : say('The field’s yours!', choose + ' to try any skill again.')
}
