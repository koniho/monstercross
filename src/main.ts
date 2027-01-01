import { startLanguage, onLanguageChange, tr } from './i18n/index.ts'
import { startKeyboard } from './keyboard.ts'
import '@fontsource/bangers/latin-400.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow/latin-700.css'
import './view/lettering.css'
import { Session } from './game/session.ts'
import { webMilestones } from './view/webMilestones.ts'
import { firstPodiumReview } from './game/review.ts'
import type { CapacitorGlobal } from '@capacitor/core'
import { stages } from './game/stages.ts'
import { Stage } from './view/stage.ts'
import { Reunion } from './view/reunion.ts'
import { FrameBudget } from './view/frameBudget.ts'
import { TouchPad } from './view/touch.ts'
import { downloadPrint } from './view/photos.ts'
import { Hud } from './view/hud.ts'
import { Mixer } from './audio/mixer.ts'
import { loadRecordings, type Recordings } from './audio/recordings.ts'
import { loadArt } from './view/art.ts'
import { podiumRaise } from './view/ceremony.ts'
import { inviteArt } from './view/invite.ts'
import { pendantSheet } from './view/podiumArt.ts'
import { fullscreenGuide, landscapePrompt } from './view/landscape.ts'
import { pauseOnBack } from './view/navigation.ts'
import { installApplePrivacy } from './view/applePrivacy.ts'

