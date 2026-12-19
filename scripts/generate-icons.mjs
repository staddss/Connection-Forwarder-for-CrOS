import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '../app/icons');

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / lenSq);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectSdf(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

function blendPixel(rgba, idx, r, g, b, a) {
  const srcA = clamp01(a);
  if (srcA <= 0) return;
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  const outR = (r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA;
  const outG = (g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA;
  const outB = (b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA;
  rgba[idx] = Math.round(outR);
  rgba[idx + 1] = Math.round(outG);
  rgba[idx + 2] = Math.round(outB);
  rgba[idx + 3] = Math.round(outA * 255);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size * 0.455;
  const radius = size * 0.21;
  const cx = size / 2;
  const cy = size / 2;
  const aa = 1.0;

  // Glyph geometry in normalized [0, 1] coordinates
  const topY = 0.39;
  const botY = 0.61;
  const leftNode = [0.24, topY];
  const rightTip = [0.76, topY];
  const rightNode = [0.76, botY];
  const leftTip = [0.24, botY];
  const strokeHalf = size * 0.032;
  const arrowLen = 0.105;
  const arrowSpread = 0.09;
  const nodeOuter = size * 0.056;
  const nodeInner = size * 0.024;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const idx = (y * size + x) * 4;

      // Rounded square badge
      const bgSdf = roundedRectSdf(px, py, cx, cy, half, half, radius);
      const bgAlpha = clamp01(0.5 - bgSdf / aa);
      if (bgAlpha > 0) {
        const t = clamp01((px / size) * 0.6 + (py / size) * 0.6 - 0.1);
        // Indigo -> Blue gradient
        const r = Math.round(30 + (37 - 30) * t);
        const g = Math.round(41 + (99 - 41) * t);
        const b = Math.round(115 + (235 - 115) * t);
        blendPixel(rgba, idx, r, g, b, bgAlpha);

        // Subtle inner highlight border
        const borderAlpha = clamp01(1 - Math.abs(bgSdf + size * 0.012) / (size * 0.012));
        if (borderAlpha > 0 && bgSdf < 0) {
          blendPixel(rgba, idx, 191, 219, 254, borderAlpha * 0.22);
        }
      }

      // Top forwarding arrow (left -> right)
      const dTopLine = distToSegment(px, py, leftNode[0] * size, topY * size, (rightTip[0] - 0.01) * size, topY * size);
      const dTopHead1 = distToSegment(px, py, (rightTip[0] - arrowLen) * size, (topY - arrowSpread) * size, rightTip[0] * size, topY * size);
      const dTopHead2 = distToSegment(px, py, (rightTip[0] - arrowLen) * size, (topY + arrowSpread) * size, rightTip[0] * size, topY * size);
      const dTop = Math.min(dTopLine, dTopHead1, dTopHead2) - strokeHalf;
      const topAlpha = clamp01(0.5 - dTop / aa);
      if (topAlpha > 0) {
        blendPixel(rgba, idx, 255, 255, 255, topAlpha);
      }

      // Bottom forwarding arrow (right -> left)
      const dBotLine = distToSegment(px, py, (leftTip[0] + 0.01) * size, botY * size, rightNode[0] * size, botY * size);
      const dBotHead1 = distToSegment(px, py, (leftTip[0] + arrowLen) * size, (botY - arrowSpread) * size, leftTip[0] * size, botY * size);
      const dBotHead2 = distToSegment(px, py, (leftTip[0] + arrowLen) * size, (botY + arrowSpread) * size, leftTip[0] * size, botY * size);
      const dBot = Math.min(dBotLine, dBotHead1, dBotHead2) - strokeHalf;
      const botAlpha = clamp01(0.5 - dBot / aa);
      if (botAlpha > 0) {
        blendPixel(rgba, idx, 125, 211, 252, botAlpha);
      }

      // Left node ring
      const dLNode = Math.hypot(px - leftNode[0] * size, py - leftNode[1] * size);
      const lOuterA = clamp01(0.5 - (dLNode - nodeOuter) / aa);
      if (lOuterA > 0) {
        blendPixel(rgba, idx, 255, 255, 255, lOuterA);
        const lInnerA = clamp01(0.5 - (dLNode - nodeInner) / aa);
        if (lInnerA > 0) {
          blendPixel(rgba, idx, 30, 64, 175, lInnerA);
        }
      }

      // Right node ring
      const dRNode = Math.hypot(px - rightNode[0] * size, py - rightNode[1] * size);
      const rOuterA = clamp01(0.5 - (dRNode - nodeOuter) / aa);
      if (rOuterA > 0) {
        blendPixel(rgba, idx, 125, 211, 252, rOuterA);
        const rInnerA = clamp01(0.5 - (dRNode - nodeInner) / aa);
        if (rInnerA > 0) {
          blendPixel(rgba, idx, 30, 64, 175, rInnerA);
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

fs.mkdirSync(iconsDir, { recursive: true });
for (const size of [192, 512]) {
  const png = renderIcon(size);
  const outPath = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
