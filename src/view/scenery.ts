import type { Batch } from './batch.ts'
import { desert } from './vegas.ts'
import { montrose } from './montrose.ts'
import { duneEdge } from './hills.ts'
import { frog, willow } from './wetland.ts'
import type { Course, Frame } from '../game/course.ts'
import type { Signs, Spectator } from './venue.ts'
import { randomSource, TAU } from '../game/math.ts'

const ink = '#1b2536',
  white = '#fff6d9',
  red = '#dc3322',
  wood = '#7f452b',
  stone = '#a49884'
type Random = () => number
type Ground = (x: number, z: number) => number

// Keep a recognisable pair of colours beside the rider, even when the
// skyline is cropped out of the phone view.
export const liveries = [
  undefined,
  { tape: '#df2541', accent: '#ffce34' },
  { tape: '#00b9c8', accent: '#ff5935' },
  { tape: '#ec561c', accent: '#17728d' },
  { tape: '#59437e', accent: '#cbec46' },
  { tape: '#e62555', accent: '#066dd2' },
  { tape: '#c21839', accent: '#0ba9d9' },
  { tape: '#ff287a', accent: '#43eaff' },
]

function pine(b: Batch, groundAt: Ground, x: number, z: number, size: number, snow = false) {
  b.push(x, groundAt(x, z) - 0.1, z, 0, x * 0.6, 0, size)
  b.part('taper', wood, 0, 1.35, 0, 0.36, 3, 0.36)
  for (let i = 0; i < 4; i++) {
    const r = 1.98 - i * 0.32,
      y = 2.61 + i * 1.16
    b.part('cone', i % 2 ? '#254a43' : '#2e6151', 0, y, 0, r, 3.18, r)
    if (snow) b.part('cone', i % 2 ? '#e2f4ff' : '#f3faff', 0.03, y + 0.39, 0.02, r * 0.92, 3.03, r * 0.91)
  }
  b.pop()
}

function rampart(b: Batch, x: number, z: number, size: number) {
  b.push(x, 0, z, 0, x * 0.33, 0, size)
  b.part('tube', '#756e68', 0, 3.8, 0, 3.3, 8, 3.3)
  b.part('taper', stone, 0, 0.9, 0, 4.1, 2, 4.1)
  for (const y of [2.1, 6.9, 7.6]) b.part('tube', stone, 0, y, 0, 3.51, 0.39, 3.51)
  b.part('tube', ink, 0, 7.815, 0, 2.87, 0.05, 2.87)
  for (let i = 0; i < 8; i++) {
    b.push(0, 0, 0, 0, (i * TAU) / 8)
    b.box(stone, 0, 8.2, 3.16, 1.3, 1.32, 0.75)
    b.box(ink, 0, 4.72, 3.135, 0.46, 1.43, 0.18)
    for (let j = 0; j < 5; j++)
      b.box(j % 2 ? '#8c7f75' : '#6a605c', ((j % 2) - 0.5) * 1.37, 2.71 + j * 0.76, 3.05, 1.31, 0.44, 0.095)
    b.pop()
  }
  b.part('tube', wood, 0, 10.14, 0, 0.105, 5.4, 0.105)
  for (let i = 0; i < 3; i++)
    b.box([ink, '#ffd82a', red][i], 0.5 + i, 11.61, Math.sin(i * 2) * 0.28, 1.08, 1.82, 0.16)
  b.pop()
}
function citadel(b: Batch, random: Random, groundAt: Ground) {
  // The curtain wall follows the new, wider mountain perimeter.
  for (let i = -7; i <= 9; i++) {
    const x = i * 10
    const z = i < 0 ? -50 : -79
    b.box('#817b71', x, 2.73, z, 10.07, 5.59, 2.79)
    for (let j = 0; j < 5; j++) b.box(stone, x - 4 + 2 * j, 5.95, z, 1.24, 1.29, 2.33)
    if (i % 2 === 0) rampart(b, x, z, 0.97 + random() * 0.34)
  }
  for (let i = 0; i < 90; i++) {
    const x = random() * 180 - 76
    pine(b, groundAt, x, (x < -1 ? -53 : -80) - random() * 14, 0.93 + random() * 1.43)
  }
  for (const [x, z, k] of [
    [-35, -10, 1.03],
    [-23, -11, 0.85],
  ])
    rampart(b, x, z, k)
  b.box('#8f8072', -29, 2.24, -10.5, 11.8, 4.61, 3.3, 0, 0.083)
  for (let i = 0; i < 5; i++) b.box(stone, -33.2 + i * 2.1, 4.7, -10.5, 1.3, 1.16, 3.3)
  for (const [x, z] of [
    [-28, -15],
    [-30, -43],
    [-6, -41],
    [40, 40],
  ]) {
    for (let i = -1; i <= 1; i++) pine(b, groundAt, x + 1.7 * i, z + random() * 1.13, 0.34 + random() * 0.34)
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 49; i++)
      pine(b, groundAt, side * ((side === 1 ? 92 : 61) + random() * 19), random() * 112 - 66, 0.49 + random() * 0.85)
}

