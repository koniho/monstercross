import type * as T from 'three'
import { park, fountain, lowerWacker } from '../game/riverfront.ts'
import { alleyLayout, riverStreets } from '../game/stages.ts'
import type { Course } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import { Batch, canvasTexture, type XYZ } from './batch.ts'
import type { Signs } from './venue.ts'
import { lots } from './downtown.ts'

const ink = '#212338',
  stone = '#d8d3b7',
  steel = '#737c8b',
  aqua = '#00bac5',
  cream = '#fff3d2'
const red = '#bc3636',
  yellow = '#ffbe25'
const texels = 2048,
  span = 640

// A single street plan stays locked to the scenery and both directions
// of travel. The river shader only animates the strip between the quays.
export function cityFloor() {
  const rand = randomSource(2187)
  const map = canvasTexture(texels, texels, (c) => {
    c.translate(texels / 2, texels / 2)
    c.scale(texels / span, texels / span)
    c.fillStyle = '#777582'
    c.fillRect(-span / 2, -span / 2, span, span)
    for (let x = -span / 2; x < span / 2; x += 3.2)
      for (let z = -span / 2; z < span / 2; z += 3.2) {
        c.fillStyle = rand() > 0.55 ? '#b5b3ac' : '#a3a4a5'
        c.fillRect(x, z, 3.1, 3.1)
      }
    const street = (x: number, z: number, length: number, angle = 0) => {
      c.save()
      c.translate(x, z)
      c.rotate(angle)
      c.fillStyle = '#5a5562'
      c.fillRect(-5.65, 0, 11.3, length)
      c.fillStyle = '#32394b'
      c.fillRect(-5.22, 0, 10.44, length)
      for (const s of [-1, 1]) {
        c.fillStyle = '#cfaf65'
        c.fillRect(s * 0.18 - 0.07, 0, 0.14, length)
        c.fillStyle = '#c1c5be'
        for (let i = 0; i < length - 2; i += 4) c.fillRect(s * 3.5, i, 0.12, 2.6)
      }
      c.restore()
    }
    for (const x of [...riverStreets, -240, 0, 100, 244]) {
      street(x, 16, 280)
      street(x, -280, 264)
    }
    for (const z of [-144, -52, 78, 172]) street(-span / 2, z, span, -Math.PI / 2)
    // The service streets follow the same blocks as the tape. Bridge
    // decks sit above the animated river and supply their own surface.
    const { nodes } = alleyLayout
    for (let i = 0; i < nodes.length; i++) {
      // The street overhead continues straight across the cutaway.
      if (i === lowerWacker.node + 1 || i === lowerWacker.node + 2) continue
      const [x, z] = nodes[i]
      const [u, v] = nodes[(i + 1) % nodes.length]
      if (Math.min(Math.abs(z), Math.abs(v)) >= 14) street(x, z, Math.hypot(u - x, v - z), Math.atan2(x - u, v - z))
    }
    // Kerbside loading bays beside the starting straight.
    for (const dir of [-1, 1]) {
      c.fillStyle = '#686973'
      c.fillRect(dir * 14 - 12, 182, 24, 7)
      c.fillStyle = '#f3e7c4'
      for (let i = 0; i < 9; i++) c.fillRect(dir * 14 - 12 + i * 3, 182, 0.13, 5)
    }
    // The park's perimeter paths tie into an open gravel entrance.
    const { west: x, north: z, width: w, depth: d } = park
    c.fillStyle = '#dfcda4'
    c.fillRect(x - 1, z - 1, w + 2, d + 2)
    c.fillStyle = '#81aa55'
    c.fillRect(x, z, w, d)
    for (let i = 0; i < 5300; i++) {
      c.fillStyle = i % 2 ? '#4867384d' : '#c4cf5a70'
      c.fillRect(x + rand() * w, z + rand() * d, rand() * 2.5, 0.12 + rand() * 0.58)
    }
    c.strokeStyle = '#d8bf88'
    c.lineWidth = 2.3
    for (const [a, b] of [
      [-166, -127],
      [-96, -164],
      [-19, -142],
      [-23, -52],
      [-150, -51],
    ]) {
      c.beginPath()
      c.moveTo(fountain.x, fountain.z)
      c.lineTo(a, b)
      c.stroke()
    }
    c.fillStyle = '#e7d4aa'
    c.beginPath()
    c.arc(fountain.x, fountain.z, 9, 0, TAU)
    c.fill()
    // Continue the ring walk across the small island between the paths.
    for (const [radius, width, tone] of [
      [8.82, 0.62, '#ae7045'],
      [7.42, 0.32, '#957263'],
      [fountain.radius, 8.2, '#b26e42'],
      [fountain.radius, 7.1, '#ddc297'],
    ] as const) {
      c.strokeStyle = tone
      c.lineWidth = width
      c.beginPath()
      c.arc(fountain.x, fountain.z, radius, 0, TAU)
      c.stroke()
    }
    // Loading alleys, concrete door aprons and contact shadows.
    for (const [x, z, w, d, h] of lots) {
      c.fillStyle = '#4b485855'
      c.fillRect(x - w / 2 - 1, z - d / 2 - 0.7, w + 2.4, d + 1.8)
      c.fillStyle = '#2e30453d'
      c.beginPath()
      c.moveTo(x - w / 2, z + d / 2)
      c.lineTo(x + w / 2, z - d / 2)
      c.lineTo(x + w / 2 + h * 0.13, z - d / 2 + h * 0.076)
      c.lineTo(x + w / 2 + h * 0.13, z + d / 2 + h * 0.076)
      c.lineTo(x - w / 2 + h * 0.13, z + d / 2 + h * 0.076)
      c.fill()
    }
    for (let i = 0; i < 68000; i++) {
      c.fillStyle = i % 2 ? '#ede1cd55' : '#251d324a'
      c.fillRect(rand() * span - span / 2, rand() * span - span / 2, 0.13 + rand() * 0.29, 0.12 + rand() * 0.16)
    }
    c.fillStyle = '#177d88'
    c.fillRect(-span / 2, -12, span, 24)
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = i % 3 ? '#23556c55' : '#55dedc55'
      c.fillRect(rand() * span - span / 2, rand() * 24 - 12, rand() * 7, 0.12 + rand() * 0.38)
    }
    for (const s of [-1, 1]) {
      c.fillStyle = '#132d47a6'
      c.fillRect(-span / 2, 11 * s - 1, span, 2)
    }
  })
  map.repeat.set(1020 / span, 1020 / span)
  map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2)
  return map
}

