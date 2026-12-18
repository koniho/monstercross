// The display stays at the same CSS size. Only the 3D drawing buffer changes.
export const qualitySettings = {
  high: { ratio: 1.65, width: 2350, samples: 4 },
  balanced: { ratio: 1.3, width: 1280, samples: 0 },
  performance: { ratio: 1.1, width: 960, samples: 0 },
} as const
export type Quality = keyof typeof qualitySettings
const levels: Quality[] = ['high', 'balanced', 'performance']
const recoverySeconds = 8

export class FrameBudget {
  private level = 0
  private frames = 0
  private late = 0
  private elapsed = 0
  private slowWindow = false
  private steady = 0
  private trial = 0
  // Keep separate retry times for Balanced and High. A failed attempt at
  // High shouldn't delay a later recovery from Performance to Balanced.
  private retry = levels.map(() => recoverySeconds)

  private resetWindow() {
    this.frames = this.late = this.elapsed = 0
  }

  update(mobileRide: boolean, dt: number): Quality {
    if (!mobileRide) {
      this.resetWindow()
      this.slowWindow = false
      this.steady = 0
      return 'high'
    }
    if (dt <= 0 || dt >= 0.15) return levels[this.level]

    // A shutter, asset upload or an isolated hitch counts as one late frame.
    const duration = Math.min(dt, 1 / 30)
    this.trial = Math.max(0, this.trial - duration)
    this.elapsed += duration
    if (dt > 0.019) this.late++
    if (++this.frames < 30) return levels[this.level]

    // React to sustained low FPS or repeated missed refreshes interspersed
    // with fast frames. Always move one level at a time.
    const slow = this.late >= 5 && this.elapsed > 0.54
    const reduce = this.late >= 18 || (slow && this.slowWindow)
    this.slowWindow = slow
    if (reduce && this.level < levels.length - 1) {
      const delay = this.retry[this.level]
      this.retry[this.level] = this.trial > 0 ? Math.min(60, delay * 3) : recoverySeconds
      this.level++
      this.slowWindow = false
      this.steady = this.trial = 0
    } else if (this.level > 0 && this.late <= 2 && this.elapsed <= 0.52) {
      // Use seconds here so a 120 Hz phone waits just as long as a 60 Hz one.
      this.steady += this.elapsed
      if (this.steady + 1e-6 >= this.retry[this.level - 1]) {
        this.level--
        this.steady = 0
        this.trial = 4
      }
    } else this.steady = 0
    this.resetWindow()
    return levels[this.level]
  }
}
