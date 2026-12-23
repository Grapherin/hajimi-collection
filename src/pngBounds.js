// Expo Go has no access to the app's Swift module. For common non-interlaced,
// 8-bit alpha PNGs, inspect only the alpha channel. Never re-encode the photo.
// Limit allocation and yield between chunks on the JS thread. Any unsupported
// format or error falls back to the original image and manual framing.
const maxBytes = 12 * 1024 * 1024;
const maxPixels = 8 * 1024 * 1024;
function scheduler() {
  let start = Date.now();
  return async () => {
    if (Date.now() - start < 12) return;
    await new Promise((done) => setTimeout(done, 0));
    start = Date.now();
  };
}

function check(value) {
  if (!value) throw new Error('Unsupported or damaged PNG');
}

// RFC 1951 canonical Huffman codes. Look up the next symbol in wire bit order.
function huffman(lengths) {
  const max = Math.max(...lengths);
  check(max >= 0 && max <= 15);
  const table = new Uint16Array(1 << max);
  let code = 0;
  for (let n = 1; n <= max; n++) {
    code *= 2;
    for (let symbol = 0; symbol < lengths.length; symbol++) {
      if (lengths[symbol] !== n) continue;
      check(code < 1 << n);
      let bits = 0;
      for (let i = 0; i < n; i++) bits = (bits << 1) | ((code >>> i) & 1);
      for (let j = bits; j < table.length; j += 1 << n) table[j] = (symbol << 4) | n;
      code++;
    }
  }
  return table;
}

