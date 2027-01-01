// Independent of rider, season and Reset All. A store request is not proof of a rating.
const key = 'monstercross.review.requested'

export type ReviewHost = {
  prepare?: () => Promise<void>
  present: () => Promise<void> | void
}

export function firstPodiumReview(host: ReviewHost) {
  let busy = false
  return async (stillHere: () => boolean, holdResults: () => void) => {
    if (busy || !stillHere()) return
    busy = true
    try {
      if (localStorage.getItem(key)) return
      if (host.prepare) await host.prepare()
      if (!stillHere()) return
      // Store quotas can silently suppress the sheet. Never ask twice.
      localStorage.setItem(key, '1')
      holdResults()
      await host.present()
    } catch {
      // Offline, unavailable store or blocked storage: keep the game playable.
    } finally {
      busy = false
    }
  }
}