function palm(b: Batch, x: number, z: number, size: number) {
  b.push(x, 0, z, 0, x + z, 0, size)
  b.beam(wood, [0, -0.2, 0], [0.6, 5.7, 0], 0.23, 'taper')
  for (let i = 0; i < 8; i++) {
    b.push(0.6, 5.53, 0, 0, (TAU * i) / 8)
    const leaf = i % 2 ? '#286339' : '#699336'
    const lift = i % 2 ? 0.41 : 0.89
    b.part('rock', leaf, 1.02, lift * 0.64, 0, 1.4, 0.22, 0.63, 0, 0, lift * 0.54)
    b.part('cone', leaf, 2.7, lift - 0.46, 0, 0.19, 2.37, 0.56, 0, 0, -2.03)
    if (i % 2 === 1) b.ball('#825125', 0.27, -0.24, 0, 0.28, 0.34, 0.31)
    b.pop()
  }
  b.pop()
}
function parasol(b: Batch, x: number, z: number, color: string) {
  b.part('tube', white, x, 1.26, z, 0.065, 2.74, 0.065)
  b.part('cone', white, x, 2.85, z, 1.84, 1.03, 1.84)
  for (let j = 0; j < 4; j++) {
    b.push(x, 2.63, z, 0, (j * TAU) / 4)
    b.box(color, 1.03, 0.025, 0, 1.55, 0.096, 0.58, 0, 0, -0.52)
    b.pop()
  }
  b.box(white, x, 0.39, z + 1.25, 0.91, 0.25, 2.5)
  b.box(color, x, 0.52, z + 1.18, 0.75, 0.09, 2.1)
}
function promenade(b: Batch, random: Random) {
  const colors = ['#e78968', '#fff6c2', '#f7ba73', '#f09452', '#e39c98']
  for (let i = -9; i <= 9; i++) {
    const x = i * 9,
      z = -44 - random() * 5,
      floors = 3 + Math.floor(random() * 6)
    b.box(colors[Math.abs(i) % colors.length], x, floors * 1.51, z, 8.24, floors * 3.1, 7.11)
    b.box(white, x, floors * 3.04, z, 8.64, 0.41, 7.73)
    b.box('#605167', x + 1, floors * 3.1 + 0.39, z, 2, 0.89, 2.36)
    for (let j = 0; j < floors; j++) {
      b.box(white, x, 0.6 + j * 3, z + 4, 8.4, 0.28, 1.83)
      for (let k = -1; k <= 1; k++) b.box('#515476', x + k * 2.52, 1.68 + j * 3, z + 3.58, 1.82, 1.78, 0.23)
      b.box('#d96b47', x, 1.43 + j * 3, z + 4.89, 8.35, 0.13, 0.12)
    }
    palm(b, x + random() * 3, -36, 0.74 + random() * 0.44)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) palm(b, side * (60 + random() * 3), i * 8 - 32, 0.74 + random() * 0.51)
  }
  for (const [x, z] of [
    [-38, -8],
    [-26, -12],
    [-16, -14],
    [-6, -10],
    [36, 12],
    [52, -10],
    [-51, 20],
    [-46, 17],
    [51, -24],
  ])
    palm(b, x, z, 0.65 + random() * 0.19)
  for (const [x, z] of [
    [-53, 13],
    [-50, 16],
    [53, -17],
    [26, 13],
    [-2, 14],
    [-33, -9],
  ])
    parasol(b, x, z, random() > 0.5 ? red : '#079bb3')
  sea(b, random, 46, false)
}

