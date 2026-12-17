import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import glyphs from '../src/art/fonts/ballpoint.json' with { type: 'json' }
import { Journal, journalLines } from '../src/game/journal.ts'

test('Each of the eight finishes has short, distinct notes in the notebook alphabet', () => {
  assert.equal(journalLines.length, 8)
  const all = journalLines.flat()
  assert.equal(all.length, 100)
  assert.equal(new Set(all.map((line) => line.toUpperCase())).size, 100)
  for (const group of journalLines) {
    assert.ok(group.length >= 12)
    for (const line of group) {
      assert.ok(line.trim().length > 0 && line.length <= 30, line)
      for (const char of line) assert.ok(Object.hasOwn(glyphs, char), char + ' in ' + line)
    }
  }
})

test('A race keeps its note while flipping. Reopening draws from its finish until every note has appeared', () => {
  journalLines.forEach((lines, i) => {
    const journal = new Journal()
    const key = 'race-' + i
    const seen = new Set<string>()
    let previous = ''
    for (let n = 0; n <= lines.length; n++) {
      const note = journal.entry(key, i + 1)
      assert.ok(lines.includes(note))
      assert.notEqual(note, previous)
      if (n < lines.length) assert.ok(!seen.has(note))
      seen.add(note)
      const other = journal.entry('another-race', i ? 1 : 8)
      assert.notEqual(other, note)
      assert.equal(journal.entry(key, i + 1), note)
      previous = note
      journal.close()
    }
    assert.deepEqual(seen, new Set(lines))
  })
})

test('Different random draws change the opening note. Older photos make no claim about their placing', (t) => {
  const draw = t.mock.method(Math, 'random', () => 0)
  const a = new Journal().entry('first', 1)
  draw.mock.mockImplementation(() => 0.999)
  const b = new Journal().entry('first', 1)
  assert.notEqual(a, b)
  const journal = new Journal()
  const neutral = [undefined, 0, 9, -1].map((place, i) => journal.entry(String(i), place))
  assert.equal(new Set(neutral).size, 4)
  for (const line of neutral) assert.ok(journalLines.flat().includes(line))
})
