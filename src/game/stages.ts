import { lowerWacker, park } from './riverfront.ts'
import { aqua, rose } from '../palette.ts'
import type { Surface } from './course.ts'

// Each stop is an original sprint circuit. Distances for the timing gates,
// surface changes and obstacles are measured on the finished spline.
export const stages = [
  {
    name: 'Cowbell County',
    region: 'Wisconsin',
    weather: 'Clear',
    color: aqua,
    tip: 'Two flyovers. Run left or ride right.',
  },
  {
    name: 'Citadel Grind',
    region: 'Namur',
    weather: 'Rain',
    color: rose,
    tip: 'Run the wall. Brake for the switchbacks.',
  },
  {
    name: 'Jingle Cross',
    region: 'Iowa City',
    weather: 'Sunset',
    color: aqua,
    tip: 'Climb Krumpit. Sprint through the sand barn.',
  },
  {
    name: 'Dune Patrol',
    region: 'Koksijde',
    weather: 'Wind',
    color: rose,
    tip: 'Follow tire tracks. Run the Sand Ladder.',
  },
  {
    name: 'Blackwater',
    region: 'Dendermonde',
    weather: 'Mist',
    color: aqua,
    tip: 'Brake before muddy turns. Remount on yellow.',
  },
  {
    name: 'Frostbite Pass',
    region: 'Val di Sole',
    weather: 'Snow',
    color: rose,
    tip: 'Turn on packed snow. Glide on ice.',
  },
  {
    name: 'Montrose Cross',
    region: 'Chicago',
    weather: 'Overcast',
    color: aqua,
    tip: 'Sprint in loose sand. Carry if slow.',
  },
  {
    name: 'CrossVegas',
    region: 'Las Vegas',
    weather: 'Night',
    color: rose,
    tip: 'Run High Roller. Brake for the $77 triple.',
  },
  {
    name: 'Hoogerheide',
    region: 'Noord-Brabant',
    weather: 'Winter Sun',
    color: '#ff7629',
    tip: 'Brake for the big tree. Run all 36 steps.',
  },
] as const
export type Weather = (typeof stages)[number]['weather']

export interface Span {
  name: string
  fullStairs?: boolean
  // A continuous, step-free riding surface. Grade drops toward the apex.
  bank?: number
  node: number
  offset?: number
  under?: number
  height: number
  // Metres on the way up, across the top and down the other side.
  climb: number
  table: number
  descent: number
}
export interface Layout {
  // World x, z, height, half width. Each landmark below indexes this list.
  nodes: [number, number, number, number][]
  sectors: [number, Surface][]
  boards: number
  boardOffset?: number
  // Gaps are measured between the centres of the planks, in race metres.
  boardGaps?: number[]
  // Survey points at the two valleys and the summit.
  hill?: {
    name: string
    start: number
    crest: number
    end: number
    // Symmetric flights measured from the crest, or one flight from the front valley.
    stairs?: number | 'front'
    stepCount?: number
    fullStairs?: boolean
  }
  beach?: [number, number]
  sandBarn?: [number, number]
  grove?: [number, number, number]
  bends?: number[]
  flyovers?: Span[]
  bogs?: [number, number][]
  // Node, distance past node, lateral offset from the centre.
  launches?: [number, number, number][]
  // Start node, end node, grade toward the right in the forward direction.
  traverses?: [number, number, number][]
}

// Scheldeweg runs at 85° on the survey. Turn the whole venue once so the
// bunch launches to the right, 13° above horizontal, under a steady camera.
export const brabantYaw = (98 * Math.PI) / 180
const cos = Math.cos(brabantYaw)
const sin = Math.sin(brabantYaw)
export function brabantPoint(east: number, south: number) {
  return { x: east * cos + south * sin, z: south * cos - east * sin }
}

