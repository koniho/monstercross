import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { guessLayout, Keyboard } from '../src/keyboard.ts'

const wasd = (k: Keyboard) => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((code) => k.name(code)).join('')

test('the first guess follows the region before the game language', () => {
  assert.equal(guessLayout(['en-US'], 'en'), 'qwerty')
  assert.equal(guessLayout(['fr-FR', 'en'], 'fr'), 'azerty')
  assert.equal(guessLayout(['fr'], 'en'), 'azerty')
  assert.equal(guessLayout(['en-US'], 'fr'), 'azerty')
  assert.equal(guessLayout(['fr-CA'], 'fr'), 'qwerty')
  assert.equal(guessLayout(['fr-CH'], 'fr'), 'qwertz')
  assert.equal(guessLayout(['nl-BE'], 'nl'), 'azerty')
  assert.equal(guessLayout(['nl-NL'], 'nl'), 'qwerty')
  assert.equal(guessLayout(['de-DE'], 'de'), 'qwertz')
  assert.equal(guessLayout([], 'es'), 'qwerty')
})

test('one key press on another keyboard corrects the rest of the labels', () => {
  const k = new Keyboard()
  assert.equal(wasd(k), 'WASD')
  // A French player follows the wrong label and presses the key marked W.
  k.learn('KeyJ', 'j')
  assert.equal(wasd(k), 'WASD')
  k.learn('KeyZ', 'w')
  assert.equal(wasd(k), 'ZQSD')
  assert.equal(k.name('KeyM'), ',')
  // Changing keyboards replaces the earlier evidence.
  k.learn('KeyW', 'w')
  assert.equal(wasd(k), 'WASD')
  k.learn('KeyW', ',')
  assert.equal(wasd(k), ',AOE')
  assert.equal(k.name('KeyJ'), 'H')
  // A wrong guess for the region is just as quick to put right.
  const canada = new Keyboard()
  canada.guess('azerty')
  assert.equal(wasd(canada), 'ZQSD')
  canada.learn('KeyA', 'A')
  assert.equal(wasd(canada), 'WASD')
})

test('the browser’s own layout wins until a key press contradicts it', () => {
  let changes = 0
  const k = new Keyboard(() => changes++)
  const azerty: [string, string][] = [
    ['KeyW', 'z'],
    ['KeyA', 'q'],
    ['KeyS', 's'],
    ['KeyD', 'd'],
    ['Digit1', '&'],
  ]
  k.report(azerty)
  assert.equal(changes, 1)
  assert.equal(wasd(k), 'ZQSD')
  assert.equal(k.name('Digit1'), '1')
  k.learn('KeyW', 'w')
  assert.equal(wasd(k), 'WASD')
  k.report(azerty)
  assert.equal(wasd(k), 'WASD')
})

test('other alphabets, dead keys and synthetic presses keep the Latin labels', () => {
  const k = new Keyboard()
  k.report([['KeyW', 'ц']])
  for (const key of ['ц', 'Dead', 'Process', '', undefined]) assert.equal(k.learn('KeyW', key), false)
  assert.equal(wasd(k), 'WASD')
  assert.equal(k.name('ShiftRight'), 'R Shift')
  assert.equal(k.name('Digit4'), '4')
})
