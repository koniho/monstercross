import { onLanguageChange, tr } from '../i18n/index.ts'
import { aidStation, cones, fence, fieldExit, fieldStart, planks, practiceHill, sandPit } from '../game/field.ts'
import { available } from '../game/rider.ts'
import type { Session } from '../game/session.ts'
import type { Drill } from '../game/training.ts'
import { turnLine, turnsStart, turnTape } from '../game/turns.ts'
import { handupToken } from './handups.ts'
import { Ink, dark, paper, pink, teal, aqua, gold, muted } from './ink.ts'

// Keep the same east/south axes as TrainingField. The extra bleed leaves room
// for the handup badges and the tip of the arrow at the fence.
const halfW = fence.x + 9,
  halfH = fence.z + 9
let print: HTMLCanvasElement | undefined
onLanguageChange(() => {
  print = undefined
})

function terrain(g: Ink) {
  const { c } = g
  const { x, z } = fence
  g.plate(-x - 6, -z - 5, x * 2 + 12, z * 2 + 10, dark, pink, 4, 2, 1.2)
  g.rect(-x, -z, x * 2, z * 2, '#13504d')
  // Cut turf stripes, halftone and two chalk circles around the start spot.
  for (let i = 12 - x; i < x; i += 16) g.rect(i, -z, 8, z * 2, '#154545')
  g.dots(-x + 1, -z + 1, 51, 62, dark + '99', 2.2, 0.74)
  g.dots(x - 27, 11, 26, 20, aqua + '69', 2.4, 0.79)
  g.line([-x, -z, x, -z, x, z, -x, z], teal, 1, true)
  for (const cy of [fieldStart.z, 18]) g.circle(fieldStart.x, cy, 4.8, '#0000', paper + '88', 0.85)
  // A long ridge with a checkerboard crest and mirrored climb marks.
  const hill = practiceHill
  c.save()
  c.translate(hill.x, 0)
  c.scale(hill.half / 10, hill.run / 19)
  g.poly([-10, -4, -7, -14, -2, -19, 4, -17, 9, -9, 10, 5, 6, 15, 1, 19, -5, 16, -9, 10], teal, dark, 3)
  g.poly([0, -18, 6, -13, 10, 5, 6, 15, 1, 19, -4, 15, 0, 11], '#007578')
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    for (const y of [5, 10]) g.line([-4, y + 3, 0, y, 4, y + 3], paper, 1.8)
    c.restore()
  }
  g.rect(-9, -3, 18, 6, dark)
  g.checkers(-9, -3, 9, 2, gold)
  c.restore()

  // Match both bends of the actual handling course, including its open ends.
  const path = turnLine.flatMap((p) => [p.x, p.z])
  g.line(path, dark, 11)
  g.line(path, aqua, 7.2)
  for (const edge of turnTape) {
    const points = edge.flatMap((p) => [p.x, p.z])
    g.line(points, paper, 1.5)
    c.setLineDash([3.2, 3.2])
    g.line(points, pink, 1.5)
    c.setLineDash([])
  }

  // Separate hazard-striped boards from the orange slalom cones at HUD scale.
  for (const { x, z, half } of planks) {
    g.rect(x - 2.8, z - half - 1.3, 5.6, 2 * half + 2.6, dark)
    g.rect(x - 1.8, z - half, 3.6, 2 * half, pink)
    for (const dy of [-3.1, 0.9]) g.line([x - 1.8, z + dy + 1.3, x + 1.8, z + dy - 0.7], paper, 1.7)
  }
  for (const [x, z] of cones) {
    g.poly([x, z - 3.3, x + 2.5, z + 1.8, x - 2.5, z + 1.8], '#ff7834', dark, 1.7)
    g.line([x - 1.1, z - 0.3, x + 1.1, z - 0.3], paper, 1.1)
  }
  const { start, end, z: lane, half } = sandPit
  c.save()
  c.translate(start, lane)
  const length = end - start
  g.rect(-1, -half - 1, length + 2, half * 2 + 2, dark)
  g.rect(0, -half, length, half * 2, '#ffb239')
  g.dots(2, -half + 1, length - 4, half * 2 - 2, dark + '99', 2.1, 0.56)
  // Wind-scoured ridges and the striped ends seen from the grass.
  g.poly([3, 2, 11, -3, 19, 0, 22, -2, length - 2, 1, 20, 1, 18, 2, 11, -0.6], paper)
  g.poly([10, 4, 16, 1, 24, 4, 17, 3], '#aa4b13')
  for (const x of [0, length - 2]) for (let j = 0; j < 4; j++) g.rect(x, j * 3.6 - half, 2, 1.9, dark)
  c.restore()
  c.save()
  c.translate(fieldExit.x, fieldExit.z)
  g.line([-3.5, 11, 0, 8, 3.5, 11], gold, 2)
  g.plate(-11, -6, 22, 11, gold, pink, 1.8, 1.2, 1)
  g.text(tr('EXIT'), 0, -0.7, 10.5, dark, 'center', undefined, 17)
  c.restore()
  for (const item of aidStation()) handupToken(g, item.kind, item.s, item.side, 4.05)
}

function mapPrint() {
  if (print) return print
  const scale = 5
  const sheet = document.createElement('canvas')
  sheet.width = 2 * halfW * scale
  sheet.height = 2 * halfH * scale
  const c = sheet.getContext('2d')!
  c.scale(scale, scale)
  c.translate(halfW, halfH)
  c.lineJoin = 'round'
  terrain(new Ink(c))
  return (print = sheet)
}

// Mark the actual obstacle when Mika sends the rider across the field.
// Skills like braking and sprinting can be practised anywhere.
const tent = aidStation()[1]
const landmarks: Partial<Record<Drill, { x: number; z: number }>> = {
  plank: planks[0],
  double: { x: (planks[1].x + planks[2].x) / 2, z: planks[1].z },
  sand: { x: (sandPit.start + sandPit.end) / 2, z: sandPit.z },
  handup: { x: tent.s, z: tent.side },
  turns: turnsStart,
  hill: { x: practiceHill.x, z: 0 },
}

export function fieldMap(g: Ink, game: Session, x: number, y: number, width: number) {
  const { c } = g
  const k = width / (2 * halfW)
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.drawImage(mapPrint(), -halfW, -halfH, halfW * 2, halfH * 2)
  const rider = game.race.player
  for (const item of game.race.items)
    if (!available(item, rider)) {
      g.circle(item.s, item.side, 4.7, dark, muted, 0.7)
      g.line([item.s - 2.5, item.side, item.s - 0.8, item.side + 1.8, item.s + 2.5, item.side - 2], muted, 1.3)
    }
  const next = game.race.training!.nextDrill
  const d = next && landmarks[next]
  if (d && Math.hypot(d.x - rider.position, d.z - rider.side) > 13) {
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const points = [d.x + dx * 4, d.z + dy * 7, d.x + dx * 7, d.z + dy * 7, d.x + dx * 7, d.z + dy * 4]
        g.line(points, dark, 3.4)
        g.line(points, gold, 1.8)
      }
  }
  c.translate(rider.position, rider.side)
  c.rotate(rider.yaw)
  c.lineJoin = 'round'
  const arrow = [7, 0, -5.3, 5.3, -3.7, 0, -5.3, -5.3]
  g.poly(arrow, dark, paper, 4.1)
  g.poly(arrow, gold, dark, 2.5)
  c.restore()
}
