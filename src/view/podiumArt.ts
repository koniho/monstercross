import pendants from '../art/podium/pendants.webp'

// Warm only the winner's jewelry during the race, outside the title load.
let sheet: HTMLImageElement | undefined
export function pendantSheet() {
  if (!sheet) {
    sheet = new Image()
    sheet.decoding = 'async'
    sheet.fetchPriority = 'low'
    sheet.src = pendants
  }
  return sheet
}