function sea(b: Batch, random: Random, z: number, surf: boolean) {
  const dir = Math.sign(z)
  b.box(surf ? '#549baa' : '#298baf', 0, -0.14, z + dir * 48, 313, 0.195, 96)
  for (let i = 0; i < 290; i++) {
    const x = random() * 174 - 87
    const row = z + dir * random() ** 2 * 36
    b.box(
      i % 3 ? '#9ed4cf' : white,
      x,
      0.003,
      row,
      0.93 + random() * 4.53,
      0.02,
      random() * 0.36 + 0.09,
      0,
      0.13 * Math.sin(x),
      0,
    )
  }
  for (let i = 0; i < 5; i++) {
    const x = -66 + i * 32 + random() * 10,
      z0 = z + dir * (6 + random() * 11)
    b.part('rock', i % 2 ? ink : red, x, 0.16, z0, 3.3, 0.76, 1.25)
    b.part('tube', ink, x, 3, z0, 0.06, 6.2, 0.06)
    for (let j = 0; j < 10; j++) b.box(white, x + 1.17 - 0.11 * j, 1.1 + j * 0.54, z0, 2.29 - 0.22 * j, 0.55, 0.14)
  }
}

function reeds(b: Batch, random: Random, x: number, z: number, sand = false) {
  for (let i = 0; i < 13; i++) {
    const lean = 0.2 + random() * 0.28
    b.part(
      'cone',
      i % 2 ? (sand ? '#95822f' : '#506437') : sand ? '#d4b454' : '#998143',
      x + random() * 1.61,
      0.39,
      z + random() * 0.61,
      0.087,
      0.53 + random() * 0.93,
      0.086,
      0,
      0,
      lean,
    )
  }
}
function strand(b: Batch, random: Random) {
  sea(b, random, -34, true)
  for (let i = 0; i < 59; i++) {
    const x = i % 2 ? 64 + random() * 8 : -65 - random() * 17,
      z = -27 + random() * 78
    b.part('rock', i % 3 ? '#d2a35c' : '#edc582', x, -1.9, z, 8, 3 + random() * 4, 8, 0, random() * 3)
    reeds(b, random, x * 0.93, z, true)
  }
  for (const [x, z] of [
    [34, -9],
    [38, 4],
    [0, -8],
    [-24, 2],
    [-3, 12],
    [36, 14],
    [-48, 29],
  ]) {
    b.part('rock', '#f9cb76', x, -0.72, z, 4.15, 2.1, 3.05)
    for (let i = 0; i < 5; i++) reeds(b, random, x + 2.3 * Math.sin(i * 2) - 1, z + Math.cos(i * 2) * 2.35, true)
  }
  b.push(54, 0, -25)
  for (let i = 0; i < 4; i++)
    b.part('taper', i % 2 ? white : red, 0, 1.75 + 3.5 * i, 0, 3 - 0.51 * i, 3.51, 3 - 0.51 * i)
  b.part('tube', ink, 0, 14, 0, 2.37, 0.54, 2.37)
  b.part('tube', '#ffdb36', 0, 15.41, 0, 1.33, 2.69, 1.33)
  b.part('cone', red, 0, 17.22, 0, 2.02, 1.53, 2.02)
  for (let i = 0; i < 6; i++)
    b.box(ink, 1.34 * Math.cos((i * TAU) / 6), 15.42, 1.34 * Math.sin((i * TAU) / 6), 0.17, 2.66, 0.17)
  b.pop()
}

function windmill(b: Batch, x: number, z: number, k: number) {
  b.push(x, 0, z, 0, -0.32, 0, k)
  b.part('taper', '#d9bf97', 0, 4, 0, 3, 8.25, 3)
  b.part('cone', '#563838', 0, 9, 0, 3.05, 3.21, 3.05)
  b.box(ink, 0, 1.39, 2.98, 1.57, 2.84, 0.21)
  for (let i = 0; i < 4; i++) {
    b.push(0, 7, 3.39, 0, 0, 0.51 + (i * TAU) / 4)
    b.box(wood, 0, 3.37, 0, 0.21, 7, 0.28)
    b.box(white, 0.73, 4.42, 0, 1.38, 4.93, 0.14)
    for (let j = 0; j < 6; j++) b.box(wood, 0.72, 2 + j * 0.96, 0.09, 1.52, 0.087, 0.09)
    b.pop()
  }
  b.ball(ink, 0, 7, 3.46, 0.61)
  b.pop()
}

