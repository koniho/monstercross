import { wrap } from './math.ts'
import { trainingStage } from './profile.ts'
import { circuit } from './season.ts'
import { alleyStage, montroseStage } from './stages.ts'

// Left/right follows the numbered itinerary. Up/down jumps to the
// corresponding card in the other row. Only series rounds get numbers.
const across = circuit.length / 2
export const stageColumns = across + 2
export const stageCards = [
  { id: trainingStage, col: 0, row: 0, round: 0 },
  ...circuit.map((id, i) => ({ id, col: 1 + (i % across), row: Math.floor(i / across), round: i + 1 })),
  { id: alleyStage, col: across + 1, row: 0, round: 0 },
  { id: montroseStage, col: 0, row: 1, round: 0 },
]

export function navigateStages(stage: number, step: number, vertical: boolean) {
  const slot = stageCards.findIndex((card) => card.id === stage)
  if (!vertical) return stageCards[wrap(slot + step, stageCards.length)].id
  if (stage === alleyStage) return circuit[step < 0 ? across - 1 : circuit.length - 1]
  const { col, row } = stageCards[slot]
  return stageCards.find((card) => card.col === col && card.row !== row)!.id
}