const lengthBase = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const codeOrder = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
const fixedLiteral = huffman(Array.from({ length: 288 }, (_, i) =>
  i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
const fixedDistance = huffman(Array(32).fill(5));

async function inflate(data, size, yieldToUI) {
  check(data.length >= 6 && (data[0] & 15) === 8 && data[0] <= 120 &&
    !(data[1] & 32) && (data[0] * 256 + data[1]) % 31 === 0);
  const out = new Uint8Array(size);
  let bit = 16, used = 0, nextYield = 131072;
  const end = (data.length - 4) * 8;
  function peek() {
    const i = bit >>> 3;
    return (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16)) >>> (bit & 7);
  }
  function read(n) {
    const value = peek() & ((1 << n) - 1);
    bit += n;
    check(bit <= end);
    return value;
  }
  function decode(table) {
    const entry = table[peek() & (table.length - 1)];
    bit += entry & 15;
    check(entry && bit <= end);
    return entry >>> 4;
  }
  function dynamicTables() {
    const literals = read(5) + 257, distances = read(5) + 1, count = read(4) + 4;
    check(literals <= 286);
    const sizes = Array(19).fill(0);
    for (let i = 0; i < count; i++) sizes[codeOrder[i]] = read(3);
    const codes = huffman(sizes);
    const lengths = [];
    while (lengths.length < literals + distances) {
      const value = decode(codes);
      if (value < 16) lengths.push(value);
      else {
        check(value !== 16 || lengths.length > 0);
        const repeat = value === 16 ? read(2) + 3 : value === 17 ? read(3) + 3 : read(7) + 11;
        const n = value === 16 ? lengths[lengths.length - 1] : 0;
        for (let i = 0; i < repeat; i++) lengths.push(n);
      }
    }
    check(lengths.length === literals + distances && lengths[256] > 0);
    return [huffman(lengths.slice(0, literals)), huffman(lengths.slice(literals))];
  }

  let last = false, blocks = 0;
  while (!last) {
    check(++blocks <= 8192);
    if (blocks % 16 === 0) await yieldToUI();
    last = read(1) === 1;
    const type = read(2);
    check(type !== 3);
    if (type === 0) {
      bit = (bit + 7) & ~7;
      const n = read(16);
      check(read(16) === (n ^ 65535) && used + n <= size && bit + n * 8 <= end);
      out.set(data.subarray(bit / 8, bit / 8 + n), used);
      used += n;
      bit += n * 8;
      continue;
    }
    const [lit, dist] = type === 1 ? [fixedLiteral, fixedDistance] : dynamicTables();
    for (;;) {
      if (used >= nextYield) {
        await yieldToUI();
        nextYield = used + 131072;
      }
      const value = decode(lit);
      if (value === 256) break;
      if (value < 256) {
        check(used < size);
        out[used++] = value;
        continue;
      }
      const i = value - 257;
      check(i <= 28);
      const count = lengthBase[i] + (i < 8 || i === 28 ? 0 : read((i >>> 2) - 1));
      const d = decode(dist);
      const extra = (d >>> 1) - 1;
      const back = d < 4 ? d + 1 : ((2 + (d & 1)) << extra) + 1 + read(extra);
      check(d < 30 && back <= used && used + count <= size);
      for (let k = 0; k < count; k++, used++) out[used] = out[used - back];
    }
  }
  check(used === size && Math.ceil(bit / 8) === end / 8);
  let a = 1, b = 0;
  for (let i = 0; i < size; i++) {
    a += out[i];
    b += a;
    if ((i & 4095) === 4095) { a %= 65521; b %= 65521; }
    if ((i & 1048575) === 1048575) await yieldToUI();
  }
  const checksum = new DataView(data.buffer, data.byteOffset).getUint32(data.length - 4);
  check((b % 65521) * 65536 + a % 65521 === checksum);
  return out;
}

function paeth(left, up, corner) {
  const a = Math.abs(up - corner), b = Math.abs(left - corner);
  const c = Math.abs(left + up - 2 * corner);
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

async function scan(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  check(view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452);
  const w = view.getUint32(16), h = view.getUint32(20);
  const channels = bytes[25] === 6 ? 4 : bytes[25] === 4 ? 2 : 0;
  check(w && h && w <= 16384 && h <= 16384 && w * h <= maxPixels && channels &&
    bytes[24] === 8 && bytes[26] === 0 && bytes[27] === 0 && bytes[28] === 0);

  const compressed = new Uint8Array(bytes.length);
  let used = 0, ended = false, chunks = 0;
  for (let p = 33; p + 12 <= bytes.length;) {
    const len = view.getUint32(p);
    check(++chunks <= 8192 && p + len + 12 <= bytes.length);
    const tag = view.getUint32(p + 4);
    // Animated or EXIF-oriented input may not match the decoded on-screen pixels.
    check(tag !== 0x6163544c && tag !== 0x65584966);
    if (tag === 0x49454e44) { ended = true; break; }
    if (tag === 0x49444154) {
      compressed.set(bytes.subarray(p + 8, p + 8 + len), used);
      used += len;
    }
    p += len + 12;
  }
  check(ended && used > 0);
  const stride = w * channels + 1;
  const yieldToUI = scheduler();
  const pixels = await inflate(compressed.subarray(0, used), h * stride, yieldToUI);
  const above = new Uint8Array(w);
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) {
    if (y % 64 === 63) await yieldToUI();
    const filter = pixels[y * stride];
    check(filter <= 4);
    let left = 0, corner = 0;
    for (let x = 0, i = y * stride + channels; x < w; x++, i += channels) {
      const up = above[x];
      const predictor = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? up :
        filter === 3 ? (left + up) >>> 1 : paeth(left, up, corner);
      corner = up;
      left = above[x] = (pixels[i] + predictor) & 255;
      if (!left) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (x1 < 0) return null;
  const pad = Math.max(4, Math.ceil(Math.max(x1 - x0 + 1, y1 - y0 + 1) * 0.04));
  const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad);
  return [w, h, x, y, Math.min(w, x1 + pad + 1) - x, Math.min(h, y1 + pad + 1) - y];
}

export async function pngBounds(file) {
  try {
    if (!(file.size > 0 && file.size <= maxBytes)) return null;
    const data = await file.bytes();
    return data.length <= maxBytes ? await scan(data) : null;
  } catch {
    return null;
  }
}
