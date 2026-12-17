// Opt in on machines with no active output device. Chromium processes
// the usual Web Audio graph in real time, with a silent destination.
// Leave the clock, compressor, analyser and autoplay rules alone.
export async function audioOutput(page) {
  if (process.env.MCX_SILENT_OUTPUT !== '1') return
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(options) {
        super({ ...options, sinkId: { type: 'none' } })
      }
    }
  })
}
