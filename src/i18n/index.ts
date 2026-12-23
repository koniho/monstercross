import deDialogue from './de/dialogue.json' with { type: 'json' }
import deUi from './de/ui.json' with { type: 'json' }
import deAccess from './de/access.json' with { type: 'json' }
import deVoice from './de/voice.json' with { type: 'json' }
import esDialogue from './es/dialogue.json' with { type: 'json' }
import esUi from './es/ui.json' with { type: 'json' }
import esAccess from './es/access.json' with { type: 'json' }
import esVoice from './es/voice.json' with { type: 'json' }
import frDialogue from './fr/dialogue.json' with { type: 'json' }
import frUi from './fr/ui.json' with { type: 'json' }
import frAccess from './fr/access.json' with { type: 'json' }
import frVoice from './fr/voice.json' with { type: 'json' }
import itDialogue from './it/dialogue.json' with { type: 'json' }
import itUi from './it/ui.json' with { type: 'json' }
import itAccess from './it/access.json' with { type: 'json' }
import itVoice from './it/voice.json' with { type: 'json' }
import nlDialogue from './nl/dialogue.json' with { type: 'json' }
import nlUi from './nl/ui.json' with { type: 'json' }
import nlAccess from './nl/access.json' with { type: 'json' }
import nlVoice from './nl/voice.json' with { type: 'json' }

const catalogues: Record<Locale, Record<string, string>> = {
  en: {},
  de: { ...deDialogue, ...deUi, ...deAccess, ...deVoice },
  es: { ...esDialogue, ...esUi, ...esAccess, ...esVoice },
  fr: { ...frDialogue, ...frUi, ...frAccess, ...frVoice },
  it: { ...itDialogue, ...itUi, ...itAccess, ...itVoice },
  nl: { ...nlDialogue, ...nlUi, ...nlAccess, ...nlVoice },
}

export const languages = {
  de: 'Deutsch',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  nl: 'Nederlands',
} as const
export type Locale = keyof typeof languages
export const choices = ['auto', ...(Object.keys(languages) as Locale[])] as const
export type Language = (typeof choices)[number]
const preferenceKey = 'monstercross.language'

export function detectLanguage(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const code = tag.split(/[-_]/, 1)[0].toLowerCase()
    if (Object.hasOwn(languages, code)) return code as Locale
  }
  return 'en'
}

let preference: Language = 'auto'
let active: Locale = 'en'
const listeners = new Set<() => void>()
export const locale = () => active
export const languagePreference = () => preference

export function onLanguageChange(callback: () => void) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

function applyLanguage(option: Language) {
  preference = option
  const code =
    option === 'auto'
      ? detectLanguage(navigator.languages?.length ? navigator.languages : [navigator.language || 'en'])
      : option
  document.documentElement.lang = code
  if (code === active) return
  active = code
  for (const fn of listeners) fn()
}

// Language belongs to the installation. Reset All and switching between
// saves should leave it alone, just like sound settings.
export function startLanguage() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(preferenceKey)
  } catch {
    // Storage may be disabled for a downloaded game.
  }
  applyLanguage(choices.find((option) => option === saved) ?? 'auto')
}

export function chooseLanguage(option: Language) {
  applyLanguage(option)
  try {
    localStorage.setItem(preferenceKey, option)
    return true
  } catch {
    return false
  }
}

// The album stores an English month token. Keep old saves and export IDs
// stable, and use local date separators the ballpoint can actually draw.
const months = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')
export function displayDate(stamp: string) {
  if (active === 'en') return stamp
  const [day, month, year] = stamp.split(' ')
  const index = months.indexOf(month)
  if (!day || !year || index < 0) return stamp
  return [day, String(index + 1).padStart(2, '0'), year].join(active === 'de' ? '.' : active === 'nl' ? '-' : '/')
}

// Translate exactly once, before layout and case conversion. A source used
// as both a caption and an all-caps heading has a single translation.
const capitals = new Map<Locale, Map<string, string>>()
export function tr(source: string, slots?: Record<string, string | number>): string {
  let message = source
  if (active !== 'en') {
    const entries = catalogues[active]
    if (Object.hasOwn(entries, source)) message = entries[source]
    else {
      let upper = capitals.get(active)
      if (!upper) {
        upper = new Map()
        for (const [text, value] of Object.entries(entries)) {
          // Lettering can use capitals without changing the name of a slot.
          upper.set(
            text.toUpperCase(),
            value.replace(/[^{}]+|\{\w+\}/g, (part) => (part[0] === '{' ? part : part.toUpperCase())),
          )
        }
        capitals.set(active, upper)
      }
      message = upper.get(source.toUpperCase()) ?? source
    }
  }
  return slots ? message.replace(/\{(\w+)\}/g, (token, key) => String(slots[key] ?? token)) : message
}
