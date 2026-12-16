// node scripts/banners.test.mjs — header parsing for every accepted banner format
import assert from 'node:assert/strict'
import { imageSize } from './banners.mjs'

const buf = (n = 40) => Buffer.alloc(n)

const gif = buf()
gif.write('GIF89a')
gif.writeUInt16LE(300, 6)
gif.writeUInt16LE(250, 8)
assert.deepEqual(imageSize(gif), [300, 250])

const png = buf()
png.writeUInt32BE(0x89504e47, 0)
png.writeUInt32BE(728, 16)
png.writeUInt32BE(90, 20)
assert.deepEqual(imageSize(png), [728, 90])

// SOI, an APP0 segment to skip, then SOF0 with height 50 and width 320
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x32, 0x01, 0x40, ...Array(20).fill(0)])
assert.deepEqual(imageSize(jpg), [320, 50])

const vp8x = buf()
vp8x.write('RIFF')
vp8x.write('WEBPVP8X', 8)
vp8x.writeUIntLE(299, 24, 3)
vp8x.writeUIntLE(599, 27, 3)
assert.deepEqual(imageSize(vp8x), [300, 600])

const vp8l = buf()
vp8l.write('RIFF')
vp8l.write('WEBPVP8L', 8)
vp8l.writeUInt32LE(159 | (599 << 14), 21)
assert.deepEqual(imageSize(vp8l), [160, 600])

const vp8 = buf()
vp8.write('RIFF')
vp8.write('WEBPVP8 ', 8)
vp8.writeUInt16LE(970, 26)
vp8.writeUInt16LE(250, 28)
assert.deepEqual(imageSize(vp8), [970, 250])

assert.equal(imageSize(Buffer.from('not an image at all, just text....')), null)
assert.equal(imageSize(Buffer.from('tiny')), null)

console.log('banners.test: ok')
