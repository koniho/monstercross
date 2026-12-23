import { displayDate, tr } from '../i18n/index.ts'
import { printDate, type Film, type PrintInfo, type RacePrint } from './photos.ts'
import { roster } from './lineup.ts'
import { categories, scoreSeason, type RecordBook } from './season.ts'
import { Journal } from './journal.ts'
import { wrap } from './math.ts'

// Fraction of the opening spent sliding the closed book onto the desk.
export const coverLift = 0.38

type Entry = PrintInfo & { place?: number }
type Negative = Entry & { data: Blob }
export type Photograph = Entry & { image: HTMLCanvasElement | HTMLImageElement }
export type SeasonPrint = Photograph & { kept: boolean }

const finishesPerPage = 5
function seasonFinishes(records: RecordBook['records'], page: number) {
  const end = records.length - page * finishesPerPage
  return records
    .slice(Math.max(0, end - finishesPerPage), end)
    .reverse()
    .map((run) => {
      const { place, scores } = scoreSeason(run)
      return {
        place,
        rider: roster[run.avatar].name,
        category: tr(categories[run.category]) + (run.reverse ? ' / ' + tr('Reverse') : ''),
        date: displayDate(printDate(new Date(run.completed))),
        points: tr('{count} pts', { count: scores[0] }),
      }
    })
}

function openAlbum(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('prints')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Album blocked'))
  })
}

