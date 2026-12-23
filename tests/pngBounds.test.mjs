import { test } from 'node:test';
import assert from 'node:assert/strict';
import { constants, crc32, deflateSync } from 'node:zlib';
import { pngBounds } from '../src/pngBounds.js';
import { frameStyle, validCrop } from '../src/framing.js';

function chunk(type, data) {
  const result = Buffer.alloc(12 + data.length);
  result.writeUInt32BE(data.length);
  result.write(type, 4);
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

// Independently encode test patterns using Node's built-in zlib, never a mobile dependency.
function fixture(w, h, opacity, { gray = false, compression, interlace = 0 } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header.set([8, gray ? 4 : 6, 0, 0, interlace], 8);
  const channels = gray ? 2 : 4;
  const stride = w * channels + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = y % 5;
    raw[y * stride] = filter;
    for (let x = 0; x < w; x++) {
      const a = x ? opacity(x - 1, y) : 0;
      const b = y ? opacity(x, y - 1) : 0;
      const c = x && y ? opacity(x - 1, y - 1) : 0;
      const paeth = [a, b, c].reduce((best, sample) =>
        Math.abs(a + b - c - best) <= Math.abs(a + b - c - sample) ? best : sample);
      const prediction = [0, a, b, Math.floor((a + b) / 2), paeth][filter];
      raw[y * stride + (x + 1) * channels] = opacity(x, y) - prediction;
    }
  }
  const stream = deflateSync(raw, compression);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', stream.subarray(0, 7)), chunk('IDAT', stream.subarray(7)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const scan = (bytes) => pngBounds({ size: bytes.length, bytes: async () => bytes });

for (const [name, compression] of [
  ['stored', { level: 0 }], ['fixed', { strategy: constants.Z_FIXED }], ['dynamic', { level: 6 }],
]) {
  test(name + ' DEFLATE, split IDAT and all five row filters retain alpha=1 extremities', async () => {
    const bytes = fixture(440, 280, (x, y) => {
      if ((x === 240 && y === 19) || (x === 379 && y === 91)) return 1;
      if (x === 210 && y === 148) return 2;
      return x >= 220 && x <= 280 && y >= 40 && y <= 140 ? 255 : 0;
    }, { compression });
    // Inclusive 170 x 130 bounds plus ceil(170 * .04) = 7 on each side.
    assert.deepEqual(await scan(bytes), [440, 280, 203, 12, 184, 144]);
  });
}

test('edge pixels and isolated single-pixel tips are never clipped', async () => {
  const bytes = fixture(103, 67, (x, y) => x === 0 && y === 66 ? 1 : 0, { gray: true });
  assert.deepEqual(await scan(bytes), [103, 67, 0, 62, 5, 5]);
  assert.deepEqual(await scan(fixture(35, 25, () => 255)), [35, 25, 0, 0, 35, 25]);
  assert.equal(await scan(fixture(35, 25, () => 0)), null);
});

test('small distant and off-center subjects fill the card while retaining outer padding', async () => {
  const rect = await scan(fixture(1000, 700, (x, y) =>
    x >= 808 && x < 898 && y >= 112 && y < 182 ? 255 : 0));
  assert.deepEqual(rect, [1000, 700, 804, 108, 98, 78]);
  const [w, h, x, y, cw, ch] = rect;
  const style = frameStyle(undefined, rect);
  for (const width of [100, 262, 321, 368, 424]) {
    const height = width / 1.25;
    const ratio = Math.min(parseFloat(style.width) * width / w, parseFloat(style.height) * height / h) / 100;
    const left = parseFloat(style.left) * width / 100 + x * ratio;
    const top = parseFloat(style.top) * height / 100 + y * ratio;
    assert.ok(left > 0 && top > 0 && left + cw * ratio < width && top + ch * ratio < height);
    assert.ok(90 * ratio > width * 0.8);
    assert.ok(Math.abs(left + cw * ratio / 2 - width / 2) < 0.1);
    assert.ok(Math.abs(top + ch * ratio / 2 - height / 2) < 0.1);
  }
});

test('over-budget, animated/interlaced, broken and unreadable data safely skip framing', async () => {
  const good = fixture(80, 80, (x) => x === 30 ? 255 : 0);
  const damaged = Buffer.from(good);
  damaged[damaged.length - 17] ^= 1;
  assert.equal(await scan(damaged), null);
  assert.equal(await scan(good.subarray(0, -13)), null);
  assert.equal(await scan(fixture(10, 10, () => 1, { interlace: 1 })), null);
  assert.equal(await scan(Buffer.concat([good.subarray(0, 33), chunk('acTL', Buffer.alloc(8)), good.subarray(33)])), null);
  let read = false;
  assert.equal(await pngBounds({ size: 13 * 1024 * 1024, bytes() { read = true; } }), null);
  assert.equal(read, false);
  assert.equal(await pngBounds({ size: 80, bytes() { throw new Error('unavailable'); } }), null);
  assert.equal(validCrop([80, 80, 10, 0, 71, 10]), false);
  assert.equal(validCrop([80, 80, 0, 0, 0, 0]), false);
  assert.deepEqual(frameStyle(undefined, [0, 1, 2]), frameStyle());
});
