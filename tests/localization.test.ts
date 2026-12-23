import { strict as assert } from 'node:assert'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { calls } from '../src/audio/calls.ts'
import { lines } from '../src/game/banter.ts'
import { welcomeLine } from '../src/game/coach.ts'
import { journalLines } from '../src/game/journal.ts'
import { roster } from '../src/game/lineup.ts'
import { raceStages } from '../src/game/stages.ts'
import { drills } from '../src/game/training.ts'
import {
  choices,
  chooseLanguage,
  detectLanguage,
  displayDate,
  languagePreference,
  languages,
  locale,
  onLanguageChange,
  startLanguage,
  tr,
} from '../src/i18n/index.ts'

const files = ['ui', 'dialogue', 'access', 'voice']
const catalogue = (language: string, file: string): Record<string, string> =>
  JSON.parse(readFileSync(new URL('../src/i18n/' + language + '/' + file + '.json', import.meta.url), 'utf8'))
const slots = (text: string) => text.match(/\{\w+\}|\*/g)?.sort() ?? []
const english = Object.assign({}, ...files.map((file) => catalogue('en', file)))

test('every language covers the same copy, slots, emphasis and case aliases', () => {
  assert.equal(
    Object.keys(english).length,
    files.reduce((n, file) => n + Object.keys(catalogue('en', file)).length, 0),
  )
  for (const lang of Object.keys(languages)) {
    const aliases = new Map()
    for (const file of files) {
      const entries = catalogue(lang, file)
      assert.deepEqual(Object.keys(entries), Object.keys(catalogue('en', file)), lang + '/' + file)
      for (const [source, text] of Object.entries(entries)) {
        const id = lang + '/' + file + ': ' + source
        assert.ok(text && text.trim() === text, id)
        assert.deepEqual(slots(text), slots(source), id)
        if (lang === 'en') assert.equal(text, source)
        const key = source.toUpperCase()
        if (aliases.has(key)) assert.equal(text.toUpperCase(), aliases.get(key), id)
        aliases.set(key, text.toUpperCase())
      }
    }
  }
})

test('the changing race tips, training drills, journal and recordings have translations', () => {
  for (const { tip } of raceStages) assert.ok(english[tip], tip)
  for (const { label } of drills) if (label !== 'Crossed Heart') assert.ok(english[label], label)
  for (const line of journalLines.flat()) assert.ok(english[line], line)
  const cues = Object.keys(catalogue('en', 'voice'))
  assert.deepEqual(
    cues.slice(0, lines.length),
    lines.map((line) => line[1]),
  )
  // The last 12 lines and the cheer are spoken by each of the eight riders.
  assert.equal(cues.length, lines.length + Object.values(calls).flat().length + 12 + 1)
  for (const language of Object.keys(languages)) {
    const folder = language === 'en' ? '' : language + '/'
    for (const reel of ['chatter', 'gestures', 'banter', 'heckles']) {
      assert.ok(statSync(new URL('../src/audio/assets/' + folder + reel + '.mp3', import.meta.url)).size > 0)
    }
  }
})

test('system language respects the order of supported device languages and falls back to English', () => {
  assert.equal(detectLanguage(['ja', 'fr-CA', 'es-MX']), 'fr')
  assert.equal(detectLanguage(['NL_be']), 'nl')
  assert.equal(detectLanguage(['it-CH']), 'it')
  assert.equal(detectLanguage(['de-AT']), 'de')
  assert.equal(detectLanguage(['es-419']), 'es')
  assert.equal(detectLanguage(['en-GB', 'de']), 'en')
  assert.equal(detectLanguage([]), 'en')
  assert.equal(detectLanguage(['constructor', 'zh-Hant-TW', 'ru']), 'en')
})

test('auto, overrides and blocked storage update both dialogue and document without mutating saved records', (t) => {
  const saved = new Map([
    ['monstercross.language', 'unsupported'],
    ['monstercross.cowbell.v1', 'original'],
  ])
  const storage = {
    getItem: (key: string) => saved.get(key),
    setItem: (key: string, value: string) => saved.set(key, value),
  }
  const doc = { documentElement: { lang: '' } }
  for (const [name, value] of Object.entries({
    document: doc,
    navigator: { languages: ['fr-CA'] },
    localStorage: storage,
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => (old ? Object.defineProperty(globalThis, name, old) : Reflect.deleteProperty(globalThis, name)))
  }
  const changes: string[] = []
  const dispose = onLanguageChange(() => changes.push(locale()))
  t.after(() => dispose())
  startLanguage()
  assert.equal(languagePreference(), 'auto')
  assert.equal(locale(), 'fr')
  assert.ok(chooseLanguage('fr'))
  startLanguage()
  assert.deepEqual(changes, ['fr'])
  assert.equal(languagePreference(), 'fr')
  assert.ok(chooseLanguage('es'))
  startLanguage()
  assert.equal(locale(), 'es')
  assert.equal(displayDate('02 DEC 2026'), '02/12/2026')
  for (const code of choices) {
    if (code === 'auto') continue
    chooseLanguage(code)
    assert.equal(doc.documentElement.lang, code)
    for (const file of files)
      for (const [source, translation] of Object.entries(catalogue(code, file))) {
        assert.equal(tr(source), translation, code + '/' + file + ': ' + source)
        assert.equal(tr(source.toUpperCase()).toUpperCase(), translation.toUpperCase(), source)
      }
    assert.ok(welcomeLine(1)[0].includes(roster[1].name))
    assert.ok(tr('Hey, {name}!', { name: '$&' }).includes('$&'))
    assert.ok(tr('HEY, {name}!', { name: 'Jett' }).includes('Jett'))
    assert.equal(tr('Unknown {name}', { name: 'Jett' }), 'Unknown Jett')
  }
  assert.equal(displayDate('02 DEC 2026'), '02-12-2026')
  assert.equal(displayDate('Legacy date'), 'Legacy date')
  dispose()
  const before = changes.length
  Object.defineProperty(globalThis, 'localStorage', {
    get() {
      throw new Error('Storage blocked')
    },
    configurable: true,
  })
  startLanguage()
  assert.equal(languagePreference(), 'auto')
  assert.equal(chooseLanguage('de'), false)
  assert.equal(locale(), 'de')
  assert.equal(displayDate('02 DEC 2026'), '02.12.2026')
  chooseLanguage('en')
  assert.equal(displayDate('02 DEC 2026'), '02 DEC 2026')
  assert.equal(saved.get('monstercross.cowbell.v1'), 'original')
  assert.equal(changes.length, before)
})
