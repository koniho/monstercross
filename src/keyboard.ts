import { locale, onLanguageChange, tr } from './i18n/index.ts'

// Controls follow the position of a key. Its label follows the letter
// printed there, so the same four keys read WASD, ZQSD or ,AOE.
type Labels = Readonly<Record<string, string>>
const row = (codes: string, labels: string): Labels =>
  Object.fromEntries([...codes].map((code, i) => ['Key' + code, labels[i]]))
export const layouts = {
  qwerty: {},
  azerty: { ...row('QWAZM', 'AZQW,'), Comma: ';', Period: ':', Slash: '!' },
  qwertz: { ...row('YZ', 'ZY'), Slash: '-' },
  dvorak: {
    ...row('QWERTYUIOPASDFGHJKLZXCVBNM', "',.PYFGCRLAOEUIDHTN;QJKXBM"),
    Comma: 'W',
    Period: 'V',
    Slash: 'Z',
  },
  colemak: row('ERTYUIOPSDFGJKLN', 'FPGJLUY;RSTDNEIK'),
} satisfies Record<string, Labels>
type Layout = keyof typeof layouts

// Name every key the menus and hints refer to, for use inside a sentence.
const named = [...'ADFHJKMT']

const american = (code: string) =>
  code
    .replace('Key', '')
    .replace('Digit', '')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'R Shift')
    .replace('Comma', ',')
    .replace('Period', '.')
    .replace('Slash', '/')

// Digits need Shift on some keyboards, but they are still printed there.
const movable = (code: string) => /^(Key[A-Z]|Comma|Period|Slash)$/.test(code)
// Keyboards for other alphabets print the Latin letter as well. A dead key
// or an input method has no single character to show.
const printed = (key: string | undefined) =>
  key && /^[!-~\u00a1-\u024f]$/.test(key) ? (key === 'ß' ? key : key.toUpperCase()) : undefined

// Without any evidence, start from the usual keyboard for the region. The
// Netherlands and French Canada use QWERTY, while Belgium uses AZERTY.
export function guessLayout(tags: readonly string[], language: string): Layout {
  const [code = '', ...rest] = (tags[0] ?? '').toLowerCase().split(/[-_]/)
  if (rest.includes('be')) return 'azerty'
  if (rest.includes('ch')) return 'qwertz'
  if (code === 'fr') return rest.includes('ca') ? 'qwerty' : 'azerty'
  if (code === 'de') return 'qwertz'
  return language === 'fr' ? 'azerty' : language === 'de' ? 'qwertz' : 'qwerty'
}

export class Keyboard {
  layout: Layout = 'qwerty'
  // Chrome and Edge can report the whole keyboard. Elsewhere, every key
  // press shows one more letter.
  private reported = new Map<string, string>()
  private seen = new Map<string, string>()
  private readonly changed: () => void

  constructor(changed: () => void = () => {}) {
    this.changed = changed
  }

  name(code: string): string {
    if (!movable(code)) return american(code)
    const preset: Labels = layouts[this.layout]
    return this.seen.get(code) ?? this.reported.get(code) ?? preset[code] ?? american(code)
  }

  guess(layout: Layout) {
    // A new language is no reason to doubt the keys already pressed.
    if (this.seen.size || layout === this.layout) return
    this.layout = layout
    this.changed()
  }

  report(keys: Iterable<readonly [string, string]>) {
    const found = new Map<string, string>()
    for (const [code, key] of keys) {
      const label = printed(key)
      if (label && movable(code)) found.set(code, label)
    }
    // A key the player has pressed outranks a stale report.
    for (const [code, label] of this.seen) if (found.has(code) && found.get(code) !== label) return
    this.reported = found
    this.changed()
  }

  // Returns true if the letter contradicts the current labels.
  learn(code: string, key: string | undefined) {
    const label = printed(key)
    if (!label || !movable(code)) return false
    const surprise = this.name(code) !== label
    if (surprise) {
      // The player may have switched keyboards since the last press.
      this.reported.clear()
      this.seen.set(code, label)
      const fits = (layout: Layout) => {
        const preset: Labels = layouts[layout]
        return [...this.seen].every(([k, v]) => (preset[k] ?? american(k)) === v)
      }
      const order = Object.keys(layouts) as Layout[]
      let match = order.find(fits)
      if (!match) {
        this.seen = new Map([[code, label]])
        match = order.find(fits)
      }
      this.layout = match ?? this.layout
      this.changed()
    } else this.seen.set(code, label)
    return surprise
  }
}

const listeners = new Set<() => void>()
const keyboard = new Keyboard(() => {
  for (const fn of listeners) fn()
})
export function onKeyboardChange(callback: () => void) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

type LayoutSource = { getLayoutMap?: () => Promise<Iterable<readonly [string, string]>> }
async function ask() {
  try {
    const keys = await (navigator as Navigator & { keyboard?: LayoutSource }).keyboard?.getLayoutMap?.()
    if (keys) keyboard.report(keys)
  } catch {
    // An embedded page may not be allowed to ask. Learn from the keys.
  }
}

export function startKeyboard() {
  const guess = () => keyboard.guess(guessLayout(navigator.languages ?? [navigator.language], locale()))
  guess()
  onLanguageChange(guess)
  void ask()
}

export function learnKey(e: KeyboardEvent) {
  // Shift and Caps Lock can turn punctuation into a different character.
  const letter = /^\p{L}$/u.test(e.key ?? '')
  if (!letter && (e.shiftKey || e.getModifierState?.('CapsLock'))) return
  if (keyboard.learn(e.code, e.key)) void ask()
}

export const keyName = (code: string) => keyboard.name(code)

// Translate a sentence with key names in it, such as "{J} or {K}".
export const keyText = (source: string, slots?: Record<string, string | number>) =>
  tr(source, { ...Object.fromEntries(named.map((key) => [key, keyName('Key' + key)])), ...slots })