function marsh(b: Batch, random: Random) {
  for (const z of [-39, 42]) {
    for (let i = 0; i < 54; i++) {
      const x = random() * 162 - 81
      reeds(b, random, x, z + random() * 7 - 4)
    }
  }
  // Leave a silhouette of the Flemish skyline beyond the flooded grove.
  for (const [x, z] of [
    [-41, -45],
    [19, -46],
    [68, 6],
  ]) {
    b.part('rock', '#445937', x, -1, z, 8.5, 1.46, 6)
    windmill(b, x, z, 1.08)
    b.push(x, 0, z, 0, x * 0.96)
    for (let i = 0; i < 19; i++) b.box(i % 2 ? '#835034' : '#b77847', 0, 0.23, 5 + i * 0.51, 2.89, 0.17, 0.48)
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1]) b.part('tube', wood, side * 1.29, 0.22, 5 + i * 1.76, 0.137, 1.06, 0.137)
    b.pop()
  }
  for (let i = 0; i < 48; i++) {
    const x = i % 2 ? (i % 4 === 1 ? 1 : -1) * (62 + random() * 7) : random() * 154 - 77
    const z = i % 2 ? random() * 82 - 41 : (i % 4 ? -1 : 1) * (44 + random() * 9)
    if (Math.abs(x - 68) < 7 && Math.abs(z - 6) < 6) continue
    willow(b, x, z, 0.69 + random() * 0.72, i % 5 === 0)
  }
}

function alpine(b: Batch, random: Random, groundAt: Ground) {
  for (let i = -6; i <= 6; i++) {
    const h = 18 + random() * 25
    b.part('cone', '#78829d', i * 17, h * 0.42, -113, 28, h, 25)
    b.part('cone', '#e6f2ff', i * 17, h * 0.738, -113, 11.86, 0.421 * h, 10.67)
  }
  for (let i = 0; i < 185; i++) {
    const x = i % 2 ? (i % 4 === 1 ? 65 : -65) * (1 + random() * 0.25) : random() * 153 - 76
    const z = i % 2 ? random() * 113 - 74 : -83 - random() * 14
    pine(b, groundAt, x, z, 0.52 + random() * 1.1, true)
  }
  for (const [x, z] of [
    [-55, 8],
    [-25, 19],
    [16, 10],
    [56, -4],
    [-41, -18],
    [-36, -23],
    [34, 14],
    [-48, -63],
    [-35, -64],
    [-21, -60],
    [-57, -50],
  ]) {
    pine(b, groundAt, x, z, 0.58, true)
    pine(b, groundAt, x - 2.22, z + 1.36, 0.4, true)
  }
  b.push(-39, 0, -12, 0, -0.24, 0, 0.77)
  b.box(wood, 0, 2.25, 0, 10, 4.63, 8)
  for (const side of [-1, 1]) {
    b.box(ink, side * 2.85, 5.41, 0, 6.61, 0.66, 9.71, 0, 0, -side * 0.41)
    b.box('#f1fbff', side * 2.85, 5.89, 0, 6.85, 0.63, 9.93, 0, 0, -side * 0.41)
    b.box('#ffda6f', side * 2.77, 2.52, 4.09, 1.93, 1.63, 0.25)
    b.box(ink, side * 2.77, 2.52, 4.25, 0.13, 1.78, 0.21)
  }
  b.box(ink, 0, 1.52, 4.1, 1.54, 3.1, 0.18)
  b.box('#a05034', 2.9, 6.35, 1.05, 1.24, 3.44, 1.54)
  b.pop()
  for (let i = -3; i <= 3; i++) {
    const x = i * 19
    b.box(ink, x, 6, -82, 0.29, 12, 0.3)
    b.box(ink, x + 9.5, 12, -82, 19, 0.094, 0.12)
    b.box(ink, x + 5, 10.8, -82, 0.12, 2.42, 0.12)
    b.box(red, x + 5, 9, -82, 3.6, 2.71, 2.45)
    b.box(ink, x + 5, 9.31, -82, 3.71, 1.33, 2.51)
    b.box(white, x + 5, 10.49, -82, 3.73, 0.31, 2.7)
  }
}

