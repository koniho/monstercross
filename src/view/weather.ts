import type { Weather } from '../game/course.ts'
import { randomSource } from '../game/math.ts'
import { paper, type Ink } from './ink.ts'

export function weatherFX(g: Ink, weather: Weather, w: number, h: number, t: number) {
  if (
    weather === 'Winter Sun' ||
    weather === 'Sunset' ||
    weather === 'Clear' ||
    weather === 'Overcast' ||
    weather === 'Night'
  )
    return
  const rng = randomSource(314),
    c = g.c
  c.save()
  if (weather === 'Mist') {
    for (let i = 0; i < 5; i++) {
      const y = (0.08 + i * 0.205) * h + Math.cos(t * 0.29 + i) * 38
      const x = (0.5 + Math.sin(t * 0.19 + i * 8) * 0.45) * w
      const fog = c.createRadialGradient(x, y, 0, x, y, w * 0.56)
      fog.addColorStop(0, '#d8ebd13b')
      fog.addColorStop(1, '#c9ded700')
      c.save()
      c.translate(0, y * 0.72)
      c.scale(1, 0.28)
      g.rect(0, y - w * 0.55, w, w * 1.1, fog)
      c.restore()
    }
  } else {
    const snow = weather === 'Snow',
      wind = weather === 'Wind'
    c.globalAlpha = snow ? 0.78 : wind ? 0.27 : 0.39
    c.beginPath()
    for (let i = 0; i < (snow ? 195 : wind ? 64 : 264); i++) {
      const x = (rng() * w + t * (wind ? 22 : snow ? 58 : 240)) % w
      const y = (rng() * h + t * (wind ? 590 : snow ? 126 + rng() * 69 : 860 + rng() * 185)) % h
      if (snow) {
        const a = x + Math.sin(t + i) * 23
        c.moveTo(a, y)
        c.lineTo(a + 1, y + rng() * 3)
      } else if (wind) {
        // The crosswind blows inland, down the screen in both directions.
        const length = 24 + rng() * 61
        c.moveTo(x, y)
        c.quadraticCurveTo(x + 4, y + 0.6 * length, x + 2, y + length)
      } else {
        c.moveTo(x, y)
        c.lineTo(x + 4, y + 17)
      }
    }
    c.lineWidth = snow ? 3.9 : 1.4
    c.strokeStyle = snow ? 'white' : paper
    c.stroke()
  }
  c.restore()
}