export const layouts: (Layout | undefined)[] = [
  undefined, // County has a grade-separated crossing and a custom deck profile.
  {
    // The wall drops through a string of hairpins. Across the moat the lower
    // lane goes under the drawbridge before the run up to the fortress.
    nodes: [
      [-19, 26, 0, 6.7],
      [-3, 26, 0, 6.7],
      [14, 23, 0.3, 5.3],
      [31, 26, 0.4, 5.7],
      // Uphill switchbacks, also the descent on the reverse route.
      [48, 25, 5, 4.7],
      [59, 17, 8.6, 3.95],
      [56, 8, 11, 4.25],
      [44, -1, 14.7, 4.3],
      [46, -12, 17.5, 4],
      [58, -19, 21.4, 4.65],
      [59, -31, 25.6, 4.5],
      [42.5, -41, 32, 4.45],
      // Descending the other face of the summit.
      [28, -45, 28.6, 5],
      [16, -46, 25.3, 4.3],
      [9, -39, 23.3, 3.98],
      [16, -31.5, 21.4, 4.35],
      [26, -31, 18.6, 4.5],
      [33, -24, 16.6, 3.82],
      [27, -17, 14.7, 4.4],
      [18, -17, 12.4, 4.35],
      [11.4, -10, 10.4, 3.85],
      [17, -3, 8.4, 4.4],
      [23, 3, 6.3, 4.1],
      [20, 10, 4.5, 3.75],
      [10, 8, 2.2, 5],
      [-1, 1, 5, 4.4],
      [-5, -13, 10.1, 4.28],
      [-14, -26, 14.8, 4.5],
      [-30, -26, 9.1, 4.7],
      [-45, -19, 3.5, 5.45],
      [-51, -9, 0, 4.75],
      [-47, -1, 0, 4.2],
      [-35, 7, 0, 4],
      [-22, 14.8, 0, 4.35],
      [-12, 13, 0.9, 4.2],
      [-12, 2, 0, 4.2],
      [-22, -0.6, 0, 4.45],
      [-35, 7, 0, 4.2],
      [-47, 15, 0, 4.3],
      [-49, 24, 0, 4.6],
      [-31, 26, 0, 6.7],
    ],
    sectors: [
      [0, 'dirt'],
      [3, 'grass'],
      [6, 'cobbles'],
      [10, 'mud'],
      [12, 'dirt'],
      [23, 'water'],
      [24, 'grass'],
      [29, 'mud'],
      [31, 'grass'],
      [33, 'dirt'],
      [35, 'cobbles'],
      [39, 'dirt'],
    ],
    boards: 1,
    boardOffset: 16,
    hill: { name: 'The Wall', start: 3, crest: 11, end: 24, stairs: 23, fullStairs: true },
    bends: [5, 8, 14, 17, 20, 23],
    bogs: [[29, 31]],
    traverses: [[24, 29, 0.44]],
    flyovers: [{ name: 'Drawbridge', node: 37, under: 32, height: 7.35, climb: 14, table: 11, descent: 14 }],
  },
  {
    // Iowa City. Condensed from the 2017 World Cup loop at the Johnson County Fairgrounds.
    nodes: [
      // Cross the north lawn diagonally. Sweep right around the silos,
      // then left to straighten up for the planks and the double pit.
      [37.8, -36.5, 0, 6.7],
      [45.3, -34.1, 0, 6.6],
      [49.6, -32.2, 0, 5.7],
      [53.1, -26.2, 0, 5],
      [51, -19.2, 0, 4.85],
      [44.4, -12.8, 0, 4.95],
      [38.8, -6.4, 0, 5.2],
      [37.2, 0.3, 0, 5.3],
      [37.2, 7.9, 0, 5.3],
      [37.2, 20.6, 0, 4.8],
      [35.6, 30.9, 0, 4.3],
      [28.5, 37.2, 0, 4.1],
      [17.4, 34.8, 0, 4.7],
      [4.8, 38, 0, 4.9],
      [-6.3, 39.6, 0, 4],
      [-11.1, 34.8, 0, 3.85],
      // Cross the sand return on the first deck, then turn west for Krumpit.
      [-7.9, 29.3, 0, 4],
      [0, 26.1, 0, 4.3],
      [3.2, 19, 0, 4.3],
      [3.2, 9.5, 0, 4],
      [3.2, 0.8, 0, 4.2],
      // Ride the first spur. Dip back down to the foot of the main climb.
      [0.8, -5.5, 0, 4.7],
      [-8.7, -10.3, 2.7, 4.7],
      [-12.7, -19.8, 6.2, 4.3],
      [-19, -23.8, 7.7, 3.9],
      [-24.6, -17.4, 6, 4.2],
      [-24.6, -10.6, 2.3, 4.2],
      // Climb Krumpit's east shoulder, then ride the grassy horseshoe.
      [-30.8, -5.1, 1.8, 3.85],
      [-36.1, -11.4, 5.1, 4.1],
      [-37.1, -25.8, 10.8, 4.5],
      [-33.8, -38.6, 15.6, 4.5],
      [-34.5, -51.2, 21.4, 4.2],
      [-39.2, -62.3, 27.8, 4.25],
      [-48.7, -66.6, 30, 4.35],
      // Down the exposed west face, then sweep back towards the mud.
      [-58.9, -62.1, 27.6, 4.3],
      [-63.7, -51.1, 21.8, 4.5],
      [-62.8, -38.4, 16.6, 4.7],
      [-57.3, -28.2, 12.1, 4.6],
      [-50.5, -19.4, 7.4, 4.5],
      [-49.8, -8.3, 3.4, 4.7],
      // One last off-camber pass. The low line collects mud.
      [-50.7, 4, 1.2, 4.2],
      [-45.9, 9.5, 3, 3.9],
      [-39.6, 4.8, 6.1, 3.9],
      [-33.3, 7.1, 7, 3.9],
      [-33.3, 14.3, 5.8, 3.9],
      [-38.8, 21.4, 3.3, 4.4],
      [-36.4, 28.5, 0.9, 4.2],
      [-29.3, 27.7, 0, 4],
      // Through the sand barn and under the Show Ring flyover.
      [-26.9, 20.6, 0, 4],
      [-24.6, 12.7, 0, 3.9],
      [-20.6, 9.5, 0, 4.1],
      [-6.1, 9.5, 0, 4.1],
      [3.2, 9.5, 0, 4.2],
      [13.5, 9.5, 0, 4.5],
      [19.8, 5.5, 0, 4.3],
      // Back over the pedestrian gate to the north lawn switchbacks.
      [20.6, -2.4, 0, 3.9],
      [16.6, -9.5, 0, 4.2],
      [8.7, -14.3, 0, 4],
      [0, -19.8, 0, 3.9],
      [-4, -27.7, 0, 3.9],
      [-4, -35.6, 0, 3.9],
      [1.6, -40.4, 0, 3.9],
      [7.1, -36.4, 0, 4],
      [7.9, -28.5, 0, 3.9],
      [13.5, -23.8, 0, 3.9],
      [19, -27.7, 0, 3.85],
      [19.8, -34.8, 0, 3.85],
      [25.2, -39.8, 0, 4.2],
      [30.3, -38.9, 0, 6.4],
    ],
    sectors: [
      [0, 'dirt'],
      [11, 'grass'],
      [16, 'dirt'],
      [21, 'grass'],
      [25, 'dirt'],
      [31, 'grass'],
      [35, 'dirt'],
      [40, 'grass'],
      [46, 'dirt'],
      [49, 'sand'],
      [51, 'dirt'],
      [54, 'grass'],
      [59, 'dirt'],
      [61, 'grass'],
      [67, 'cobbles'],
    ],
    boards: 8,
    boardOffset: 3.5,
    hill: { name: 'Mount Krumpit', start: 27, crest: 33, end: 40 },
    traverses: [[41, 45, 0.32]],
    sandBarn: [50, 51],
    launches: [
      [13, 0, -2.4],
      [22, 0, 2.4],
      [25, 0, -2.4],
      [38, 5, 2.4],
      [47, 0, 2.4],
      [66, 0, 2.4],
    ],
    flyovers: [
      { name: 'Show Ring', node: 19, under: 52, height: 5.4, climb: 11, table: 11, descent: 11 },
      { name: 'North Gate', node: 57, height: 5.25, climb: 11, table: 8, descent: 11 },
    ],
  },
  {
    // Dune crests, rippled strand, a short wade and a lee-side sprint.
    nodes: [
      [-6, 26, 0, 6.7],
      [5, 25, 0, 6.7],
      [10, 19, 1, 4.95],
      [10, 1, 4.7, 4.75],
      [18, -7, 0.3, 4.45],
      [25, 0, 1.7, 4.7],
      [25, 17, 4.5, 5.1],
      [34, 25, 0, 5.1],
      [46, 22, 0, 5.45],
      [51, 9, 0, 5.25],
      [49, -10, 4.1, 5.1],
      [40, -24, 0.1, 5.6],
      [22, -25, 0, 6.3],
      [0, -23, 0, 6.4],
      [-22, -26, 0, 6.1],
      [-42, -23, 0.8, 5.45],
      [-51, -11, 2.8, 4.7],
      [-49, 10, 4.7, 5],
      [-42, 18, 0, 4.16],
      [-36, 12, 1.5, 4.2],
      [-37, -2, 4.4, 4.48],
      [-27, -10, 6.4, 4.7],
      [-16, -8, 8.2, 5.25],
      [-10, 2, 12, 4.77],
      [-17, 11, 7.4, 4.25],
      [-26, 17, 3.6, 4.57],
      [-23, 25, 0, 4.15],
    ],
    sectors: [
      [0, 'dirt'],
      [2, 'sand'],
      [7, 'grass'],
      [8, 'sand'],
      [14, 'water'],
      [15, 'sand'],
      [18, 'dirt'],
      [19, 'sand'],
      [25, 'dirt'],
    ],
    boards: 12,
    boardOffset: 8,
    hill: { name: 'Sand Ladder', start: 18, crest: 23, end: 26, stairs: 14, fullStairs: true },
    flyovers: [{ name: 'Storm Pier', node: 10, height: 7.6, climb: 15, table: 7, descent: 14 }],
  },
  {
    // Dendermonde. The dyke crosses the low course twice. Between the
    // crossings a single grandstand hill rises out of the polder.
    nodes: [
      [-18, 26, 0, 6.7],
      [-1, 26, 0, 6.7],
      [10, 26, 0, 6.4],
      [25, 26, 0.35, 5.5],
      [36, 19, 0.55, 4.95],
      [34, 9, 0, 4.65],
      [22, 6, 0, 5.1],
      [10, 9, 0, 5.25],
      [-3, 6, 0, 5],
      [-18, 9, 0, 4.9],
      [-31, 4, 0, 4.6],
      [-27, -6, 0.5, 4.65],
      [-8, -8, 0, 5.1],
      [9, -7.5, 0, 5],
      // Four rollers, then under the east bridge. The pasture hooks
      // back around onto the deck and sets up the run at the mound.
      [15, -7.5, 0, 4.6],
      [18.5, -7.5, 0.8, 4.5],
      [22, -7.5, 0, 4.4],
      [25.5, -7.5, 0.8, 4.4],
      [29, -7.5, 0, 4.4],
      [32.5, -7.5, 0.8, 4.4],
      [36, -7.5, 0, 4.4],
      [39.5, -7.5, 0.8, 4.4],
      [43, -7.5, 0, 4.4],
      [51, -7.5, 0, 4.4],
      [63, -7.5, 0, 4.3],
      [74, 6, 0, 4.3],
      [73, 23, 0, 4.25],
      [61, 31, 0, 4.3],
      [51, 23, 0, 4.25],
      [51, -7.5, 0, 4.25],
      [51, -38, 0, 4.35],
      [41, -42, 0, 4.15],
      [36, -30, 0, 4],
      [30, -23, 0, 4.3],
      // A straight, full-width flight. The far lip is clear to remount.
      [22, -27, 0, 5.25],
      [18, -29.5, 2.35, 5.25],
      [6, -37, 11.85, 5.25],
      [2, -39.5, 14.2, 5.25],
      [-3, -43, 14, 4.65],
      // Sand spills over the back. Two opposing, off-camber chutes
      // double back across the flank to the foot of the staircase.
      [-11, -52, 9.2, 4.25],
      [-23, -55, 7.5, 4.1],
      [-31, -47, 6.85, 3.9],
      [-25, -39, 6, 4],
      [-13, -31, 4.5, 3.9],
      [-16, -21, 3.3, 3.85],
      [-29, -22, 1.9, 4.15],
      [-43, -33, 0, 4.5],
      // Over the west bridge and through the far bog, then hammer the
      // cobbled hook back under the deck into the final meadow.
      [-65, -35, 0, 4.35],
      [-87, -35, 0, 4.4],
      [-106, -44, 0, 4.4],
      [-111, -59, 0, 4.55],
      [-102, -71, 0, 5.1],
      [-85, -74, 0, 5.4],
      [-66, -70, 0, 5.1],
      [-47, -72, 0, 4.95],
      [-38, -62, 0, 4.35],
      [-49, -52, 0, 4.45],
      [-65, -48, 0, 4.4],
      [-65, -35, 0, 4.3],
      [-65, -22, 0, 4.4],
      [-74, -16, 0, 4.15],
      [-76, -6, 0, 4.1],
      [-69, 0, 0, 4.1],
      [-61, -6, 0, 4.2],
      [-51, -6, 0, 4.4],
      [-48, 7, 0, 4.85],
      [-55, 17, 0, 4.65],
      [-50, 25, 0, 5.4],
      [-34, 26, 0, 6.7],
    ],
    sectors: [
      [0, 'asphalt'],
      [2, 'mud'],
      [5, 'water'],
      [6, 'mud'],
      [10, 'grass'],
      [11, 'dirt'],
      [22, 'grass'],
      [25, 'mud'],
      [27, 'grass'],
      [33, 'dirt'],
      [38, 'sand'],
      [41, 'mud'],
      [46, 'grass'],
      [50, 'water'],
      [51, 'mud'],
      [54, 'cobbles'],
      [57, 'grass'],
      [63, 'mud'],
      [66, 'asphalt'],
    ],
    boards: 12,
    boardOffset: 5,
    bogs: [
      [7, 9],
      [51, 54],
      [64, 66],
    ],
    hill: { name: 'De Bult', start: 34, crest: 37, end: 46, stairs: 'front', stepCount: 32, fullStairs: true },
    traverses: [
      [39, 42, 0.32],
      [43, 45, -0.35],
    ],
    flyovers: [
      { name: 'Schelde', node: 29, under: 23, height: 5.6, climb: 12, table: 13, descent: 13 },
      { name: 'Dender', node: 47, under: 58, height: 5.3, climb: 12, table: 13, descent: 12 },
    ],
  },
  {
    // The ski jump links the first two ice fields. Higher up, the
    // second stair climb drops into a winding blue run.
    nodes: [
      [-14, 26, 0, 6.7],
      [0, 26, 0, 6.7],
      [13, 24, 1.1, 5.9],
      [26, 20, 2, 4.7],
      [40, 26, 0, 5.2],
      [50, 18, 0, 4.8],
      [45, 6, 0.25, 5.1],
      [27, 3, 2.2, 4.9],
      [23, -7, 1, 4.8],
      [33, -13, 0, 4.6],
      [47, -14, 0, 4.75],
      [54, -34, 0, 4.62],
      // Uphill switchbacks, also the descent on the reverse route.
      [45, -49, 5.6, 5.1],
      [30, -55, 10, 5.4],
      [17, -51, 12, 4.1],
      [19, -41, 13.5, 4.45],
      [25, -33.5, 14.6, 3.94],
      [18, -25.75, 15.7, 4.22],
      [9, -28, 16.8, 3.95],
      [3.65, -17, 19.1, 4.48],
      [6, 5, 23, 4.7],
      // Descending the other face of the summit.
      [-7, 10, 19.4, 4.15],
      [-18, 2, 15.9, 4.12],
      [-16, -9, 13.15, 4.25],
      [-8, -18, 11.2, 3.8],
      [-16, -26, 9.6, 4.32],
      [-29, -25, 7.45, 3.9],
      [-35, -39, 3.3, 4.08],
      [-46, -41, 0, 4.9],
      [-53, -26, 0, 5.6],
      [-54, -10, 0, 5.6],
      [-45, -2, 0, 5.4],
      [-33, 1, 1, 5.4],
      [-31, 10, 0, 4.95],
      [-44, 16, 0, 4.06],
      [-43, 25, 0, 4.25],
      [-30, 26, 0, 6.7],
    ],
    sectors: [
      [0, 'snow'],
      [2, 'ice'],
      [7, 'snow'],
      [8, 'ice'],
      [15, 'snow'],
      [21, 'ice'],
      [25, 'snow'],
      [30, 'ice'],
      [35, 'snow'],
    ],
    boards: 28,
    // Clear the exit of the last switchback before the pair of hops.
    boardOffset: 13,
    hill: { name: 'Blue Run', start: 11, crest: 20, end: 28, stairs: 20 },
    bends: [14, 16, 18, 22, 24, 26],
    flyovers: [{ name: 'Ski Jump', node: 7, offset: -8, height: 8.9, climb: 17, table: 7, descent: 16 }],
  },
  {
    // The paved start funnels onto the grass. Swing around Cricket Hill,
    // cross the beach along the lake and wind back through the tent rows.
    nodes: [
      [0, 26, 0, 6.7],
      [11, 26, 0, 6.7],
      [18, 26, 0, 6.7],
      [25, 23, 0.75, 4.8],
      [29, 13, 0.35, 5.2],
      [37, 11, 0, 5.15],
      [43, 20, 2.55, 4.37],
      [53, 25.9, 5.7, 3.95],
      [59, 17, 8.15, 4.17],
      [66, 5, 10, 4.8],
      [59, -5, 8, 4.32],
      [46, -10, 5.6, 3.9],
      [48, -20, 3.65, 4.16],
      [50, -28, 1.45, 3.96],
      [42, -33, 0, 5.45],
      // Both directions get 17 metres of grass to line up for the two sand bends.
      [25, -33, 0, 5.9],
      [15, -34.6, 0, 6.1],
      [6, -35.5, 0, 5.35],
      [-8, -33, 0, 6.5],
      [-22, -30.5, 0, 5.35],
      [-31, -31.4, 0, 6.1],
      [-41, -33, 0, 5.9],
      [-58, -33, 0, 5.45],
      [-66, -30, 0, 5.15],
      [-69, -22, 0, 4.7],
      [-64, -14, 0, 4.95],
      [-51, -12, 0, 5.1],
      [-31, -12, 0, 5.1],
      [-13, -13, 0, 5.15],
      [4, -13, 0, 5.6],
      [16, -8, 0, 4.65],
      [16, 4, 0, 4.85],
      [7, 7, 0.9, 5.15],
      [-6, 4, 0, 5.4],
      [-17, 8, 0.6, 5.21],
      [-31, 3, 0, 5.15],
      [-45, 4, 0.75, 4.65],
      [-51, 12, 0, 5.1],
      [-45, 21, 0.5, 5.35],
      [-34, 22, 0.1, 5.05],
      [-26, 19.8, 0.75, 4.8],
      [-18, 26, 0, 6.7],
      [-11, 26, 0, 6.7],
    ],
    sectors: [
      [0, 'cobbles'],
      [2, 'grass'],
      [15, 'sand'],
      [21, 'grass'],
      [22, 'cobbles'],
      [26, 'grass'],
      [29, 'cobbles'],
      [32, 'grass'],
      [35, 'cobbles'],
      [37, 'grass'],
      [41, 'cobbles'],
    ],
    boards: 27,
    boardOffset: 6,
    hill: { name: 'Cricket Hill', start: 5, crest: 9, end: 14 },
    traverses: [[7, 12, 0.36]],
    beach: [15, 21],
  },
  {
    // The fairground climbs the east berm, drops into the watered chute
    // and opens onto the fire straight. Two loops share the infield.
    nodes: [
      [0, 26, 0, 6.7],
      [16, 26, 0, 6.7],
      [31, 26, 0, 5.95],
      [42, 25, 0.5, 5.25],
      [54, 21, 2.3, 4.7],
      [62, 10, 5.1, 4.8],
      [62, -5, 9.55, 4.45],
      [53, -15, 14.5, 4.34],
      [42, -10, 12.75, 4.45],
      [43, 2, 5.85, 4.95],
      [34, 10, 1.45, 5.65],
      [24, 5, 0, 4.65],
      [22, -9, 0, 4.25],
      [30, -22, 0.9, 4.55],
      [26, -33, 0, 5.1],
      [14, -37, 0, 5.4],
      [1, -37, 0, 5.4],
      [-10, -37, 0, 5.4],
      [-21, -37, 0, 5.4],
      [-36, -37, 0, 5.4],
      [-44, -37, 0, 5.15],
      [-57, -36, 0, 4.72],
      [-67, -29, 0, 4.4],
      // The boards sweep around the outside of the western turn.
      [-60, -23, 0, 4.5],
      [-52, -18, 0, 4.6],
      [-45.4, -12.5, 0, 4.65],
      [-43, -5, 0, 4.65],
      [-45, 3, 0, 4.65],
      [-51, 9, 0, 4.65],
      [-59, 11, 0, 4.6],
      [-67, 10, 0, 4.4],
      [-74, 3, 0, 4.25],
      [-71, -3, 0, 4.25],
      [-64, -5, 0, 4.52],
      [-55, -5, 0, 4.55],
      // Dive under the turn, then run the full-width High Roller steps.
      [-43, -5, 0, 4.55],
      [-28, -5, 0, 4.5],
      [-22, -5, 0, 4.5],
      [-11, -5, 0, 4.5],
      [1, -5, 0, 4.6],
      [9, -10, 0, 4.55],
      [8, -18, 0, 4.45],
      [0, -23, 0, 4.6],
      [-8, -19, 0, 4.5],
      [-11, -12, 0, 4.45],
      // Return under the staircase landing and out onto the casino road.
      [-11, -5, 0, 4.45],
      [-14, 4, 0, 4.6],
      [-25, 10, 0, 4.55],
      [-26, 20, 0, 4.45],
      [-18, 25, 0, 5.6],
      [-11, 26, 0, 6.7],
    ],
    sectors: [
      [0, 'cobbles'],
      [2, 'dirt'],
      [5, 'grass'],
      [8, 'mud'],
      [11, 'cobbles'],
      [20, 'sand'],
      [22, 'dirt'],
      [30, 'cobbles'],
      [36, 'dirt'],
      [40, 'grass'],
      [42, 'water'],
      [44, 'cobbles'],
    ],
    boards: 16,
    boardOffset: 1.25,
    boardGaps: [9.75, 9.75],
    hill: { name: 'Snake Eyes', start: 2, crest: 7, end: 11 },
    traverses: [[8, 10, 0.26]],
    flyovers: [
      { name: 'Velodrome', node: 26, under: 35, height: 8, climb: 19, table: 15, descent: 19, bank: 0.39 },
      { name: 'High Roller', node: 38, under: 45, height: 7.25, climb: 15, table: 12, descent: 15, fullStairs: true },
    ],
  },
  {
    nodes: [
      // A long Scheldeweg sprint feeds the De Wal bridge.
      [37.5, -25.5, 0, 6.7],
      [38.7, -14, 0.3, 6.6],
      [37.75, -6, 1.2, 5.9],
      [37.8, 2.1, 1.4, 5.1],
      [39.6, 10.6, 1.3, 4.4],
      [42.5, 21.45, 1, 4.35],
      // Loop past the far end of pit row before doubling back between the tents.
      [43.5, 29, 0.6, 4.35],
      [47.9, 34.2, 0.65, 4.58],
      [53.6, 37.8, 1.1, 4.48],
      [55.8, 44.8, 1.6, 4.45],
      [51.2, 50.2, 1.15, 4.4],
      [44.2, 50.1, 0.67, 4.3],
      [37.4, 45.6, 0.48, 4.65],
      [30.2, 41.4, 1, 4.45],
      [26.4, 31.7, 1.5, 4.2],
      // Climb into Koepelbos and pinch in between the orange blazes.
      [26.4, 18.5, 2.2, 4.3],
      [22, 11.4, 4.4, 4.24],
      [13.6, 12.7, 6.4, 3.72],
      [11.8, 18.35, 6.2, 3.3],
      [13.46, 24.55, 6.1, 2.66],
      // Give the twelve stems of the Apostelenboom room inside the hairpin.
      [11.4, 31.7, 5.9, 3.15],
      [9.2, 37.3, 5.9, 3.74],
      [3.5, 39.6, 5.9, 3.84],
      [-2.1, 37.3, 5.9, 3.8],
      [-4.4, 31.7, 5.9, 3.25],
      // Thread the trees, then take the wider outside loop to pass.
      [-5.45, 26.2, 5.65, 2.86],
      [-3.6, 20.6, 5.1, 2.88],
      [-11.4, 15.3, 3, 3.92],
      [-18.8, 20.8, 1.9, 3.32],
      [-19.7, 25.9, 1.7, 3.1],
      [-16.6, 31.7, 1.55, 2.63],
      [-21.4, 38.8, 3.4, 3.82],
      [-24.8, 45.7, 5.4, 4.25],
      [-31.3, 48.9, 6.3, 4.3],
      [-37.8, 45.9, 6.85, 4.05],
      [-39.8, 39.3, 7.07, 3.37],
      [-36.4, 32.3, 7.55, 3.52],
      [-28.4, 24.7, 9.4, 2.81],
      // Two quick changes of direction as the trail drops into the meadow.
      [-31.2, 19.1, 8.3, 3.25],
      [-36.4, 16.7, 6.7, 2.78],
      [-37.4, 12.22, 5.6, 3.18],
      [-34.96, 7.97, 3.9, 3.82],
      [-34.3, 0.9, 1.8, 4.35],
      // Paired planks on the short grass, then a traverse above the mud.
      [-25.5, -0.9, 1.6, 4.6],
      [-13.2, 1.8, 2.2, 4.45],
      [-2.6, 0.9, 3.4, 4.1],
      [5.3, 0, 4.1, 3.95],
      [9.7, -6.2, 3.8, 3.85],
      [4.4, -12.3, 2.2, 4],
      [-5.3, -11.4, 1.5, 4.2],
      // The muddy S bends switch the racing line from tape to tape.
      [-14.6, -15.3, 2.1, 4.35],
      [-22, -19.6, 3.95, 4.31],
      [-29.1, -14.7, 5.44, 4.2],
      [-36.3, -11.65, 4.52, 3.85],
      [-42.7, -15.6, 2.61, 4.04],
      [-49.2, -17.3, 1.61, 4.25],
      [-54.5, -13, 1.43, 3.92],
      // Firm ground around the far hairpin and down the back straight.
      [-60.3, -10.8, 2.36, 4.28],
      [-67.45, -14, 3.2, 4.45],
      [-67.55, -22.3, 2.3, 4.18],
      [-62.4, -27.5, 1.25, 4.35],
      [-54.4, -29, 0.45, 4.6],
      [-43.9, -30.6, 0, 4.6],
      [-35.2, -30.8, 0, 4.6],
      [-25.5, -31, 0, 4.4],
      // The approach becomes the off-camber descent in reverse.
      [-16.3, -31.2, 0.8, 4.35],
      [-8.1, -32.4, 2.33, 4.2],
      [-2, -38.8, 3.61, 4.13],
      [0, -47.3, 4.48, 4.16],
      [0, -57.5, 6.45, 4.28],
      [0, -68.8, 10.2, 4.1],
      [2.6, -76.7, 13.15, 4],
      // Stairway to Heaven. Finish the treads before the ground tilts away.
      [9.7, -79.3, 14.4, 4.05],
      [15.8, -75.8, 13, 4.15],
      [18.5, -67.9, 10.1, 4.4],
      // The inside of the downhill left is high. Settle the bike for the finish.
      [18.65, -58.75, 7.1, 4.32],
      [20.9, -51.4, 5.56, 4.15],
      [28, -48.8, 3.27, 4.27],
      [34.4, -45.4, 1.48, 4.62],
      [36.4, -38.8, 0.2, 5.63],
    ].map(([east, south, height, width]) => {
      const { x, z } = brabantPoint(east, south)
      return [x, z, height, width]
    }),
    sectors: [
      [0, 'cobbles'],
      [5, 'grass'],
      [16, 'dirt'],
      [26, 'grass'],
      [37, 'dirt'],
      [42, 'grass'],
      [50, 'mud'],
      [57, 'grass'],
      [61, 'dirt'],
      [65, 'grass'],
      [68, 'cobbles'],
      [75, 'grass'],
      [78, 'cobbles'],
    ],
    boards: 43,
    boardOffset: 5,
    hill: { name: 'Stairway to Heaven', start: 65, crest: 72, end: 79, stairs: 22, stepCount: 36, fullStairs: true },
    grove: [16, 22, 43],
    traverses: [
      [48, 50, 0.225],
      [65, 68, 0.24],
      [75, 77, 0.3],
    ],
    flyovers: [{ name: 'De Wal', node: 4, height: 6.6, climb: 14, table: 7, descent: 14 }],
  },
]

