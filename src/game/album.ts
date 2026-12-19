import type { Film, PrintInfo, RacePrint } from './photos.ts'
import { Journal } from './journal.ts'
import { wrap } from './math.ts'

// Fraction of the opening spent sliding the closed book onto the desk.
export const coverLift = 0.38

type Entry = PrintInfo & { place?: number }
type Negative = Entry & { data: Blob }
export type Photograph = Entry & { image: HTMLCanvasElement | HTMLImageElement }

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

async function encode(print: RacePrint, place: number): Promise<Negative> {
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
    return this.thumbnails.get(this.keys[wrap(this.index + offset, this.count)])
  }

  private thumbnail(key: string, photo: Photograph) {
    const image = document.createElement('canvas')
    image.width = image.height = 256
    image.getContext('2d')!.drawImage(photo.image, 0, 0, 256, 256)
    this.thumbnails.set(key, { ...photo, image })
  }

  private async read(key: string) {
    const negative: Negative =
      this.memory.get(key) ?? (await transaction(this.database, false, (store) => store.get(key)))
    return develop(negative)
  }

  // Keep a thumbnail of this page and the two adjacent prints. Swiping across a long history
  // never requires decoding every saved image or retaining a full roll.
  private async neighbours(rev: number) {
    const keys = this.count > 1 ? [-1, 0, 1].map((d) => this.keys[wrap(this.index + d, this.count)]) : []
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
  private keys: string[] = []
  private revision = 0
  index = 0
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
    await Promise.allSettled(this.pending)
    this.close()
    this.memory.clear()
    this.cover = undefined
    this.index = 0
    this.error = ''
    try {
      await transaction(this.database, true, (store) => store.clear())
      return true
    } catch {
      return false
    }
  }

  // Read only one full-resolution image at a time. Ignore a stale decode
  // if another swipe or the back button beat it to the screen.
  async open() {
    const rev = ++this.revision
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
    this.index = 0
    if (this.keys.length) return this.flip(0)
    this.loading = false
    return true
  }

  async flip(step: number) {
    if (!this.keys.length || (this.keys.length === 1 && step !== 0)) return false
    this.index = wrap(this.index + step, this.keys.length)
    const key = this.keys[this.index]
    const revision = ++this.revision
    this.loading = true
    this.error = ''
    try {
      const photo = await this.read(key)
      if (revision === this.revision) {
        this.current = photo
        this.note = this.journal.entry(key, photo.place)
        if (this.index === 0) this.setCover(photo.image)
        if (this.count > 1 && !this.thumbnails.has(key)) this.thumbnail(key, photo)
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
    this.note = ''
    this.thumbnails.clear()
    this.revision++
    this.current = undefined
    this.loading = false
    this.keys = []
  }
}
