// Browser test driver only. Send ordinary arrow key events through Input
// on animation frames, so image capture doesn't interrupt the steering.
export async function turnKeys() {
  const { steer } = await import('/tests/steering.ts')
  const { releaseWindow } = await import('/src/game/physics.ts')
  let climbing = false
  let key = ''
  function hold(next) {
    if (key === next) return
    if (key) window.dispatchEvent(new KeyboardEvent('keyup', { code: key }))
    key = next
    if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }))
  }
  function loop() {
    const race = game.race
    const { player: r, course } = race
    if (game.screen !== 'race' || r.finish) {
      hold('')
      return
    }
    const s = course.local(r.position)
    // Start lifting on the approach. Pressing K at the first step is
    // now a late dismount and cannot earn the clean remount below.
    const carry = r.side < 0 && !!course.runUpAt(s, 7.5) && !r.mountQueued && !releaseWindow(course, r)
    if (carry !== climbing) {
      climbing = carry
      window.dispatchEvent(new KeyboardEvent(carry ? 'keydown' : 'keyup', { code: 'KeyK' }))
    }
    let target = 0
    if (r.position < 27) target = -2
    else if (s >= course.bog.start - 6 && s < course.bog.end && !r.carry) target = race.mud.best(s + 7, r.side) ?? 0
    else if (course.camber(s + 7) < -0.04) target = -0.7
    const angle = steer(race, target)
    hold(Math.abs(angle) < 0.18 ? '' : angle > 0 ? 'ArrowRight' : 'ArrowLeft')
    requestAnimationFrame(loop)
  }
  loop()
}