function summit(b: Batch, course: Course, trackside: Spectator[]) {
  // Set the tower on the west shoulder of the summit, clear of the
  // upper-right race HUD in the wide camera.
  const s = course.stairCrest + (course.reverse ? -8 : 8)
  const side = Math.cos(course.yaw(s)) > 0 ? -1 : 1
  const { x, y, z } = course.frame(s, side * (course.width(s) + 3.54))
  b.part('tube', '#605e65', x, y / 2, z, 2.91, y + 2.18, 2.91)
  b.part('tube', stone, x, y + 1.05, z, 3.12, 0.61, 3.12)
  for (let i = 0; i < 8; i++) {
    b.push(x, y, z, 0, (i * TAU) / 8)
    b.box('#aa9b8d', 0, 1.67, 2.61, 1.4, 0.74, 0.85)
    b.pop()
  }
  b.part('tube', ink, x, y + 4.62, z, 0.11, 7.2, 0.11)
  const colors = [ink, '#ffda20', red]
  trackside.push({
    s,
    draw(batch, t) {
      for (let i = 0; i < 9; i++) {
        const wave = (Math.sin(t * 5.2 - i * 0.72) * (i + 1)) / 9
        batch.box(
          colors[Math.floor(i / 3)],
          x + (i + 0.5) * 0.55,
          y + 7.19 + 0.31 * wave,
          z - 0.26 * wave,
          0.6,
          2.63,
          0.15,
          -0.51,
        )
      }
    },
  })
  return { x, z, radius: 3.15 }
}

// Louvered timing lights match the ribs on the boost pads.
function timingBlock(b: Batch, main: boolean, time: number) {
  b.box(ink, 0, 0.33, 0, 3.54, 0.87, 1.64)
  b.box(white, 0, 0.52, 0, 3.58, 0.16, 1.68)
  b.box(main ? '#ff581d' : '#00b9c8', 0, 0.83, 0, 3.31, 0.19, 1.44)
  for (let i = 0; i < 3; i++) {
    const color = main ? (!time || Math.floor(time * 4.5) % 3 === i ? '#fff9ce' : '#ffcd10') : ink
    b.box(color, (i - 1) * 0.99, 0.96, 0, 0.53, 0.1, 1.06)
  }
}

function windbreak(b: Batch) {
  b.part('rock', '#efbd73', 0, -0.16, 0, 2.19, 0.54, 0.92)
  for (let i = -3; i <= 3; ++i)
    b.box(i % 2 ? '#a15d38' : '#cb884f', i * 0.48, 0.6, 0, 0.33, 1.44, 0.19, 0, 0, 0.06 * i)
  for (const side of [-1, 1]) b.box('#71432d', 0, 0.87, side * 0.11, 3.14, 0.2, 0.09)
  for (const edge of [-1, 1]) {
    b.box(wood, 1.76 * edge, 0.7, 0, 0.28, 1.69, 0.34)
    b.box('#17728d', 1.76 * edge, 1.41, 0, 0.34, 0.46, 0.41)
  }
}

function windsock(b: Batch, course: Course, s: number, time: number, raceTime: number) {
  const gust = course.gust(s, raceTime)
  // In reduced motion the cloth stays extended. A bright mouth band
  // still changes colour during a gust, on the same clock as physics.
  const pitch = time ? 1.09 - 1.03 * gust + 0.06 * Math.sin(time * 7 + s) : 0.18
  b.push(0, 4.2, 0, pitch, time ? Math.sin(time * 4 + s) * 0.29 : 0)
  if (time) b.stretch(1, 1, 0.55 + gust * 0.45)
  for (let j = 0; j < 6; j++) {
    const radius = 0.64 - 0.063 * j
    const color = j % 2 ? white : j === 0 && gust > 0.66 ? '#ffdd17' : red
    b.part('taper', color, 0, 0, 0.33 + j * 0.65, radius, 0.68, radius, Math.PI / 2)
  }
  b.pop()
}

function tideGauge(b: Batch, exit: boolean) {
  const stripe = exit ? '#ffda27' : '#ff6b25'
  b.box(wood, 0, 0.74, 0, 0.52, 1.79, 0.56)
  for (let i = 0; i < 3; i++) b.box(white, 0, 0.24 + i * 0.44, 0, 0.56, 0.22, 0.6)
  b.box(ink, 0, 1.38, 0, 2.34, 0.54, 1.74)
  b.box(stripe, 0, 1.67, 0, 2.16, 0.16, 1.61)
  if (exit) {
    b.box(ink, 0, 1.786, 0, 1.24, 0.06, 0.62)
    b.box(stripe, 0, 1.83, 0, 0.84, 0.05, 0.26)
  } else {
    for (const x of [-0.63, 0, 0.63]) b.box(ink, x, 1.786, 0, 0.29, 0.09, 1.62, 0, -0.37)
  }
}