export function riverLight(m: T.MeshLambertMaterial) {
  const time = { value: 0 }
  m.customProgramCacheKey = () => 'chicago-reflections'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = time
    shader.fragmentShader =
      'uniform float waterTime;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 p = (vMapUv - .5)*${span}.;
      if(abs(p.y)<11.9) {
        float ripple = sin(8.*p.y+sin(.71*p.x-waterTime)*2.3+sin(11.*p.y+waterTime*.6));
        float glint = sin(1.7*p.x+sin(4.*p.y)-waterTime*1.7);
        float sky = smoothstep(.0,1.,sin(.33*p.x+1.1*ripple));
        diffuseColor.rgb *= .86+.28*sky+.14*ripple;
        diffuseColor.rgb += vec3(.42,.6,.57)*smoothstep(1.63,1.84,glint+ripple);
        diffuseColor.rgb *= .54+.46*smoothstep(4.,10.,min(abs(p.x - ${riverStreets[0]}.),abs(p.x - ${riverStreets[1]}.)));
      }
    `,
      )
  }
  return time
}

function riverBridge(b: Batch, course: Course, mark: number, iron: string) {
  // Follow the same crest and lane centre as the wheels, including the
  // sloping approaches. Open trusses keep both directions visible.
  const tie = (s: number, side: number, up: number): XYZ => {
    const p = course.frame(mark + s, side)
    return [p.x, p.y + up, p.z]
  }
  const rib = (u: number) => 1.07 + 1.83 * Math.sin((Math.PI * (u + 12)) / 24)
  for (const sign of [-1, 1]) {
    const bank = sign * 5.06
    for (let i = -18; i < 18; i++) {
      b.beam(steel, tie(i, sign * 4.6, -0.29), tie(i + 1, sign * 4.6, -0.29), 0.93, 'box')
      b.beam(iron, tie(i, sign * 5.12, -0.48), tie(i + 1, sign * 5.12, -0.48), 0.61, 'box')
      b.beam(stone, tie(i, sign * 4.76, -0.039), tie(i + 1, sign * 4.76, -0.039), 0.29, 'box')
    }
    for (let i = -12; i <= 12; i += 3) {
      b.beam(ink, tie(i, bank, -0.7), tie(i, bank, rib(i) + 0.08), 0.31, 'box')
      b.beam(iron, tie(i, bank, -0.39), tie(i, bank, rib(i) + 0.13), 0.26, 'box')
      if (i === 12) break
      const a = tie(i, bank, rib(i)),
        d = tie(i + 3, bank, rib(i + 3))
      b.beam(iron, a, d, 0.35, 'box')
      b.beam(iron, tie(i, bank, 0.12), tie(i + 3, bank, 0.12), 0.33, 'box')
      const bottom = tie(i + 1.5, bank, 0.12)
      b.beam(iron, a, bottom, 0.2, 'box')
      b.beam(iron, bottom, d, 0.2, 'box')
      b.box(ink, ...bottom, 0.44, 0.34, 0.42)
      b.ball(yellow, ...a, 0.17, 0.17, 0.22)
    }
    for (const end of [-12, 12]) {
      const [x, y, z] = tie(end, bank, 0)
      b.box(steel, x, y * 0.5, z, 1.7, y + 2.6, 1.9)
      b.box(stone, x, y + 1.46, z, 1.84, 0.33, 2)
      b.box(ink, x, y + 1.88, z, 0.8, 0.58, 0.87)
      b.box(cream, x, y + 2.39, z, 0.61, 0.55, 0.64)
      b.box(iron, x, y + 2.78, z, 1, 0.21, 1.01)
    }
  }
  for (let i = -12; i <= 12; i += 4) {
    b.beam(ink, tie(i, -4.58, -0.32), tie(i, 4.58, -0.32), 0.61, 'box')
    b.beam(steel, tie(i, -4.28, 0.008), tie(i, 4.28, 0.008), 0.083, 'box')
  }
}

function boat(b: Batch, x: number, z: number, dir: number) {
  b.push(x, 0, z, 0, dir < 0 ? Math.PI : 0)
  b.box(ink, 0, 0.19, 0, 11, 0.56, 3.1)
  b.box(cream, 0.26, 0.58, 0, 11.7, 0.57, 3.24)
  b.box(red, 0.15, 0.93, 0, 11.5, 0.16, 3.28)
  b.box('#265771', -0.48, 1.46, 0, 8.5, 1.06, 2.63)
  b.box(cream, -0.48, 2, 0, 9, 0.18, 3.03)
  b.box(aqua, -1.65, 2.14, 0, 5.95, 0.18, 2.8)
  for (const s of [-1, 1]) {
    for (let i = -4; i < 4; i++) b.box(cream, i, 1.49, s * 1.33, 0.13, 1, 0.15)
    for (let i = -4; i <= 4; i += 4) b.part('rim', red, i, 0.76, s * 1.68, 0.37, 0.37, 0.64)
  }
  b.beam(ink, [2.4, 2.1, 0], [2.4, 3.9, 0], 0.084)
  b.box(yellow, 2, 3.57, 0, 0.8, 0.45, 0.062)
  b.pop()
}

// Every car fits the kerb between the tape and the building behind it.
// The footprint includes the wheels and bumpers.
export const kerbCarBody = { halfLength: 2.38, halfWidth: 1.08 }
export const kerbCars: readonly { x: number; z: number; angle: number; paint: string }[] = [
  ...[-24.5, -15.5, -12.5, 3.5, 9.5, 21.5, 24.5].map((x, i) => ({
    x,
    z: 185.3,
    angle: Math.PI / 2,
    paint: [red, yellow, '#6894c4', cream, ink, yellow, aqua][i],
  })),
  { x: 74, z: 149, angle: Math.PI / 2, paint: yellow },
  { x: -120, z: 110, angle: Math.PI / 2, paint: cream },
  { x: 206, z: -45.4, angle: 0, paint: red },
  { x: 78, z: -55.5, angle: Math.PI, paint: cream },
  { x: -194, z: -57, angle: Math.PI, paint: yellow },
  { x: 21.4, z: -113, angle: Math.PI / 2, paint: aqua },
  { x: 138, z: -118.5, angle: Math.PI, paint: yellow },
  { x: -184, z: 70, angle: 0, paint: red },
]

function curbside(b: Batch, signs: Signs) {
  // A row of parked cabs, vans and bike racks below the Loop.
  const car = (x: number, z: number, angle: number, paint: string) => {
    b.push(x, 0, z, 0, angle)
    b.box(ink, 0, 0.37, 0, 4.45, 0.33, 1.93)
    b.box(paint, 0, 0.77, 0, 4.64, 0.67, 1.93)
    b.box('#223853', -0.23, 1.39, 0, 2.55, 0.68, 1.71)
    b.box(paint, -0.15, 1.77, 0, 2.54, 0.19, 1.77)
    if (paint === yellow) b.box(cream, 0, 1.98, 0, 0.45, 0.25, 0.98)
    for (const s of [-1, 1]) {
      b.box(paint, -0.09, 1.42, s * 0.86, 0.15, 0.72, 0.12)
      b.box(cream, 2.34, 0.81, s * 0.66, 0.08, 0.25, 0.47)
      b.box(red, -2.34, 0.81, s * 0.66, 0.08, 0.27, 0.45)
      for (const axle of [-1.32, 1.32]) {
        b.part('tube', ink, axle, 0.38, s * 0.92, 0.42, 0.28, 0.42, Math.PI / 2)
        b.part('tube', steel, axle, 0.38, s * 1.07, 0.22, 0.02, 0.22, Math.PI / 2)
      }
    }
    b.pop()
  }
  for (const { x, z, angle, paint } of kerbCars) car(x, z, angle, paint)
  for (const side of [-1, 1]) {
    for (const x of [-27, 27]) {
      const z = 172 + side * 8
      b.part('tube', ink, x, 2.18, z, 0.12, 4.48, 0.12)
      b.box('#0a7859', x, 3.82, z, 3.35, 0.67, 0.12)
      signs.put(x < 0 ? 'W Lake St' : 'N State St', [x, 3.82, z + 0.08], 0, 3.3, 0.63, '#0b735d', cream)
      b.box(ink, x, 2.56, z, 0.58, 1.61, 0.56)
      for (const j of [-1, 0, 1])
        b.ball(j === 1 ? '#fc373d' : '#422832', x, 2.56 + j * 0.45, z + 0.28, 0.18, 0.18, 0.085)
    }
    for (const x of [-18, 20]) {
      const z = 172 + side * 8.1
      b.part('tube', red, x, 0.49, z, 0.24, 0.99, 0.24)
      b.part('tube', red, x, 0.55, z, 0.17, 0.84, 0.17, 0, 0, Math.PI / 2)
      b.part('tube', cream, x, 0.87, z, 0.265, 0.08, 0.265)
      b.ball(red, x, 1, z, 0.25, 0.22, 0.25)
    }
  }
}

function picnic(b: Batch, x: number, z: number, angle: number, cooler: string) {
  b.push(x, 0, z, 0, angle)
  const wood = '#aa542d'
  b.box('#516835', 0, -0.066, 0, 4.35, 0.019, 2.97)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      b.beam(ink, [end * 1.45, 0, side * 1.18], [end * 1.45, 1.38, -side * 0.16], 0.17, 'box')
      b.box(steel, end * 1.45, 0.56, 0, 0.17, 0.2, 2.86)
    }
    b.box(wood, 0, 0.76, side * 1.24, 4.38, 0.18, 0.55)
    b.box('#f9ad50', 0, 0.856, side * 1.24, 4.38, 0.034, 0.5)
  }
  for (let i = -2; i <= 2; i++) {
    b.box(wood, 0, 1.42, 0.298 * i, 4.36, 0.16, 0.284)
    b.box(i % 2 ? '#cc7131' : '#f39239', 0, 1.509, 0.298 * i, 4.34, 0.04, 0.275)
  }
  b.box(cooler, -1.02, 1.85, 0, 1.08, 0.65, 0.78)
  b.box(cream, -1.02, 2.19, 0, 1.12, 0.14, 0.84)
  b.part('disc', cream, 0.59, 1.55, 0.22, 0.34, 0.052, 0.34)
  b.part('tube', red, 1.43, 1.76, -0.31, 0.144, 0.46, 0.144)
  b.part('tube', cream, 1.43, 2, -0.31, 0.157, 0.067, 0.157)
  b.pop()
}

function parkland(b: Batch, course: Course, offRoad: (x: number, z: number, radius: number) => boolean) {
  const rand = randomSource(79125)
  const props: { x: number; z: number; radius: number }[] = []
  const { x: cx, z: cz } = fountain
  b.push(cx, 0, cz)
  b.part('disc', steel, 0, 0.1, 0, 6.32, 0.48, 6.32)
  b.part('disc', stone, 0, 0.52, 0, 6.12, 0.46, 6.12)
  b.part('disc', '#30bcbe', 0, 0.76, 0, 5.7, 0.08, 5.7)
  b.part('taper', stone, 0, 1.69, 0, 1.17, 2.12, 1.17)
  b.part('disc', cream, 0, 2.74, 0, 2.71, 0.35, 2.71)
  b.part('disc', '#6feeee', 0, 2.94, 0, 2.49, 0.06, 2.49)
  for (let i = 0; i < 12; i++) {
    b.push(0, 0, 0, 0, (TAU * i) / 12)
    b.beam('#a1efed', [2.42, 2.94, 0], [3.32, 2.19, 0], 0.14)
    b.beam('#55d6dd', [3.32, 2.19, 0], [3.6, 0.81, 0], 0.14)
    b.ball(cream, 3.58, 0.8, 0, 0.41, 0.21, 0.33)
    b.pop()
  }
  b.part('taper', '#acf2eb', 0, 3.87, 0, 0.31, 2, 0.31)
  b.pop()
  props.push({ x: cx, z: cz, radius: 8.6 })
  // Reserve both grass verges for each dog's turnaround.
  for (const site of course.city!.crossings) {
    for (const side of [-1, 1]) {
      const { x, z } = course.frame(site.s, side * site.radius)
      props.push({ x, z, radius: 2.9 })
    }
    // Keep the paw sign on the far verge, clear of both the dog and
    // the rider, a few bike lengths before the gap in the rail.
    const warning = course.frame(site.s - 5.6, course.reverse ? -5.3 : 5.3)
    props.push({ ...warning, radius: 1.2 })
    b.box(steel, warning.x, warning.y + 1.12, warning.z, 0.17, 2.4, 0.18)
    b.push(warning.x, warning.y + 2.39, warning.z, -0.56, -0.22)
    b.box(ink, 0, 0, 0, 1.93, 1.93, 0.16, 0, 0, Math.PI / 4)
    b.box(yellow, 0, 0, 0.09, 1.71, 1.71, 0.08, 0, 0, Math.PI / 4)
    b.ball(ink, 0, -0.24, 0.15, 0.42, 0.34, 0.06)
    for (const toe of [-1.5, -0.5, 0.5, 1.5]) {
      b.ball(ink, toe * 0.32, 0.66 - Math.abs(toe) * 0.25, 0.15, 0.14, 0.2, 0.06)
    }
    b.pop()
  }
  for (const [x, z, angle] of [
    [-40, -95, -0.23],
    [-47, -126, 0.58],
    [-80, -128, -0.15],
    [-88, -99, 1.2],
    [-94, -88, -0.61],
    [-130, -87, 0.61],
    [-140, -116, 1.19],
    [-148, -133, -0.25],
    [-147, -154, 0.57],
  ]) {
    if (!offRoad(x, z, 2.75)) continue
    picnic(b, x, z, angle, x % 2 === 0 ? '#e92950' : aqua)
    props.push({ x, z, radius: 2.77 })
  }
  for (let i = 0; i < 212; i++) {
    const x = park.west + 3 + rand() * (park.width - 6),
      z = park.north + 3 + rand() * (park.depth - 6)
    if (!offRoad(x, z, 5.1) || props.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + 2.3)) continue
    const scale = 0.68 + rand() * 0.44
    b.push(x, 0, z, 0, rand() * TAU, 0, scale)
    b.part('tube', '#634331', 0, 1.82, 0, 0.28, 3.78, 0.28)
    b.part('crown', '#407449', 0, 3.9, 0, 2.74, 2.61, 2.5)
    b.part('crown', i % 3 ? '#82bb4b' : '#c2bc42', -0.57, 5.16, 0.25, 2.53, 2.33, 2.44)
    b.part('crown', '#a9cd55', 0.91, 5.4, -0.31, 1.48, 1.8, 1.88)
    b.pop()
    props.push({ x, z, radius: 2.7 })
  }
  return props
}

export function riverwalk(
  b: Batch,
  course: Course,
  offRoad: (x: number, z: number, radius: number) => boolean,
  signs: Signs,
) {
  const props = lots.map(([x, z, w, d]) => ({ x, z, radius: Math.hypot(w, d) / 2 }))
  props.push(...parkland(b, course, offRoad))
  curbside(b, signs)
  riverBridge(b, course, course.river[0], red)
  riverBridge(b, course, course.river[1], '#39788b')
  for (const side of [-1, 1]) {
    for (let x = -275; x < 275; x += 2) {
      if (riverStreets.some((at) => Math.abs(x - at) < 6.45)) continue
      b.box(steel, x, 0.23, side * 12, 2.01, 0.91, 1)
      b.box(stone, x, 0.74, side * 12, 2.01, 0.16, 1.18)
      b.box(ink, x, 0.11, side * 11.33, 0.26, 0.87, 0.24)
      b.box(ink, x, 1.29, side * 12, 0.1, 0.95, 0.1)
      b.box(ink, x, 1.7, side * 12, 2.02, 0.13, 0.13)
      if ((x + 115) % 12 === 0) {
        b.part('tube', ink, x, 2.36, side * 13.24, 0.115, 4.84, 0.115)
        b.part('taper', cream, x, 5, side * 13.24, 0.33, 0.68, 0.33)
        b.part('cone', ink, x, 5.54, side * 13.24, 0.52, 0.41, 0.52)
      }
    }
  }
  boat(b, 150, -6, 1)
  boat(b, -152, 5, -1)
  boat(b, 191, 3, -1)
  boat(b, -196, -5, 1)
  boat(b, -72, -6, -1)
  boat(b, 23, 3, 1)
  for (const [x, z] of [
    [157, -12],
    [-154, 12],
    [-186, -12],
    [188, 12],
  ])
    signs.put('Riverwalk', [x, 1.27, z + Math.sign(z) * -0.16], 0, 8.6, 1.1, ink, cream)
  return props
}