async function start() {
  startLanguage()
  startKeyboard()
  document.getElementById('boot')!.setAttribute('aria-label', tr('Loading MonsterCross'))
  const native = import.meta.env.MODE === 'native'
  if (!native) landscapePrompt()
  // The first playable frame only depends on the artwork and lettering.
  // The mixer picks up each decoded recording as it becomes available.
  const recordings: Recordings = {}
  void loadRecordings(recordings)
  await Promise.all([
    loadArt(),
    ...[
      '400 60px "MonsterCross Ballpoint"',
      '400 60px "MonsterCross Cut"',
      '400 60px Bangers',
      '800 24px "Barlow Condensed"',
      '700 18px Barlow',
    ].map((style) => document.fonts.load(style)),
  ])
  // Capacitor injects DEBUG from the signed app's native build flags before
  // this module runs. A shared link or a stored preference cannot enable it.
  const host = window as Window & {
    Capacitor?: CapacitorGlobal
    monsterCrossMac?: boolean
    monsterCrossMacDebug?: boolean
    webkit?: {
      messageHandlers?: {
        gameReview?: { postMessage: (value: null) => void }
        recoveryLabels?: { postMessage: (text: Record<string, string>) => void }
      }
    }
  }
  const recovery = host.webkit?.messageHandlers?.recoveryLabels
  if (host.monsterCrossMac && location.protocol === 'file:' && recovery) {
    const syncLabels = () =>
      recovery.postMessage({
        title: tr('MonsterCross couldn’t restart the game.'),
        retry: tr('Try Again'),
        close: tr('Close'),
      })
    syncLabels()
    onLanguageChange(syncLabels)
  }
  const game = new Session(
    import.meta.env.DEV ||
      import.meta.env.MODE === 'debug' ||
      (native && host.Capacitor?.DEBUG === true) ||
      (location.protocol === 'file:' && host.monsterCrossMacDebug === true),
  )
  if (
    (native && host.Capacitor?.getPlatform?.() === 'ios') ||
    (location.protocol === 'file:' && host.monsterCrossMac)
  )
    installApplePrivacy(game)
  const review = host.webkit?.messageHandlers?.gameReview
  if (host.monsterCrossMac && location.protocol === 'file:' && review)
    game.review = firstPodiumReview({ present: () => review.postMessage(null) })
  const guide = !native && fullscreenGuide()
  if (guide)
    game.fullscreenHelp = () => {
      if (game.input.racing) game.act('pause')
      guide()
    }
  if (!native) pauseOnBack(game)
  game.onDownload = downloadPrint
  void game.album.loadCover()
  // Shared stage links open a single race without advancing a saved Cup.
  const params = new URLSearchParams(location.search)
  if (!native && !host.monsterCrossMac && location.protocol !== 'file:')
    webMilestones(game, params.get('mobile') === '1' && !params.has('stage'))
  const slug = params.get('stage')
  const requested = slug === 'vegas-inferno' ? 'crossvegas' : slug
  const index = stages.findIndex((stage) => stage.name.toLowerCase().replaceAll(' ', '-') === requested)
  const local = !native && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  if (requested === 'training') game.act('training')
  else if (local && requested === 'alley-cat') game.practiceRoute('alley', params.has('reverse'))
  else if (import.meta.env.DEV && local && index >= 0 && params.has('preview'))
    game.practiceRoute(index, params.has('reverse'))
  else if (index >= 0) {
    game.linkedStage = index
    game.act('riders')
  }
  const stage = new Stage()
  const budget = new FrameBudget()
  const hud = new Hud(stage, game)
  const touch = new TouchPad(game)
  const audio = new Mixer(game, recordings)
  onLanguageChange(() => {
    // A pausing rider can have a frozen callout in the previous language.
    game.feedback.header = game.feedback.pop = undefined
    audio.stopSpeech()
    void loadRecordings(recordings, true)
  })
  if (native) {
    void import('./native.ts')
      .then(({ connectPhone }) => connectPhone(game, touch, hud.cancelEdgeSwipe, audio))
      .catch((error) => console.warn('Using browser controls for Back', error))
  }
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
  game.onMenu = (name) => {
    if (name === 'start' && !game.race.training) pendantSheet()
    audio.menu(name)
  }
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
  const boot = document.getElementById('boot')!
  boot.after(stage.renderer.domElement)

  // Begin on the first title frame. An autoplay-restricted browser queues
  // this same theme until the first user gesture resumes its audio context.
  audio.unlock()
  audio.update()

  let then = performance.now(),
    revision = game.revision
  let readyLastFrame = false
  let reunion: Reunion | undefined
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
    const between = game.postRide && !!game.season?.shop && !game.seasonOver
    // Never hold the first title frame for a hidden 3D race.
    if (
      game.screen === 'title' ||
      game.screen === 'opening' ||
      game.screen === 'stages' ||
      game.screen === 'records' ||
      game.screen === 'replace' ||
      game.screen === 'welcome' ||
      game.screen === 'riders' ||
      game.screen === 'podium' ||
      game.screen === 'celebration' ||
      game.screen === 'album' ||
      game.screen === 'shop' ||
      between
    ) {
      stage.renderer.info.reset()
      stage.renderer.clear()
    } else {
      const shutter = stage.draw(
        game.race,
        game.clock,
        game.intro,
        game.profile.motion,
        game.frozen ? 0 : dt,
        game.feedback.rumble,
        game.banter,
        game.screen === 'race' ? game.film : undefined,
      )
      if (shutter) audio.menu('shutter')
    }
    touch.update(stage.steeringLens)
    game.input.lens = stage.steeringLens
    if (game.screen === 'celebration') {
      reunion ??= new Reunion(game.celebration!)
      reunion.draw(stage, game.profile.motion)
    } else if (reunion && !game.celebration) {
      reunion.dispose()
      reunion = undefined
    }
    // The results and photos sit in front of the riders. Elsewhere the
    // showcase is a cutout above the printed interface.
    const podium = game.underlay === 'podium'
    if (!podium) hud.draw()
    stage.showcase.draw(stage.renderer, game, hud.unit, hud.W, hud.H)
    if (podium) hud.draw()
    if (boot.isConnected) boot.remove()
    // Present the raised hands before either constructing or warming the
    // next course. A skipped ceremony or resumed shop doesn't have to wait.
    const ready =
      between &&
      (game.screen === 'shop' ||
        game.screen === 'celebration' ||
        game.screen === 'invite' ||
        (podium && (!game.profile.motion || podiumRaise(game.elapsed) === 1)))
    if (ready && readyLastFrame) {
      const next = game.seasonCourse()
      if (next?.alley) inviteArt()
      if (next) stage.preload(next)
    }
    readyLastFrame = ready
    requestAnimationFrame(frame)
  }
  if (import.meta.env.DEV) Object.assign(window, { game, stage, hud, touchPad: touch, mixer: audio })
  frame(await new Promise<number>((resolve) => requestAnimationFrame(resolve)))
}
start().catch((error) => {
  const message = document.getElementById('boot')
  if (message) {
    message.removeAttribute('aria-label')
    message.textContent = tr('Could not start the race. Check WebGL 2 and reload.')
  }
  console.error(error)
})
