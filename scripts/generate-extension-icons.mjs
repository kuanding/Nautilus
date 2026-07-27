import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { deflateSync } from "node:zlib";

const root = path.resolve(import.meta.dirname, "..");
const outputDirectory = path.join(root, "chrome-extension", "icons");
const sizes = [16, 32, 48, 128];
const scale = 4;

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const scanlines = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    scanlines[rowStart] = 0;
    rgba.copy(scanlines, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(scanlines, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function colorAt(highSize, x, y) {
  const unit = highSize / 64;
  const radius = 12 * unit;
  const left = Math.max(0, radius - x);
  const right = Math.max(0, x - (highSize - radius));
  const top = Math.max(0, radius - y);
  const bottom = Math.max(0, y - (highSize - radius));
  const outsideCorner =
    (left && top && Math.hypot(left, top) > radius) ||
    (right && top && Math.hypot(right, top) > radius) ||
    (left && bottom && Math.hypot(left, bottom) > radius) ||
    (right && bottom && Math.hypot(right, bottom) > radius);
  if (outsideCorner) return [0, 0, 0, 0];

  const cx = highSize / 2;
  const cy = highSize / 2;
  const dx = x - cx;
  const dy = y - cy;
  const distance = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
  const stroke = 1.55 * unit;
  const rings = [3, 8, 14].map((value) => value * unit);
  const blueRing = rings.some((ring) => Math.abs(distance - ring) <= stroke);
  const outerRing = Math.abs(distance - 20 * unit) <= stroke;
  const yellowArc = outerRing && angle >= Math.PI * 0.08 && angle <= Math.PI * 1.75;
  const blueTail =
    outerRing && angle > Math.PI * 1.75 && angle <= Math.PI * 1.94;

  if (yellowArc) return [252, 194, 0, 255];
  if (blueRing || blueTail) return [58, 202, 249, 255];
  return [10, 61, 92, 255];
}

function renderIcon(size) {
  const highSize = size * scale;
  const high = new Uint8Array(highSize * highSize * 4);
  for (let y = 0; y < highSize; y += 1) {
    for (let x = 0; x < highSize; x += 1) {
      const color = colorAt(highSize, x + 0.5, y + 0.5);
      high.set(color, (y * highSize + x) * 4);
    }
  }

  const output = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const totals = [0, 0, 0, 0];
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const offset = ((y * scale + sy) * highSize + x * scale + sx) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            totals[channel] += high[offset + channel];
          }
        }
      }
      const outputOffset = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        output[outputOffset + channel] = Math.round(totals[channel] / scale ** 2);
      }
    }
  }
  return encodePng(size, size, output);
}

await mkdir(outputDirectory, { recursive: true });
await Promise.all(
  sizes.map((size) =>
    writeFile(path.join(outputDirectory, `icon-${size}.png`), renderIcon(size)),
  ),
);
