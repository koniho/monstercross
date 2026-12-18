import '@fontsource/bangers/latin-400.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow/latin-700.css'
import './view/lettering.css'
import { Session } from './game/session.ts'
import { stages } from './game/stages.ts'
import { Stage } from './view/stage.ts'
import { FrameBudget } from './view/frameBudget.ts'
import { TouchPad } from './view/touch.ts'
import { downloadPrint } from './view/photos.ts'
import { Hud } from './view/hud.ts'
import { Mixer } from './audio/mixer.ts'
import { loadRecordings } from './audio/recordings.ts'
import { loadArt } from './view/art.ts'
import { fullscreenGuide, landscapePrompt } from './view/landscape.ts'
import { pauseOnBack } from './view/navigation.ts'

async function start() {
  landscapePrompt()
  const [recordings] = await Promise.all([
    loadRecordings(),
    loadArt(),
    ...[
      '400 60px "MonsterCross Ballpoint"',
      '400 60px "MonsterCross Cut"',
      '400 60px Bangers',
      '800 24px "Barlow Condensed"',
      '700 18px Barlow',
    ].map((style) => document.fonts.load(style)),
  ])
  const game = new Session()
  const guide = fullscreenGuide()
  if (guide)
    game.fullscreenHelp = () => {
      if (game.input.racing) game.act('pause')
      guide()
    }
  pauseOnBack(game)
  game.onDownload = downloadPrint
  void game.album.loadCover()
  // Shared stage links open a single race without advancing a saved Cup.
  const requested = new URLSearchParams(location.search).get('stage')
  const index = stages.findIndex((stage) => stage.name.toLowerCase().replaceAll(' ', '-') === requested)
  if (requested === 'training') game.act('training')
  else if (index >= 0) {
    game.linkedStage = index
    game.act('riders')
  }
  const stage = new Stage(game.county)
  const budget = new FrameBudget()
  const hud = new Hud(stage, game)
  const touch = new TouchPad(game)
  const audio = new Mixer(game, recordings)
  game.titlePosition = () => audio.titlePosition
  // Browsers can stop rendering as soon as a tab goes into the background.
  // Apply the pause and mute before waiting for another animation frame.
  window.addEventListener('blur', () => audio.update())
  document.addEventListener('visibilitychange', () => audio.update())
  game.input.unlock = () => audio.unlock()
  // Some touch browsers grant activation only once the finger lifts.
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch' && game.soundBlocked) audio.unlock()
  })
  game.onMenu = (name) => audio.menu(name)
  game.onCue = (event) => {
    stage.effects.event(game.race, event, game.profile.motion)
    audio.cue(event)
  }
  let usingTouch = game.input.usingTouch
  const upright = window.matchMedia('(orientation: portrait)')
  game.input.blocked = upright.matches
  window.addEventListener('resize', () => {
    if (upright.matches !== game.input.blocked) {
      game.input.blocked = upright.matches
      game.input.release()
      if (upright.matches) {
        if (game.screen === 'race' || game.screen === 'grid') game.act('pause')
        game.haptics.stop()
        audio.suspend()
      } else audio.unlock()
    }
    if (!upright.matches) {
      stage.resize(usingTouch)
      hud.resize()
    }
  })
  document.getElementById('boot')!.replaceWith(stage.renderer.domElement)

  // Begin on the first title frame. An autoplay-restricted browser queues
  // this same theme until the first user gesture resumes its audio context.
  audio.unlock()
  audio.update()

  let warmed = false
  let then = performance.now(),
    revision = game.revision
  function frame(t: number) {
    const dt = Math.max(0, Math.min(0.15, (t - then) / 1000))
    then = t
    if (game.input.blocked) {
      requestAnimationFrame(frame)
      return
    }
    game.input.pollPad()
    game.update(dt, t)
    if (usingTouch !== game.input.usingTouch) {
      usingTouch = game.input.usingTouch
      stage.frameCourse(usingTouch)
    }
    const quality = budget.update(usingTouch && game.screen === 'race' && !game.race.player.finish, dt)
    if (quality !== stage.quality) {
      stage.quality = quality
      stage.resize(usingTouch)
      hud.resize()
    }
    audio.update()
    if (revision !== game.revision) {
      stage.repaint()
      revision = game.revision
    }
    if (dt > 0) hud.fps += 0.05 * (1 / dt - hud.fps)
    // Prepare the start line once, then let the opaque printed title run
    // without drawing eight hidden game models behind it on every frame.
    if (
      (warmed && game.screen === 'title') ||
      game.screen === 'opening' ||
      game.screen === 'stages' ||
      game.screen === 'riders' ||
      game.screen === 'podium' ||
      game.screen === 'album' ||
      game.screen === 'shop'
    ) {
      stage.renderer.info.reset()
      stage.renderer.clear()
    } else {
      warmed = true
      const shutter = stage.draw(
        game.race,
        game.clock,
        game.intro,
        game.profile.motion,
        game.profile.autoCamera,
        game.frozen ? 0 : dt,
        game.feedback.rumble,
        game.banter,
        game.screen === 'race' ? game.film : undefined,
      )
      if (shutter) audio.menu('shutter')
    }
    touch.update(stage.steeringLens)
    // The results and photos sit in front of the riders. Elsewhere the
    // showcase is a cutout above the printed interface.
    const podium = game.underlay === 'podium'
    if (!podium) hud.draw()
    stage.showcase.draw(stage.renderer, game, hud.unit, hud.W, hud.H)
    if (podium) hud.draw()
    requestAnimationFrame(frame)
  }
  if (import.meta.env.DEV) Object.assign(window, { game, stage, hud, mixer: audio })
  requestAnimationFrame(frame)
}
start().catch((error) => {
  const message = document.getElementById('boot')
  if (message) message.textContent = 'Could not start the race. Check WebGL 2 and reload.'
  console.error(error)
})
