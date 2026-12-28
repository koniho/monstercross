import { gold } from '../palette.ts'

export const roster = [
  { name: 'Trackstand', color: '#ffdb22', trim: '#151d39', skin: '#c07951', bib: 17, marker: gold },
  { name: 'Jett', color: '#ed2346', trim: '#fff6de', skin: '#955139', bib: 1, marker: '#ff38a0' },
  { name: 'Mika', color: '#08c7e8', trim: '#1d2956', skin: '#f4b47c', bib: 23 },
  { name: 'Bonk', color: '#f87516', trim: '#4a2134', skin: '#e8a46a', bib: 88 },
  { name: 'Lola', color: '#ba62ff', trim: '#faf6d7', skin: '#c0845f', bib: 9 },
  { name: 'NEEKO', color: '#86ec32', trim: '#113751', skin: '#ffb385', bib: 42 },
  { name: 'Kit', color: '#ff55a7', trim: '#4a1744', skin: '#f8bf91', bib: 13 },
  { name: 'Diesel', color: '#2d60ee', trim: '#eaf8ff', skin: '#f4aa79', bib: 65 },
]
export const playable: readonly number[] = [0, 1, 3]
export const alleyHost = 5
// Race IDs follow the player, so their chosen courier trades places with Trackstand.
export const avatarFor = (id: number, player: number) => (id === 0 ? player : id === player ? 0 : id)
export const prizes = [350, 265, 210, 170, 140, 120, 100, 85]
export const points = [15, 12, 10, 8, 6, 4, 2, 1]

// The order is shared by the shop, saved levels and the race simulation.
export const part = { wheels: 0, drivetrain: 1, fitness: 2, skills: 3, drink: 4 } as const
export const equipment = [
  { name: 'Monster Wheels', cost: 110 },
  { name: 'Drivetrain', cost: 105 },
  { name: 'Fitness', cost: 145 },
  { name: 'Skills', cost: 120 },
  { name: 'Crossed Heart', cost: 45 },
]
