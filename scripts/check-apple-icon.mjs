import { readFileSync } from 'node:fs'
import { crc32, inflateSync } from 'node:zlib'
import { strict as assert } from 'node:assert'

const source = new URL('../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', import.meta.url)
const png = readFileSync(process.argv[2] || source)
assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Expected a PNG')
const chunks = []
for (let pos = 8; pos < png.length;) {
  const end = pos + 8 + png.readUInt32BE(pos)
  const type = png.toString('ascii', pos + 4, pos + 8)
  assert.equal(crc32(png.subarray(pos + 4, end)), png.readUInt32BE(end), 'Bad PNG checksum on ' + type)
  if (pos === 8) {
    assert.equal(type, 'IHDR')
    const header = png.subarray(pos + 8, end)
    assert.equal(header.readUInt32BE(0), 1024)
    assert.equal(header.readUInt32BE(4), 1024)
    assert.deepEqual([...header.subarray(8)], [8, 2, 0, 0, 0], 'Export the Apple icon as noninterlaced 8-bit RGB')
  }
  assert.notEqual(type, 'tRNS', 'Apple icons must be opaque')
  if (type === 'IDAT') chunks.push(png.subarray(pos + 8, end))
  pos = end + 4
}
assert.equal(png.toString('ascii', png.length - 8, png.length - 4), 'IEND')
// A bad alpha conversion can leave a valid RGB header and CRCs but RGBA rows.
// Check every row boundary before Xcode packages this for iPhone and Mac.
const stride = 1 + 3 * 1024
const pixels = inflateSync(Buffer.concat(chunks), { maxOutputLength: 1024 * stride })
assert.equal(pixels.length, 1024 * stride)
for (let y = 0; y < 1024; y++) {
  assert(pixels[y * stride] <= 4, 'Invalid Apple icon PNG filter at row ' + y)
}
console.log('Verified the shared iPhone and Mac icon (1024 × 1024 RGB).')