function cattails(b: Batch) {
  b.part('rock', '#495e4e', 0, -0.19, 0, 1.48, 0.34, 0.83)
  for (let i = -1; i <= 1; i++) {
    const h = 1.06 + 0.45 * (1 - Math.abs(i))
    b.part('cone', '#96aa46', i * 0.65, 0.48, 0.17, 0.19, 1.25, 0.17, 0, 0, -i * 0.66)
    b.part('tube', '#68933a', i * 0.57, h / 2, 0, 0.065, h, 0.065)
    b.part('tube', '#8a441e', i * 0.57, h, 0, 0.15, 0.64, 0.15)
  }
}

// Precompute one low effect per patch of exposed surface. The terrain
// artwork carries the same information with motion switched off.
function surfaceCues(course: Course, trackside: Spectator[]) {
  const { stage } = course
  const sites: { s: number; f: Frame; pitch: number; shelter: number }[] = []
  for (let s = 5; s < course.length; s += 6.3) {
    if (stage === 3 && course.surface(s) !== 'sand') continue
    if (stage === 4 && s > (course.bogAt(s)?.end ?? 0) - 4) continue
    if (stage === 5 && course.surface(s) !== 'ice') continue
    const side = stage === 3 ? 0 : stage === 4 ? (sites.length % 2 ? -1 : 1) : -Math.sign(course.snowLine(s))
    const f = course.frame(s, side * course.width(s) * 0.59)
    const pitch = Math.atan(f.slope * Math.sin(f.yaw))
    const shelter = course.sandLine(s)
    sites.push({ s, f, pitch, shelter })
  }
  trackside.push({
    s: 0,
    draw(batch, time, _volume, raceTime) {
      if (!time) return
      for (const { s, f, pitch, shelter } of sites) {
        if (stage === 3) {
          const strength = course.gust(s, raceTime)
          if (strength < 0.22) continue
          const phase = (s * 0.26 + raceTime * 1.42) % 1
          const travel = (phase - 0.5) * 8.9
          const exposed = Math.abs(travel * Math.cos(f.yaw) - shelter) > 1.2
          const length = Math.sin(Math.PI * phase) * strength * (exposed ? 3.8 : 0.69)
          if (length < 0.25) continue
          // Follow the grade. Keeping the wisps close to the surface
          // prevents the ink pass from tracing them like solid obstacles.
          const yaw = 0.18 * Math.sin(phase * 3 + s)
          batch.push(f.x + 0.42 * Math.sin(s + phase * 3), f.y + 0.192, f.z, -pitch)
          batch.box('#fff5b9', 0, 0, travel, 0.13, 0.035, length, 0, yaw)
          batch.box('#ffdf7e', 0.34, 0.02, travel - 0.6, 0.19, 0.03, length * 0.47, 0, yaw - 0.09)
          batch.part('rock', '#fff4bf', -0.24, 0.04, travel + 0.36, 0.088, 0.043, 0.147)
          batch.pop()
        } else if (stage === 4) {
          const phase = (s * 0.34 + raceTime * 0.86) % 1
          // Wet peat swells, bursts and leaves a widening ring of foam.
          const bubble = Math.sin(Math.PI * phase)
          const radius = 0.39 + phase * 0.72
          batch.push(f.x, f.y + 0.04, f.z, 0, -f.yaw, Math.atan(f.slope))
          batch.part('tube', '#dc9764', 0, 0, 0, radius, 0.08, radius * 0.73)
          batch.part('tube', '#472338', 0, 0.04, 0, radius * 0.9, 0.08, radius * 0.64)
          if (phase < 0.56) {
            batch.part('rock', '#ad6545', 0, 0.1, 0, 0.53 * bubble, 0.59 * bubble, 0.46 * bubble)
            batch.box('#ffdf9b', -0.12, 0.12 + 0.49 * bubble, 0.04, 0.24, 0.045, 0.1)
          } else {
            const u = (phase - 0.56) / 0.44
            for (const i of [-1, 1])
              batch.part('rock', '#71362a', i * radius * u, 0.08 + 2.71 * u * (1 - u), 0.16 * i, 0.12, 0.17, 0.12)
          }
          batch.pop()
        } else {
          const phase = (s * 0.61 + raceTime * 0.73) % 1
          if (phase > 0.36) continue
          const k = Math.sin((phase * Math.PI) / 0.36)
          batch.push(f.x, f.y + 0.11, f.z, 0, -f.yaw, Math.atan(f.slope), k)
          batch.box('#f6ffff', 0, 0, 0, 2.42, 0.08, 0.16, 0, 0.46)
          batch.box('#ffffff', 0, 0.02, 0, 0.17, 0.08, 1.52, 0, 0.46)
          batch.pop()
        }
      }
    },
  })
}