// This side race has its own venue, but no slot in the Cup or its unlocks.
export const alleyCat = {
  name: 'Alley Cat',
  region: 'Chicago',
  weather: 'Clear',
  color: aqua,
  tip: 'Four cash drops. Oil makes you skid on the next turn.',
} as const

// Save files, the track renderer and the photo album all use these IDs.
// Keep them independent of the order of cards and rounds.
export const montroseStage = 6
export const alleyStage = stages.length
export const raceStages = [...stages, alleyCat] as const

// Chicago streets use actual corners. Intermediate points only set elevation,
// opening width or a landmark on the same straight block.
export { lowerWacker }
export const riverStreets = [172, -170] as const
const [state, wells] = riverStreets
const lower = (x: number, y: number, z = lowerWacker.z): Layout['nodes'][number] => [x, z, y, lowerWacker.width]
const bridge = (x: number, direction: number): Layout['nodes'] => [
  [x, -direction * 27, 0, 4.55],
  [x, -direction * 13, 1.98, 4.55],
  [x, 0, 2.72, 4.55],
  [x, direction * 13, 1.98, 4.55],
  [x, direction * 27, 0, 4.55],
]
export const alleyLayout: Layout = {
  nodes: [
    [0, 172, 0, 6.7],
    [33, 172, 0, 6.7],
    [82, 172, 0, 4.6],
    [82, 120, 0, 4.6], // 3  Loading docks
    [152, 120, 0, 4.6],
    [152, 172, 0, 4.6],
    [182, 172, 0, 4.6],
    [182, 140, 0, 4.6],
    [244, 140, 0, 4.6], // 8  Printer's Row
    [244, 36, 0, 4.6],
    [state, 36, 0, 4.55],
    ...bridge(state, -1),
    [state, -52, 0, 4.6],
    [244, -52, 0, 4.6], // 17  River North
    [244, -144, 0, 4.6],
    [174, -144, 0, 4.6],
    [174, -112, 0, 4.6],
    [100, -112, 0, 4.6],
    [100, -62, 0, 4.6], // 22  Market
    [28, -62, 0, 4.6],
    [28, -144, 0, 4.6],
    [-14, -144, 0, 4.4],
    [-14, -104, 0, 4.4], // 26  Park gate
    [-34, -104, 0, 4.1],
    [-82, -144, 0, 4.1], // 28  Fountain walk
    [-142, -144, 0, 4.1],
    [-160, -144, 0, 4.4],
    [-178, -144, 0, 4.6],
    [-240, -144, 0, 4.6], // 32  Warehouse district
    [-240, -50, 0, 4.6],
    [wells, -50, 0, 4.55],
    ...bridge(wells, 1),
    [wells, 60, 0, 4.55],
    [lowerWacker.start - 14, 60, 0, 4.6],
    [lowerWacker.start - 14, lowerWacker.z, 0, 4.6],
    lower(lowerWacker.start, 0),
    lower(lowerWacker.entry, -8.4),
    lower(lowerWacker.middle, -11.6, 20),
    lower(lowerWacker.exit, -7.8),
    lower(lowerWacker.end, 0),
    [lowerWacker.end + 14, lowerWacker.z, 0, 4.6],
    [lowerWacker.end + 14, 78, 0, 4.6], // 49  Loop
    [-30, 78, 0, 4.6],
    [-30, 128, 0, 4.6],
    [-112, 128, 0, 4.6],
    [-112, 78, 0, 4.6],
    [-204, 78, 0, 4.6], // 54  Exchange
    [-204, 172, 0, 4.6],
    [-138, 172, 0, 4.6],
    [-138, 206, 0, 4.6],
    [-52, 206, 0, 4.6],
    [-52, 172, 0, 4.6],
    [-33, 172, 0, 6.7],
  ],
  sectors: [
    [0, 'cobbles'],
    [park.entry, 'dirt'],
    [park.exit, 'cobbles'],
  ],
  boards: park.walk,
  boardOffset: 32,
  boardGaps: [],
}

