import { wrap } from './math.ts'
import { stageOrder, trainingStage } from './profile.ts'
import { alleyStage } from './stages.ts'

// Left/right follows the numbered itinerary. Up/down jumps to the
// corresponding card in the other row. Only series rounds get numbers.
const itinerary = [trainingStage, ...stageOrder]
export const stageColumns = itinerary.length / 2
export const stageCards = itinerary.map((id, i) => ({
  id,
  col: i % stageColumns,
  row: Math.floor(i / stageColumns),
  round: id === alleyStage ? 0 : i,
}))

export function navigateStages(stage: number, step: number, vertical: boolean) {
  const slot = itinerary.indexOf(stage)
  return itinerary[wrap(slot + step * (vertical ? stageColumns : 1), itinerary.length)]
}