// The world-space landmarks stay put when the start direction changes.
export function scenery(
  b: Batch,
  course: Course,
  offRoad: (x: number, z: number, radius: number) => boolean,
  trackside: Spectator[],
  signs: Signs,
  groundAt: Ground,
) {
  const { stage } = course
  if (course.vegas) return desert(b, course, offRoad, groundAt)
  if (course.beach) return montrose(b, course, offRoad, trackside, signs)
  const scene = [citadel, promenade, strand, marsh, alpine][stage - 1]
  scene(b, randomSource(82931 + stage), groundAt)
  if (stage >= 3) surfaceCues(course, trackside)
  const props: { x: number; z: number; radius: number }[] = []
  if (stage === 1) {
    const tower = summit(b, course, trackside)
    props.push(tower)
    // Crenellations trace the actual grade of the climb. Keep the top
    // below handlebar height, including when descending in reverse.
    const at = (s: number, side: number) => course.frame(s, side * (course.width(s) + 2.04))
    for (const side of [-1, 1]) {
      for (let i = -10; i < 10; i++) {
        const s = course.stairCrest + 2 * i
        const a = at(s, side)
        const d = at(s + 2, side)
        const x = (a.x + d.x) / 2,
          y = (a.y + d.y) / 2,
          z = (a.z + d.z) / 2
        const len = Math.hypot(d.x - a.x, d.z - a.z)
        if (y < 1.5 || len < 0.96 || !offRoad(x, z, 1.1) || Math.hypot(x - tower.x, z - tower.z) < 2.91) continue
        const slope = Math.atan2(d.y - a.y, len)
        props.push({ x, z, radius: len * 0.5 })
        b.push(x, y, z, 0, -Math.atan2(d.z - a.z, d.x - a.x))
        b.box(i % 2 ? '#62585c' : '#736a68', 0, -y / 2, 0, len + 0.2, y + 0.2, 1.54)
        b.box('#ccbb9e', 0, 0.12, 0, Math.hypot(len, d.y - a.y) + 0.18, 0.36, 1.74, 0, 0, slope)
        b.box(stone, 0, 0.52, 0, len * 0.58, 0.75, 1.42)
        b.pop()
      }
    }
  }
  // All small props sit behind the tape and reserve a patch of shoulder
  // so that fan barriers never run through them. Skip tight inside bends.
  const mark = (s: number, side: number, draw: (batch: Batch, t: number) => void, animated = false) => {
    const offset = stage === 2 ? 1.41 : 2.15
    const f = course.frame(s, side * (course.width(s) + offset))
    if (duneEdge(course, s, side) > 0.18 || side * f.bend > 0.094 || !offRoad(f.x, f.z, stage === 2 ? 1.12 : 1.44))
      return
    if (props.some((p) => Math.hypot(f.x - p.x, f.z - p.z) < p.radius + 1.43)) return
    props.push({ x: f.x, z: f.z, radius: 1.85 })
    const slope = Math.atan(f.slope)
    const place = (batch: Batch, t: number) => {
      batch.push(f.x, f.y, f.z, 0, -f.yaw, slope)
      draw(batch, t)
      batch.pop()
    }
    if (animated) trackside.push({ s, draw: place })
    else place(b, 0)
  }
  if (stage === 2) {
    for (const s of course.launches) {
      const side = Math.sign(course.launchLine(s))
      mark(s, side, (batch, t) => timingBlock(batch, true, t), true)
      mark(s, -side, () => timingBlock(b, false, 0))
    }
  }
  if (stage === 3) {
    // Face the cloth inland (+Z) in either direction of racing. Check
    // both the pole's projected top and the full reach of the streamer.
    for (let at = 17; at < course.length - 12; at += 3) {
      const s = at
      if (course.surface(s) !== 'sand') continue
      const side = Math.cos(course.yaw(s)) > 0 ? -1 : 1
      if (duneEdge(course, s, side) > 0.05) continue
      const f = course.frame(s, side * (course.width(s) + 4.4))
      if (!offRoad(f.x, f.z - 3.4, 1.52) || !offRoad(f.x, f.z, 1.52) || !offRoad(f.x, f.z + 3.7, 0.62)) continue
      props.push({ x: f.x, z: f.z, radius: 1.19 })
      if (f.z < -34) {
        b.part('tube', red, f.x, 0.14, f.z, 0.86, 0.42, 0.86)
        b.part('taper', white, f.x, 0.53, f.z, 0.71, 0.51, 0.71)
      }
      b.part('tube', ink, f.x, 2.15 + f.y / 2, f.z, 0.104, 4.61 + f.y, 0.104)
      trackside.push({
        s,
        draw(batch, clock, _volume, raceTime) {
          batch.push(f.x, f.y, f.z)
          windsock(batch, course, s, clock, raceTime)
          batch.pop()
        },
      })
      at += 35
    }
    for (let s = 19; s < course.length - 12; s += 14) {
      if (course.surface(s) === 'sand') mark(s, Math.sign(course.sandLine(s)), () => windbreak(b))
    }
  }
  if (stage === 4) {
    const random = randomSource(135)
    // Check both the roots and the projection of the crown. Neither
    // should hide a rider on the next bend, even in the reverse direction.
    for (const [x, z, k, snag] of [
      [-38, -7, 0.95, 0],
      [-31, -13, 0.69, 1],
      [-15, -16, 0.52, 1],
      [29, -15, 0.55, 0],
      [50, -0.5, 0.79, 0],
      [58, 14, 1.07, 1],
      [-59, 6, 1.38, 0],
      [-58, -18, 1.1, 1],
      [-34, 14, 0.8, 0],
      [-28, 17, 0.48, 1],
      [2, 17, 0.6, 0],
      [32, 17, 0.51, 1],
      [40, 17, 0.63, 0],
      [27, -34, 0.98, 0],
      [-12, -34, 0.74, 1],
      [-37, -35, 1.08, 0],
      [13, 41, 0.94, 0],
      [-45, 40, 1.28, 1],
      [44, 41, 1.05, 0],
    ]) {
      if (!offRoad(x, z, 1.9 * k) || !offRoad(x, z - 3.8 * k, 3.1 * k)) continue
      willow(b, x, z, k, !!snag)
      props.push({ x, z, radius: 2.2 * k })
    }
    for (const bog of course.bogs) {
      for (const side of [-1, 1]) {
        mark(bog.start, side, () => tideGauge(b, false))
        mark(bog.end - 4, side, () => tideGauge(b, true))
        for (let s = bog.start + 5; s < bog.end - 7; s += 7) mark(s, side, () => cattails(b))
      }
    }
    const free = (x: number, z: number, r: number) =>
      offRoad(x, z, r) && !props.some((p) => Math.hypot(x - p.x, z - p.z) < r + p.radius)
    for (let s = 4; s < course.length; s += 2.8)
      for (const side of [-1, 1]) {
        const f = course.frame(s, side * (course.width(s) + 1.72))
        const x = f.x,
          z = f.z
        if (f.bend * side > 0.09 || !offRoad(x, z, 1.44)) continue
        if (course.inBog(s, 5) && free(x, z, 1.43)) {
          const far = course.frame(s, side * (course.width(s) + 3.64))
          if (free(far.x, far.z, 1.42)) {
            trackside.push(frog(b, s, x, z, -f.yaw - (side * Math.PI) / 2))
            props.push({ x, z, radius: 2.1 })
            continue
          }
        }
        if (random() < 0.54) reeds(b, random, x - 0.78, z - 0.29)
      }
  }
  if (stage === 5) {
    for (const [i, sector] of course.segments.entries()) {
      if (sector.surface !== 'ice') continue
      const end = course.segments[i + 1]?.start ?? course.length
      for (let s = sector.start + 5; s < end - 4; s += 7) {
        mark(s, Math.sign(course.snowLine(s)), () => b.part('rock', '#eef9ff', 0, -0.18, 0, 2.12, 0.87, 0.93))
      }
    }
  }
  return props
}