// Keep the bridge centres, first point of the descent and cash stops
// with the street survey. Drops are offsets along the following block.
export const alleyLandmarks = {
  bridges: [13, 37],
  descent: lowerWacker.node,
  drops: [
    [1, 9],
    [8, 52],
    [18, 34],
    [49, 40],
  ],
} as const

// Metres from the physical alley midpoint. Slicks have a lateral offset
// in metres and dumpsters sit on the inside (+1) or street (-1) wall.
export const cityBlocks = [
  {
    node: 3,
    reach: 34,
    offset: 17,
    halfLane: 2.85,
    hurdle: true,
    slicks: [],
    dumpsters: [
      [-14, 1],
      [14, -1],
    ],
  },
  {
    node: 8,
    reach: 47,
    offset: 26,
    halfLane: 3.45,
    hurdle: true,
    dumpsters: [[-32, 1]],
    slicks: [
      [-17, 1.1],
      [17, -1],
    ],
  },
  {
    node: 17,
    reach: 44,
    offset: 24,
    halfLane: 3.3,
    hurdle: false,
    dumpsters: [[-24, -1]],
    slicks: [
      [-13, -1],
      [13, 1],
    ],
  },
  {
    node: 22,
    reach: 35,
    offset: 18,
    halfLane: 3.3,
    hurdle: true,
    slicks: [],
    dumpsters: [
      [-17, -1],
      [17, 1],
    ],
  },
  {
    node: 32,
    reach: 45,
    offset: 22,
    halfLane: 2.9,
    hurdle: false,
    dumpsters: [[23, -1]],
    slicks: [
      [-12, 0.9],
      [12, -0.9],
    ],
  },
  { node: 54, reach: 45, offset: 25, halfLane: 3.4, hurdle: true, slicks: [[19, 1]], dumpsters: [[-22, -1]] },
] as const