// A key per start lets a rider change the pick on the results screen
// without ever saving two frames from one race.
async function transaction<T>(name: string, write: boolean, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openAlbum(name)
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('prints', write ? 'readwrite' : 'readonly')
      const request = operation(tx.objectStore('prints'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function encode(print: RacePrint, place?: number): Promise<Negative> {
  const { image, course, location, reverse, lap, date, seed } = print
  const data = await new Promise<Blob>((resolve, reject) =>
    image.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Unable to encode photo'))), 'image/jpeg', 0.92),
  )
  return { data, course, location, reverse, lap, date, seed, place }
}

async function develop(negative: Negative): Promise<Photograph> {
  const { data, ...info } = negative
  const image = new Image()
  const src = URL.createObjectURL(data)
  try {
    image.src = src
    await image.decode()
    return { ...info, image }
  } finally {
    URL.revokeObjectURL(src)
  }
}

export class Album {
  private readonly database: string
  constructor(database = 'monstercross-photos') {
    this.database = database
  }

  cover?: HTMLCanvasElement
  private readonly journal = new Journal()
  note = ''

  // One thumbnail for the title flyer. Don't fetch the rest of the album.
  async loadCover() {
    const rev = this.revision
    try {
      const latest = await transaction(this.database, false, (store) => store.openCursor(null, 'prev'))
      if (!latest) return
      const photo = await develop(latest.value)
      if (rev === this.revision && !this.cover) this.setCover(photo.image)
    } catch {
      // A private tab can start a session album with its first save.
    }
  }

  private setCover(image: Photograph['image']) {
    const cover = (this.cover ??= document.createElement('canvas'))
    cover.width = cover.height = 144
    cover.getContext('2d')!.drawImage(image, 0, 0, 144, 144)
  }
  private readonly thumbnails = new Map<string, Photograph>()
  preview(offset: number) {
    return this.thumbnails.get(this.keys[this.adjacent(offset)])
  }

  private thumbnail(key: string, photo: Photograph) {
    const image = document.createElement('canvas')
    image.width = image.height = 256
    image.getContext('2d')!.drawImage(photo.image, 0, 0, 256, 256)
    this.thumbnails.set(key, { ...photo, image })
  }

  private async find(key: string): Promise<Negative | undefined> {
    return this.memory.get(key) ?? transaction(this.database, false, (store) => store.get(key))
  }

  private async read(key: string) {
    const negative = await this.find(key)
    if (!negative) throw new Error('Missing print')
    return develop(negative)
  }

  // Keep a thumbnail of this page and the two adjacent prints. Swiping across a long history
  // never requires decoding every saved image or retaining a full roll.
  private async neighbours(rev: number) {
    const keys = [-1, 0, 1].map((d) => this.keys[this.adjacent(d)]).filter(Boolean)
    for (const key of this.thumbnails.keys()) if (!keys.includes(key)) this.thumbnails.delete(key)
    for (const key of new Set(keys)) {
      if (this.thumbnails.has(key)) continue
      try {
        const photo = await this.read(key)
        if (rev !== this.revision) return
        this.thumbnail(key, photo)
      } catch {
        // An unreadable neighbour must not prevent opening the current page.
      }
    }
  }

  private readonly memory = new Map<string, Negative>()
  private readonly pending = new Set<Promise<string>>()
  // One spare exposure per scoring round. Keep these out of the player's book,
  // including its cover, count, exports and date order. The film ID guards
  // against a replaced season or a second tab occupying the same slot.
  private readonly spares = new Map<number, { id: string; negative: Negative }>()
  private writing = Promise.resolve()

  retain(slot: number, film: Film) {
    const id = film.id
    this.writing = this.writing
      .then(async () => {
        await film.developing
        const print = film.current
        if (!print) return
        const entry = { id, negative: await encode(print) }
        try {
          await transaction(this.database + '-season', true, (store) => store.put(entry, slot))
          this.spares.delete(slot)
        } catch {
          // A private tab can still use in-memory negatives for the current run.
          this.spares.set(slot, entry)
        }
      })
      .catch(() => {}) // A missing exposure must not stop the queue.
  }

  clearSeason() {
    const clear = this.writing.then(async () => {
      this.spares.clear()
      await transaction(this.database + '-season', true, (store) => store.clear())
    })
    this.writing = clear.catch(() => {})
    return clear.then(
      () => true,
      () => false,
    )
  }

  async seasonPrints(ids: string[]): Promise<SeasonPrint[]> {
    // A rider can hit Save, Shop and Continue before the JPEG has finished
    // encoding. Read by start ID, including a replacement pick from that roll.
    await Promise.allSettled([this.writing, ...this.pending])
    const frames: SeasonPrint[] = []
    const missing: number[] = []
    for (const [slot, id] of ids.entries()) {
      if (!id) continue
      try {
        const saved = await this.find(id)
        if (saved) frames.push({ ...(await develop(saved)), kept: true })
        else missing.push(slot)
      } catch {
        missing.push(slot)
      }
    }
    // Start with the rider's own choices, then alternate late and early
    // rounds. A full set of picks is never shortened or padded.
    while (frames.length < 4 && missing.length) {
      const slot = frames.length % 2 ? missing.shift()! : missing.pop()!
      try {
        const entry =
          this.spares.get(slot) ?? (await transaction(this.database + '-season', false, (store) => store.get(slot)))
        if (entry?.id === ids[slot]) frames.push({ ...(await develop(entry.negative)), kept: false })
      } catch {
        // Move on if a spare was evicted or damaged.
      }
    }
    return frames
  }
  private keys: string[] = []
  private revision = 0
  // The opening spread sits before print zero. It never counts as a
  // photo, occupies an IndexedDB key or consumes a journal entry.
  index = -1
  get front() {
    return this.index === -1
  }
  private adjacent(step: number) {
    return wrap(this.index + 1 + step, this.count + 1) - 1
  }
  private records: RecordBook['records'] = []
  finishPage = 0
  finishes: ReturnType<typeof seasonFinishes> = []
  get finishPages() {
    return Math.ceil(this.records.length / finishesPerPage)
  }
  browse(step: number) {
    this.finishPage = wrap(this.finishPage + step, this.finishPages || 1)
    this.finishes = seasonFinishes(this.records, this.finishPage)
  }
  current?: Photograph
  loading = false
  error = ''
  get count() {
    return this.keys.length
  }
  get temporary() {
    return this.memory.has(this.keys[this.index])
  }

  async keep(film: Film, print: RacePrint, place: number) {
    if (film.saving || film.saved === print) return
    film.saving = true
    const write = this.savePrint(film, print, place)
    this.pending.add(write)
    try {
      return await write
    } finally {
      this.pending.delete(write)
      film.saving = false
    }
  }

  private async savePrint(film: Film, print: RacePrint, place: number) {
    const negative = await encode(print, place)
    try {
      await transaction(this.database, true, (store) => store.put(negative, film.id))
      this.memory.delete(film.id)
    } catch {
      // Private or storage-restricted tabs still get a working session album.
      this.memory.set(film.id, negative)
    }
    this.thumbnails.delete(film.id)
    this.setCover(print.image)
    film.saved = print
    return this.memory.has(film.id) ? 'Kept for this session' : 'Saved to album'
  }

  async clear() {
    // A save can still be encoding after the player leaves the podium.
    // Let it finish before clearing both persistent and session-only prints.
    const [cleared] = await Promise.all([this.clearSeason(), Promise.allSettled(this.pending)])
    this.close()
    this.memory.clear()
    this.cover = undefined
    this.error = ''
    try {
      await transaction(this.database, true, (store) => store.clear())
      return cleared
    } catch {
      return false
    }
  }

  // Standings are available even when photo storage is blocked. Wait
  // until the first page turn to decode a full-resolution print.
  async open(records: RecordBook['records'] = []) {
    const rev = ++this.revision
    this.records = records
    this.finishPage = 0
    this.browse(0)
    this.index = -1
    this.note = ''
    this.loading = true
    this.error = ''
    this.current = undefined
    this.keys = []
    this.thumbnails.clear()
    let stored: string[] = []
    try {
      stored = (await transaction(this.database, false, (store) => store.getAllKeys())).map(String)
    } catch {
      if (rev === this.revision && !this.memory.size) this.error = 'Album storage unavailable'
    }
    if (rev !== this.revision) return false
    this.keys = [...new Set([...stored, ...this.memory.keys()])].sort().reverse()
    this.loading = false
    return true
  }

  async flip(step: number) {
    if (!this.count) return false
    this.index = this.adjacent(step)
    const revision = ++this.revision
    this.error = ''
    if (this.front) {
      this.current = undefined
      this.note = ''
      this.loading = false
      return true
    }
    const key = this.keys[this.index]
    this.loading = true
    try {
      const photo = await this.read(key)
      if (revision === this.revision) {
        this.current = photo
        this.note = this.journal.entry(key, photo.place)
        if (this.index === 0) this.setCover(photo.image)
        if (!this.thumbnails.has(key)) this.thumbnail(key, photo)
        void this.neighbours(revision)
      }
    } catch {
      if (revision === this.revision) {
        this.current = undefined
        this.error = 'Could not open this print'
      }
    } finally {
      if (revision === this.revision) this.loading = false
    }
    return revision === this.revision
  }

  close() {
    this.journal.close()
    this.index = -1
    this.records = []
    this.finishes = []
    this.finishPage = 0
    this.note = ''
    this.thumbnails.clear()
    this.revision++
    this.current = undefined
    this.loading = false
    this.keys = []
  }
}
