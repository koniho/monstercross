// Use the game's decoded rider, title type and print textures for all store crops.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const dest = 'build/store-art/generated'
const formats = [
  ['Header', 3840, 1646],
  ['Search', 1920, 1280],
  ['Feature', 1024, 500],
]
await mkdir(dest, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5365, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--mute-audio', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.game?.screen === 'title')
  for (const format of formats) {
    const [key, w, h] = format
    const source = await page.evaluate(render, format)
    // Encode only RGB. Canvas PNG exports may have an unused alpha channel.
    const png = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        'pipe:0',
        '-frames:v',
        '1',
        '-pix_fmt',
        'rgb24',
        '-f',
        'image2pipe',
        '-c:v',
        'png',
        'pipe:1',
      ],
      { input: Buffer.from(source, 'base64'), maxBuffer: w * h * 4 },
    )
    assert.equal(png.readUInt32BE(16), w)
    assert.equal(png.readUInt32BE(20), h)
    assert.deepEqual([...png.subarray(24, 26)], [8, 2])
    const file = `${dest}/MonsterCross-${key}.png`
    await writeFile(file, png)
    console.log(file, w, h, png.length)
  }
} finally {
  await browser?.close()
  await server.close()
}

async function render([key, width, height]) {
  const { Ink, drawLogo, dark, paper, teal, pink } = await import('/src/view/ink.ts')
  const { disc, mesh } = await import('/src/view/flyer.ts')
  const { grimRider, wear } = await import('/src/view/art.ts')
  await grimRider.decode()
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d', { alpha: false })
  const g = new Ink(c)
  if (key === 'Feature') {
    g.rect(0, 0, 1024, 500, paper)
    c.save()
    c.translate(814, 217)
    c.rotate(-0.2)
    c.scale(0.514, 0.514)
    disc(g, 1)
    c.restore()
    c.save()
    c.translate(0, 496)
    c.rotate(-0.155)
    g.rect(-20, -54, 1160, 320, teal)
    g.rect(-20, -68, 1150, 5, teal)
    g.rect(-20, -82, 1160, 2, teal)
    for (let i = 0; i < 19; i++) g.line([216 + i * 41, -51, 364 + i * 42, 282], paper, i % 3 === 0 ? 5 : 2)
    c.restore()
    c.save()
    c.scale(0.72, 0.72)
    mesh(g)
    c.restore()
    g.poly([0, 407, 245, 478, 396, 500, 0, 500], pink)
    g.line([0, 393, 223, 465], pink, 4)
    c.drawImage(grimRider, 511, 12, 495, 495)
    drawLogo(g, 310, 229, 0.674, 0.21)
  } else {
    const banner = key === 'Header'
    const size = width / 1920
    const bottom = height / size
    c.scale(size, size)
    g.rect(0, 0, 1920, bottom, paper)
    // The disc and halftone run to the edges of the store canvas.
    c.save()
    c.translate(976, banner ? 479 : 718)
    c.rotate(-0.196)
    c.scale(banner ? 0.93 : 1.32, banner ? 0.93 : 1.32)
    disc(g, 1)
    c.restore()
    c.save()
    c.scale(banner ? 1.46 : 1.85, banner ? 1.46 : 1.85)
    mesh(g)
    c.restore()
    // Course tape seen in perspective and a checkerboard finish stripe.
    c.save()
    c.translate(0, banner ? 798 : 1144)
    c.rotate(banner ? -0.177 : -0.225)
    g.rect(-350, -31, 3000, 1200, teal)
    g.rect(-350, -61, 3000, 10, teal)
    g.rect(-350, -89, 3000, 4, teal)
    for (let i = -6; i < 24; i++) {
      const x = 120 * i
      g.line([x, -32, 2 * x - 860, 1270], paper, i % 3 ? 3 : 8)
    }
    c.restore()
    c.save()
    c.translate(banner ? 6 : 44, banner ? 483 : 705)
    c.rotate(0.189)
    g.rect(-320, 0, 1187, 67, dark)
    for (let i = -2; i < 26; i++) g.rect(i * 33.5, i % 2 === 0 ? 0 : 33.5, 33.5, 33.5, paper)
    g.rect(-320, -7, 1187, 7, dark)
    g.rect(-320, 67, 1187, 7, dark)
    g.rect(-320, -30, 1187, 11, pink)
    g.rect(-320, -46, 1187, 3, pink)
    c.restore()
    c.save()
    c.translate(1360, banner ? 314 : 486)
    c.rotate(-0.183)
    for (const [x, y, w, h, color] of [
      [-174, 0, 936, 25, dark],
      [-94, 44, 860, 6, dark],
      [148, 78, 826, 5, pink],
      [301, 101, 750, 19, pink],
      [5, -95, 580, 5, teal],
      [194, -69, 488, 12, teal],
    ])
      g.poly([x, y, x + w, y, x + w, y + h, x + Math.min(w / 6, 75), y + h], color)
    c.restore()
    // Keep the lightning cap and both hands inside Apple's central safe areas.
    const riderSize = banner ? 579 : 900
    c.imageSmoothingQuality = 'high'
    c.drawImage(grimRider, (1920 - riderSize) / 2, banner ? 252 : 392, riderSize, riderSize)
  }
  c.globalAlpha = key === 'Feature' ? 0.45 : 0.48
  c.fillStyle = c.createPattern(wear, 'repeat')
  c.fillRect(0, 0, width, height)
  return canvas.toDataURL('image/png').split(',')[1]
}
