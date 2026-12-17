import { strict as assert } from 'node:assert'

// FontFaceSet.check alone also succeeds when the CSS rule is missing
// and the browser quietly selects a fallback. Inspect the loaded face.
export async function checkLettering(page) {
  for (const name of ['MonsterCross Cut', 'MonsterCross Ballpoint']) {
    const ready = await page.evaluate(async (name) => {
      await document.fonts.ready
      return (
        document.fonts.check('400 60px "' + name + '"', 'MonsterCross') &&
        Array.from(document.fonts).some(
          (face) => face.family.replace(/['"]/g, '') === name && face.status === 'loaded',
        )
      )
    }, name)
    assert.ok(ready, 'The game should be using the bundled ' + name + ' font')
  }
}
