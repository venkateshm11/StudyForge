// Generates solid Warm Premium STUDYFORGE PNG icons (zero external dependencies)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (~c) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, size, drawPixel) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a = 255] = drawPixel(x, y, size);
      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, png);
}

const BG = [0x19, 0x1b, 0x20, 255];
const PANEL = [0x22, 0x25, 0x2a, 255];
const GOLD = [0xd9, 0xa6, 0x5b, 255];
const IVORY = [0xf3, 0xf0, 0xe9, 255];

function inRect(u, v, x0, y0, x1, y1) {
  return u >= x0 && u <= x1 && v >= y0 && v <= y1;
}

function drawForgeIcon(maskable) {
  return (x, y, size) => {
    const u = x / size;
    const v = y / size;
    if (!maskable) {
      // Subtle gold outer border inside #191B20 frame
      if (inRect(u, v, 0.06, 0.06, 0.94, 0.94)) {
        const onBorder =
          u < 0.095 || u > 0.905 || v < 0.095 || v > 0.905;
        if (onBorder) return GOLD;
        // Scale glyph to fit nicely
        const gu = (u - 0.5) / 0.92 + 0.5;
        const gv = (v - 0.5) / 0.92 + 0.5;
        if (inRect(gu, gv, 0.28, 0.24, 0.72, 0.34)) return GOLD;
        if (inRect(gu, gv, 0.28, 0.24, 0.38, 0.76)) return GOLD;
        if (inRect(gu, gv, 0.28, 0.45, 0.65, 0.55)) return GOLD;
        if (inRect(gu, gv, 0.54, 0.66, 0.72, 0.76)) return IVORY;
        return PANEL;
      }
      return BG;
    } else {
      // Maskable safe zone (inner 66%)
      const gu = (u - 0.5) / 0.72 + 0.5;
      const gv = (v - 0.5) / 0.72 + 0.5;
      if (inRect(gu, gv, 0.28, 0.24, 0.72, 0.34)) return GOLD;
      if (inRect(gu, gv, 0.28, 0.24, 0.38, 0.76)) return GOLD;
      if (inRect(gu, gv, 0.28, 0.45, 0.65, 0.55)) return GOLD;
      if (inRect(gu, gv, 0.54, 0.66, 0.72, 0.76)) return IVORY;
      if (inRect(u, v, 0.14, 0.14, 0.86, 0.86)) {
        const onBorder = u < 0.165 || u > 0.835 || v < 0.165 || v > 0.835;
        if (onBorder) return GOLD;
        return PANEL;
      }
      return BG;
    }
  };
}

writePng('public/icons/icon-192.png', 192, drawForgeIcon(false));
writePng('public/icons/icon-512.png', 512, drawForgeIcon(false));
writePng('public/icons/icon-maskable-512.png', 512, drawForgeIcon(true));
writePng('public/icons/apple-touch-icon.png', 180, drawForgeIcon(false));
console.log('Generated STUDYFORGE PWA icons.');
