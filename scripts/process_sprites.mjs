import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { generateRiverAndBridgeAssets } from './generate_river_bridge_assets.mjs';

const PACK_DIR = path.resolve('Berserk_Survivor_2.5D_Sprites_Pack');
const SHEETS_DIR = path.join(PACK_DIR, '00_Sprite_Sheets_Completas');
const OUT_DIR = path.resolve('public/assets');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Extract a sub-rectangle from a pre-loaded RGBA raw buffer.
 */
function cropRaw(src, srcW, x, y, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    const srcOff = (sy * srcW + x) * 4;
    const dstOff = row * w * 4;
    src.copy(out, dstOff, srcOff, srcOff + w * 4);
  }
  return { data: out, width: w, height: h };
}

/**
 * Flood-fill background removal starting from all border pixels (and optional extra seeds),
 * plus optional interior trapped-hole removal matching a stricter predicate.
 */
function removeBackground(buf, w, h, opts) {
  const {
    isBg,
    isInteriorHole = null,
    minHoleArea = 20,
    defringeColor = null,
    featherEdge = true,
    softSmokeTop = false,
  } = opts;

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qHead = 0;
  let qTail = 0;

  const enqueueIfBg = (x, y) => {
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    if (isBg(buf[i], buf[i + 1], buf[i + 2], x, y)) {
      visited[p] = 1;
      bgMask[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(w - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) enqueueIfBg(x - 1, y);
    if (x < w - 1) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y < h - 1) enqueueIfBg(x, y + 1);
  }

  // Optional: detect interior trapped holes (e.g. slate blue between legs or pure white between bridge posts)
  if (isInteriorHole) {
    const holeVis = new Uint8Array(w * h);
    const comp = new Int32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const start = y * w + x;
        if (bgMask[start] || holeVis[start]) continue;
        const si = start * 4;
        if (!isInteriorHole(buf[si], buf[si + 1], buf[si + 2], x, y)) continue;
        let ch = 0;
        let ct = 0;
        holeVis[start] = 1;
        comp[ct++] = start;
        while (ch < ct) {
          const p = comp[ch++];
          const px = p % w;
          const py = (p - px) / w;
          const neighbors = [
            px > 0 ? p - 1 : -1,
            px < w - 1 ? p + 1 : -1,
            py > 0 ? p - w : -1,
            py < h - 1 ? p + w : -1,
          ];
          for (const np of neighbors) {
            if (np < 0 || bgMask[np] || holeVis[np]) continue;
            const ni = np * 4;
            if (isInteriorHole(buf[ni], buf[ni + 1], buf[ni + 2], np % w, (np / w) | 0)) {
              holeVis[np] = 1;
              comp[ct++] = np;
            }
          }
        }
        if (ct >= minHoleArea) {
          for (let k = 0; k < ct; k++) {
            bgMask[comp[k]] = 1;
          }
        }
      }
    }
  }

  // Apply transparency to bgMask
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p]) {
      buf[p * 4 + 3] = 0;
    }
  }

  // Optional soft smoke alpha on top portion (for chimney smoke on white background)
  if (softSmokeTop) {
    const topLimit = Math.floor(h * 0.28);
    for (let y = 0; y < topLimit; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (bgMask[p]) continue;
        const i = p * 4;
        const r = buf[i], g = buf[i + 1], b = buf[i + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const luma = (r + g + b) / 3;
        if (sat < 18 && luma > 130) {
          // Smooth smoke opacity: brighter gray -> more translucent
          const alpha = Math.max(0, Math.min(255, Math.round(((248 - luma) / 118) * 230)));
          buf[i] = 95;
          buf[i + 1] = 95;
          buf[i + 2] = 100;
          buf[i + 3] = alpha;
        }
      }
    }
  }

  // 1px edge defringe & feathering for pixels adjacent to bgMask
  if (featherEdge && defringeColor) {
    const [br, bg, bb] = defringeColor;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (bgMask[p]) continue;
        let bgNeighbors = 0;
        if (bgMask[p - 1]) bgNeighbors++;
        if (bgMask[p + 1]) bgNeighbors++;
        if (bgMask[p - w]) bgNeighbors++;
        if (bgMask[p + w]) bgNeighbors++;
        if (bgNeighbors === 0) continue;
        const i = p * 4;
        const d = colorDist(buf[i], buf[i + 1], buf[i + 2], br, bg, bb);
        if (d < 55) {
          const factor = Math.max(0.15, Math.min(1, d / 55));
          buf[i + 3] = Math.round(buf[i + 3] * factor);
        }
      }
    }
  }
}

/**
 * Remove tiny isolated alpha speckles (e.g., stray 1-10px dots or corner numbers).
 */
function removeSmallIslands(buf, w, h, minArea = 25) {
  const vis = new Uint8Array(w * h);
  const comp = new Int32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (vis[p] || buf[p * 4 + 3] < 20) continue;
    let ch = 0, ct = 0;
    vis[p] = 1;
    comp[ct++] = p;
    while (ch < ct) {
      const cur = comp[ch++];
      const x = cur % w;
      const y = (cur - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const np = ny * w + nx;
          if (!vis[np] && buf[np * 4 + 3] >= 20) {
            vis[np] = 1;
            comp[ct++] = np;
          }
        }
      }
    }
    if (ct < minArea) {
      for (let k = 0; k < ct; k++) buf[comp[k] * 4 + 3] = 0;
    }
  }
}

/**
 * Keep only the largest connected non-transparent component (plus any nearby pieces within pad px, e.g., coins next to cart).
 */
function keepMainObject(buf, w, h, nearPad = 0) {
  const vis = new Uint8Array(w * h);
  const comp = new Int32Array(w * h);
  const comps = [];
  for (let p = 0; p < w * h; p++) {
    if (vis[p] || buf[p * 4 + 3] < 20) continue;
    let ch = 0, ct = 0;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    vis[p] = 1;
    comp[ct++] = p;
    while (ch < ct) {
      const cur = comp[ch++];
      const x = cur % w;
      const y = (cur - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const np = ny * w + nx;
          if (!vis[np] && buf[np * 4 + 3] >= 20) {
            vis[np] = 1;
            comp[ct++] = np;
          }
        }
      }
    }
    comps.push({ pixels: comp.slice(0, ct), count: ct, minX, minY, maxX, maxY });
  }
  if (comps.length === 0) return;
  comps.sort((a, b) => b.count - a.count);
  const main = comps[0];
  for (let idx = 1; idx < comps.length; idx++) {
    const c = comps[idx];
    const nearMain =
      nearPad > 0 &&
      c.maxX >= main.minX - nearPad &&
      c.minX <= main.maxX + nearPad &&
      c.maxY >= main.minY - nearPad &&
      c.minY <= main.maxY + nearPad &&
      c.minY >= main.minY + (main.maxY - main.minY) * 0.45;
    if (!nearMain) {
      for (let k = 0; k < c.pixels.length; k++) {
        buf[c.pixels[k] * 4 + 3] = 0;
      }
    }
  }
}

/**
 * Find tight bounding box of non-transparent pixels.
 */
function getAlphaBBox(buf, w, h, alphaThresh = 16) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (buf[(y * w + x) * 4 + 3] >= alphaThresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

async function saveTightPng(buf, w, h, outPath, opts = {}) {
  const { pad = 2, maxWidth = null, maxHeight = null, flipX = false } = opts;
  const bb = getAlphaBBox(buf, w, h);
  const x0 = Math.max(0, bb.x - pad);
  const y0 = Math.max(0, bb.y - pad);
  const x1 = Math.min(w, bb.x + bb.w + pad);
  const y1 = Math.min(h, bb.y + bb.h + pad);
  const cw = x1 - x0;
  const ch = y1 - y0;
  const cropped = cropRaw(buf, w, x0, y0, cw, ch);

  ensureDir(path.dirname(outPath));
  let img = sharp(cropped.data, { raw: { width: cw, height: ch, channels: 4 } });
  if (flipX) {
    img = img.flop();
  }
  if (maxWidth || maxHeight) {
    img = img.resize({ width: maxWidth ?? undefined, height: maxHeight ?? undefined, fit: 'inside', withoutEnlargement: true });
  }
  const info = await img.png({ compressionLevel: 8 }).toFile(outPath);
  return { width: info.width, height: info.height };
}

/**
 * Pack an array of cleaned frame buffers into a single bottom-center aligned horizontal strip PNG.
 */
async function saveCenteredStrip(frames, outPath) {
  const trimmed = frames.map((f) => {
    const bb = getAlphaBBox(f.data, f.width, f.height);
    const pad = 2;
    const x0 = Math.max(0, bb.x - pad);
    const y0 = Math.max(0, bb.y - pad);
    const x1 = Math.min(f.width, bb.x + bb.w + pad);
    const y1 = Math.min(f.height, bb.y + bb.h + pad);
    return cropRaw(f.data, f.width, x0, y0, x1 - x0, y1 - y0);
  });

  const cellW = Math.max(...trimmed.map((t) => t.width)) + 4;
  const cellH = Math.max(...trimmed.map((t) => t.height)) + 4;
  const stripW = cellW * trimmed.length;
  const strip = Buffer.alloc(stripW * cellH * 4);

  trimmed.forEach((t, idx) => {
    // Align center-center inside each cell (ideal for flying rotating projectiles)
    const ox = idx * cellW + Math.floor((cellW - t.width) / 2);
    const oy = Math.floor((cellH - t.height) / 2);
    for (let y = 0; y < t.height; y++) {
      for (let x = 0; x < t.width; x++) {
        const si = (y * t.width + x) * 4;
        const di = ((oy + y) * stripW + (ox + x)) * 4;
        strip[di] = t.data[si];
        strip[di + 1] = t.data[si + 1];
        strip[di + 2] = t.data[si + 2];
        strip[di + 3] = t.data[si + 3];
      }
    }
  });

  ensureDir(path.dirname(outPath));
  await sharp(strip, { raw: { width: stripW, height: cellH, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(outPath);

  return { frames: trimmed.length, frameWidth: cellW, frameHeight: cellH, width: stripW, height: cellH };
}

async function saveAlignedStrip(frames, outPath) {
  const trimmed = frames.map((f) => {
    const bb = getAlphaBBox(f.data, f.width, f.height);
    const pad = 2;
    const x0 = Math.max(0, bb.x - pad);
    const y0 = Math.max(0, bb.y - pad);
    const x1 = Math.min(f.width, bb.x + bb.w + pad);
    const y1 = Math.min(f.height, bb.y + bb.h + pad);
    return cropRaw(f.data, f.width, x0, y0, x1 - x0, y1 - y0);
  });

  const cellW = Math.max(...trimmed.map((t) => t.width)) + 4;
  const cellH = Math.max(...trimmed.map((t) => t.height)) + 4;
  const stripW = cellW * trimmed.length;
  const strip = Buffer.alloc(stripW * cellH * 4);

  trimmed.forEach((t, idx) => {
    // Align bottom-center inside each cell
    const ox = idx * cellW + Math.floor((cellW - t.width) / 2);
    const oy = cellH - t.height - 2;
    for (let y = 0; y < t.height; y++) {
      for (let x = 0; x < t.width; x++) {
        const si = (y * t.width + x) * 4;
        const di = ((oy + y) * stripW + (ox + x)) * 4;
        strip[di] = t.data[si];
        strip[di + 1] = t.data[si + 1];
        strip[di + 2] = t.data[si + 2];
        strip[di + 3] = t.data[si + 3];
      }
    }
  });

  ensureDir(path.dirname(outPath));
  await sharp(strip, { raw: { width: stripW, height: cellH, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(outPath);

  return { frames: trimmed.length, frameWidth: cellW, frameHeight: cellH, width: stripW, height: cellH };
}

/**
 * Extract an isometric 2:1 diamond tile (256x128) cleanly from the top diamond face of a painted Sheet 03 tile!
 */
async function extractIsoTile(srcData, srcW, rx, ry, rw, rh, outPath) {
  const crop = cropRaw(srcData, srcW, rx, ry, rw, rh);
  // Remove dark sheet background RGB(33, 48, 56)
  removeBackground(crop.data, crop.width, crop.height, {
    isBg: (r, g, b) => colorDist(r, g, b, 33, 48, 56) < 28,
    featherEdge: false,
  });
  const bb = getAlphaBBox(crop.data, crop.width, crop.height, 40);
  // Top face of the 3D isometric tile block occupies top ~82% of its bounding box height
  // (bottom ~18% is the side bevel thickness). Masking an inner diamond extracts the exact flat walkable top surface!
  const topH = Math.round(bb.h * 0.80);
  const topCrop = cropRaw(crop.data, crop.width, bb.x, bb.y, bb.w, topH);

  // Resize top surface to 256x128 and apply crisp 2:1 isometric diamond alpha mask (with 1px overlap anti-seam)
  const TW = 256;
  const TH = 128;
  const resized = await sharp(topCrop.data, { raw: { width: topCrop.width, height: topCrop.height, channels: 4 } })
    .resize(TW, TH, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer();

  const cx = TW / 2;
  const cy = TH / 2;
  // Slightly inset source sampling by scaling 108% so the black outer bevel border of the sheet art is excluded!
  const insetBuf = await sharp(topCrop.data, { raw: { width: topCrop.width, height: topCrop.height, channels: 4 } })
    .extract({
      left: Math.round(topCrop.width * 0.05),
      top: Math.round(topCrop.height * 0.05),
      width: Math.round(topCrop.width * 0.90),
      height: Math.round(topCrop.height * 0.90),
    })
    .resize(TW, TH, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer();

  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const dx = Math.abs(x + 0.5 - cx) / (TW / 2);
      const dy = Math.abs(y + 0.5 - cy) / (TH / 2);
      const d = dx + dy;
      const i = (y * TW + x) * 4;
      if (d > 1.015) {
        insetBuf[i + 3] = 0;
      } else if (d > 0.995) {
        const edgeA = Math.max(0, Math.min(1, (1.015 - d) / 0.02));
        insetBuf[i + 3] = Math.round(insetBuf[i + 3] * edgeA);
      } else {
        insetBuf[i + 3] = 255;
      }
    }
  }

  ensureDir(path.dirname(outPath));
  await sharp(insetBuf, { raw: { width: TW, height: TH, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(outPath);
  return { width: TW, height: TH };
}

async function loadRaw(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function cleanSheet01Cell(srcData, srcW, x0, x1, y0, y1) {
  // Inset by 3px to skip the bright cell border lines completely
  const ix0 = x0 + 3;
  const iy0 = y0 + 3;
  const w = Math.max(10, x1 - x0 - 6);
  const h = Math.max(10, y1 - y0 - 6);
  const crop = cropRaw(srcData, srcW, ix0, iy0, w, h);

  // Erase only the tiny top-left digit badge ("1".."6") in [0..14, 0..18] without touching sword tips
  for (let y = 0; y < Math.min(18, h); y++) {
    for (let x = 0; x < Math.min(14, w); x++) {
      const i = (y * w + x) * 4;
      const r = crop.data[i], g = crop.data[i + 1], b = crop.data[i + 2];
      // Digit badge is pale slate/white without dark black outline around it
      if (r > 90 && g > 100 && b > 105 && Math.abs(r - b) < 25) {
        crop.data[i] = 71;
        crop.data[i + 1] = 85;
        crop.data[i + 2] = 98;
      }
    }
  }

  // Remove slate-blue cell bg RGB(71, 85, 98) and flat blue-gray ground shadow RGB(46, 58, 70)
  removeBackground(crop.data, w, h, {
    isBg: (r, g, b) => {
      const dMain = colorDist(r, g, b, 71, 85, 98);
      const dShadow = colorDist(r, g, b, 46, 59, 71);
      // Require cool blue-slate tint (b >= r + 3) so steel/warm armor/boots are never eaten
      const isCoolSlate = b >= r + 3 && g >= r;
      if (dMain < 28 && isCoolSlate) return true;
      if (dShadow < 18 && b >= r + 8) return true;
      return false;
    },
    isInteriorHole: (r, g, b) => {
      const dMain = colorDist(r, g, b, 71, 85, 98);
      return dMain < 19 && b >= r + 6 && g >= r + 2;
    },
    minHoleArea: 14,
    defringeColor: [71, 85, 98],
    featherEdge: true,
  });

  removeSmallIslands(crop.data, w, h, 24);
  // Keep main hero body + sword/cape/vfx, dropping any detached top-left cell number remnant
  keepMainObject(crop.data, w, h, 24);
  return crop;
}

function cleanDarkPanelRegion(srcData, srcW, x, y, w, h, bgRgb, tol = 28, interiorTol = 18) {
  const crop = cropRaw(srcData, srcW, x, y, w, h);
  const [br, bg, bb] = bgRgb;
  removeBackground(crop.data, w, h, {
    isBg: (r, g, b) => colorDist(r, g, b, br, bg, bb) < tol,
    isInteriorHole: interiorTol > 0
      ? (r, g, b) => colorDist(r, g, b, br, bg, bb) < interiorTol && b >= r + 4
      : null,
    minHoleArea: 22,
    defringeColor: bgRgb,
    featherEdge: true,
  });
  removeSmallIslands(crop.data, w, h, 20);
  return crop;
}

function cleanWhiteBgRegion(srcData, srcW, x, y, w, h, opts = {}) {
  const {
    bgThresh = 236,
    holeThresh = 245,
    minHoleArea = 28,
    softSmokeTop = false,
    removeInteriorHoles = true,
  } = opts;
  const crop = cropRaw(srcData, srcW, x, y, w, h);
  removeBackground(crop.data, w, h, {
    isBg: (r, g, b) => {
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC >= bgThresh && (maxC - minC) < 26;
    },
    isInteriorHole: removeInteriorHoles
      ? (r, g, b) => {
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          return minC >= holeThresh && (maxC - minC) < 12;
        }
      : null,
    minHoleArea,
    defringeColor: [255, 255, 255],
    featherEdge: true,
    softSmokeTop,
  });
  removeSmallIslands(crop.data, w, h, 18);
  return crop;
}

/**
 * Compute Manhattan/BFS distance (0..maxDist) of each opaque pixel from the nearest transparent pixel,
 * then un-premultiply white background matte and apply a smooth alpha feather on soft-fade ground skirts.
 * Eliminates the pale white/beige rim left when white-BG painted buildings sit on dark ground.
 */
function defringeWhiteMatte(buf, w, h, opts = {}) {
  const {
    skirtStartYRatio = 0.48,
    skirtFeatherPx = 10,
    edgeUnmattePx = 2,
    paleTrimThresh = 205,
  } = opts;

  // Step 1 (optional): trim outer connected pale-beige fade pixels ONLY in the lower ground skirt
  if (skirtFeatherPx > 0 && paleTrimThresh < 255) {
    const startY = Math.floor(h * skirtStartYRatio);
    const vis = new Uint8Array(w * h);
    const q = new Int32Array(w * h);
    let qh = 0;
    let qt = 0;
    // Seed from transparent pixels adjacent to opaque pixels in the lower skirt
    for (let y = startY; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (buf[p * 4 + 3] === 0) {
          vis[p] = 1;
          q[qt++] = p;
        }
      }
    }
    while (qh < qt) {
      const cur = q[qh++];
      const x = cur % w;
      const y = (cur - x) / w;
      const nbs = [
        x > 0 ? cur - 1 : -1,
        x < w - 1 ? cur + 1 : -1,
        y > startY ? cur - w : -1,
        y < h - 1 ? cur + w : -1,
      ];
      for (const np of nbs) {
        if (np < 0 || vis[np]) continue;
        const i = np * 4;
        if (buf[i + 3] === 0) continue;
        const r = buf[i], g = buf[i + 1], b = buf[i + 2];
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        // Very pale beige/off-white faded dirt painted over white BG (not dark ink outlines)
        if (minC >= paleTrimThresh && maxC - minC < 36) {
          buf[i + 3] = 0;
          vis[np] = 1;
          q[qt++] = np;
        }
      }
    }
  }

  // Step 2: BFS distance field from transparent pixels up to maxDist
  const maxDist = Math.max(edgeUnmattePx, skirtFeatherPx) + 2;
  const dist = new Uint8Array(w * h);
  dist.fill(255);
  const q = new Int32Array(w * h);
  let qh = 0;
  let qt = 0;

  for (let p = 0; p < w * h; p++) {
    if (buf[p * 4 + 3] < 20) {
      dist[p] = 0;
      q[qt++] = p;
    }
  }
  while (qh < qt) {
    const cur = q[qh++];
    const d = dist[cur];
    if (d >= maxDist) continue;
    const x = cur % w;
    const y = (cur - x) / w;
    const nd = d + 1;
    if (x > 0 && dist[cur - 1] > nd) { dist[cur - 1] = nd; q[qt++] = cur - 1; }
    if (x < w - 1 && dist[cur + 1] > nd) { dist[cur + 1] = nd; q[qt++] = cur + 1; }
    if (y > 0 && dist[cur - w] > nd) { dist[cur - w] = nd; q[qt++] = cur - w; }
    if (y < h - 1 && dist[cur + w] > nd) { dist[cur + w] = nd; q[qt++] = cur + w; }
  }

  // Step 3: Un-premultiply white matte on outer edge pixels & smoothly feather ground skirt
  const skirtY = Math.floor(h * skirtStartYRatio);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = dist[p];
      if (d === 0 || d > maxDist) continue;
      const i = p * 4;
      const a0 = buf[i + 3];
      if (a0 === 0) continue;

      let r = buf[i];
      let g = buf[i + 1];
      let b = buf[i + 2];
      const luma = (r + g + b) / 3;
      const inSkirt = skirtFeatherPx > 0 && y >= skirtY;

      // Un-matte bright white-blended halo pixels on the outer 1-2px (all around) or outer skirt
      if (d <= edgeUnmattePx && luma > 135) {
        const estA = Math.max(0.18, Math.min(1, (255 - luma) / 140));
        r = Math.max(0, Math.min(255, Math.round((r - (1 - estA) * 255) / estA)));
        g = Math.max(0, Math.min(255, Math.round((g - (1 - estA) * 255) / estA)));
        b = Math.max(0, Math.min(255, Math.round((b - (1 - estA) * 255) / estA)));
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = Math.round(a0 * estA);
      }

      // Smooth fade-out on soft dirt ground skirt so the building melts seamlessly into the ground
      if (inSkirt && d <= skirtFeatherPx) {
        const t = (d - 0.5) / skirtFeatherPx;
        const smooth = t * t * (3 - 2 * t); // smoothstep 0..1
        // Also gently un-matte pale dirt pixels inside the fade band
        if (luma > 145) {
          const factor = Math.max(0.35, smooth);
          buf[i] = Math.max(0, Math.min(255, Math.round((buf[i] - (1 - factor) * 245) / factor)));
          buf[i + 1] = Math.max(0, Math.min(255, Math.round((buf[i + 1] - (1 - factor) * 245) / factor)));
          buf[i + 2] = Math.max(0, Math.min(255, Math.round((buf[i + 2] - (1 - factor) * 245) / factor)));
        }
        buf[i + 3] = Math.round(Math.min(buf[i + 3], a0 * smooth));
      }
    }
  }
}

/**
 * Make a square RGBA raw texture 100% seamlessly tileable by blending a soft toroidal mirror band
 * across the horizontal and vertical wrap seams (removes subtle brightness jumps between tile repeats).
 */
function makeSeamlessTile(buf, w, h, blendPx = 36) {
  const src = Buffer.from(buf);
  // Shift by (w/2, h/2) so original edges move to center, then smooth-blend the center cross with original
  const out = Buffer.from(src);
  for (let y = 0; y < h; y++) {
    const dy = Math.min(y, h - 1 - y);
    const wy = dy < blendPx ? 0.5 * (1 - Math.cos((Math.PI * dy) / blendPx)) : 1;
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x);
      const wx = dx < blendPx ? 0.5 * (1 - Math.cos((Math.PI * dx) / blendPx)) : 1;
      const weight = wx * wy;
      if (weight >= 0.999) continue;
      const sx = (x + (w >> 1)) % w;
      const sy = (y + (h >> 1)) % h;
      const di = (y * w + x) * 4;
      const si = (sy * w + sx) * 4;
      out[di] = Math.round(src[di] * weight + src[si] * (1 - weight));
      out[di + 1] = Math.round(src[di + 1] * weight + src[si + 1] * (1 - weight));
      out[di + 2] = Math.round(src[di + 2] * weight + src[si + 2] * (1 - weight));
      out[di + 3] = 255;
    }
  }
  return out;
}

async function copyFileSafe(src, dst) {
  ensureDir(path.dirname(dst));
  fs.copyFileSync(src, dst);
  const m = await sharp(dst).metadata();
  return { width: m.width, height: m.height };
}

async function main() {
  console.log('=== Processing Berserk 2.5D Clean Sprites ===');
  ensureDir(OUT_DIR);
  const manifest = {};

  // -------------------------------------------------------
  // 1. SHEET 01: Guts (Espadachim Negro) + VFX
  // -------------------------------------------------------
  const s1 = await loadRaw(path.join(SHEETS_DIR, '01_Herois_Inimigos_Itens_Base.png'));

  const heroStrips = [
    { key: 'hero_idle', y0: 269, y1: 448, scale: 1.0, cells: [[57, 232], [236, 411], [416, 591], [595, 771]] },
    { key: 'hero_walk', y0: 269, y1: 448, scale: 1.0, cells: [[819, 994], [998, 1174], [1178, 1353], [1357, 1533], [1537, 1713], [1717, 1892]] },
    { key: 'hero_attack', y0: 509, y1: 691, scale: 1.04, cells: [[57, 232], [236, 411], [415, 591], [595, 771], [774, 950]] },
    { key: 'hero_cannon', y0: 509, y1: 691, scale: 1.0, cells: [[998, 1171], [1175, 1347], [1352, 1525]] },
    { key: 'hero_rage', y0: 509, y1: 691, scale: 1.05, cells: [[1572, 1745], [1749, 1923], [1927, 2101], [2105, 2278]] },
  ];

  for (const strip of heroStrips) {
    const frames = [];
    for (let fi = 0; fi < strip.cells.length; fi++) {
      const [cx0, cx1] = strip.cells[fi];
      const cell = cleanSheet01Cell(s1.data, s1.width, cx0, cx1, strip.y0, strip.y1);
      // Clean crimson blood smears & red slash arcs on hero_attack into gleaming silver-steel wind trails
      if (strip.key === 'hero_attack') {
        const cw = cell.width;
        const ch = cell.height;
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const i = (y * cw + x) * 4;
            if (cell.data[i + 3] < 20) continue;
            // On frames 0-1, only clean blade blood smears on the left/upper blade;
            // on frames 2-4, clean the huge crimson slash arcs & blade on right/top/bottom
            const inSlashOrBlade =
              fi <= 1
                ? x < cw * 0.45 && y < ch * 0.55
                : x > cw * 0.62 || y < ch * 0.25 || y > ch * 0.68;
            if (!inSlashOrBlade) continue;
            const r = cell.data[i];
            const g = cell.data[i + 1];
            const b = cell.data[i + 2];
            const isCrimson =
              r > 52 && r - g >= 16 && r - b >= 18 && Math.abs(g - b) <= 22 && g < r * 0.82;
            const isPalePink =
              r > 150 && r - g >= 10 && r - b >= 10 && Math.abs(g - b) <= 20;
            if (isCrimson || isPalePink) {
              const boost = isPalePink ? 18 : r > 125 ? 46 : 30;
              const steel = Math.min(246, Math.round(r * 0.66 + g * 0.36 + boost));
              cell.data[i] = Math.round(steel * 0.92);
              cell.data[i + 1] = Math.round(steel * 0.96);
              cell.data[i + 2] = steel;
            }
          }
        }
      }
      if (strip.scale !== 1.0) {
        const scaledW = Math.round(cell.width * strip.scale);
        const scaledH = Math.round(cell.height * strip.scale);
        const resized = await sharp(cell.data, {
          raw: { width: cell.width, height: cell.height, channels: 4 },
        })
          .resize(scaledW, scaledH, { kernel: 'lanczos3' })
          .ensureAlpha()
          .raw()
          .toBuffer();
        frames.push({ data: resized, width: scaledW, height: scaledH });
      } else {
        frames.push(cell);
      }
    }
    const rel = `hero/${strip.key}.png`;
    const meta = await saveAlignedStrip(frames, path.join(OUT_DIR, rel));
    manifest[strip.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${strip.key}: ${meta.frames}f ${meta.frameWidth}x${meta.frameHeight}`);
  }

  // Sheet 01 VFX: Corte de Sangue (4 frames — only used when hitting enemy mobs; remove slate-blue cell bg & digits!)
  const vfxY0 = 1520, vfxY1 = 1690;
  const slashCells = [[60, 224], [228, 392], [396, 560], [564, 728]];
  const slashFrames = slashCells.map(([cx0, cx1]) => {
    const c = cropRaw(s1.data, s1.width, cx0 + 4, vfxY0 + 18, cx1 - cx0 - 8, vfxY1 - vfxY0 - 22);
    // Keep only warm red/crimson blood pixels and dark crimson outlines; strip slate-blue cell bg & top-left digits
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const r = c.data[i], g = c.data[i + 1], b = c.data[i + 2];
        const isTopLeftDigit = x < 26 && y < 34;
        const isBlood = r > b + 18 && r > g + 14;
        const isDarkBloodEdge = r > b + 6 && r < 95 && g < 65 && b < 65;
        if (isTopLeftDigit || (!isBlood && !isDarkBloodEdge)) {
          c.data[i + 3] = 0;
        }
      }
    }
    removeSmallIslands(c.data, c.width, c.height, 14);
    return c;
  });
  manifest.vfx_corte_sangue = {
    src: 'assets/vfx/corte_sangue.png',
    ...(await saveAlignedStrip(slashFrames, path.join(OUT_DIR, 'vfx/corte_sangue.png'))),
  };

  const singleVfxS1 = [
    { key: 'vfx_onda_espada', x: 750, y: 1538, w: 168, h: 146 },
    { key: 'vfx_fogo_marca', x: 924, y: 1538, w: 168, h: 146 },
    { key: 'vfx_tornado', x: 1098, y: 1538, w: 168, h: 146 },
    { key: 'vfx_bola_fogo', x: 1272, y: 1538, w: 168, h: 146 },
  ];
  for (const v of singleVfxS1) {
    const c = cleanDarkPanelRegion(s1.data, s1.width, v.x, v.y, v.w, v.h, [34, 48, 57], 32, 0);
    const rel = `vfx/${v.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel));
    manifest[v.key] = { src: `assets/${rel}`, ...meta };
  }

  // -------------------------------------------------------
  // 2. SHEET 02: Baú (3f), Carrinho (3f), Obstáculos & HUD (CLEAN!)
  // -------------------------------------------------------
  const s2 = await loadRaw(path.join(SHEETS_DIR, '02_Classes_Avancadas_Evolucoes_Bosses.png'));

  // Baú Amaldiçoado 3 frames strictly below header text and above footer labels (keepMainObject strips arrows/borders)
  const chestRegions = [
    [60, 1580, 118, 95],
    [206, 1572, 118, 102],
    [346, 1568, 128, 106],
  ];
  const chestFrames = chestRegions.map(([x, y, w, h]) => {
    const c = cleanDarkPanelRegion(s2.data, s2.width, x, y, w, h, [31, 41, 51], 24, 15);
    keepMainObject(c.data, c.width, c.height, 0);
    return c;
  });
  manifest.prop_bau = {
    src: 'assets/props/bau_amaldicoado.png',
    ...(await saveAlignedStrip(chestFrames, path.join(OUT_DIR, 'props/bau_amaldicoado.png'))),
  };

  // Carrinho de Guerra 3 frames intact wheels (nearPad=18 keeps spilled gold coins on broken cart!)
  const cartRegions = [
    [504, 1584, 122, 92],
    [652, 1584, 124, 92],
    [820, 1584, 120, 92],
  ];
  const cartFrames = cartRegions.map(([x, y, w, h]) => {
    const c = cleanDarkPanelRegion(s2.data, s2.width, x, y, w, h, [31, 41, 51], 24, 15);
    keepMainObject(c.data, c.width, c.height, 18);
    return c;
  });
  manifest.prop_carrinho = {
    src: 'assets/props/carrinho_guerra.png',
    ...(await saveAlignedStrip(cartFrames, path.join(OUT_DIR, 'props/carrinho_guerra.png'))),
  };

  // Altar, Pilar de Ossos/Tocha, Barricada de Espinhos
  const s2Props = [
    { key: 'prop_altar', x: 960, y: 1515, w: 185, h: 162, bg: [31, 41, 51], tol: 24, itol: 15 },
    { key: 'prop_pilar_tocha', x: 1148, y: 1515, w: 145, h: 162, bg: [31, 41, 51], tol: 24, itol: 15 },
    { key: 'prop_barricada', x: 1305, y: 1525, w: 168, h: 150, bg: [31, 41, 51], tol: 24, itol: 16 },
  ];
  for (const p of s2Props) {
    const c = cleanDarkPanelRegion(s2.data, s2.width, p.x, p.y, p.w, p.h, p.bg, p.tol, p.itol);
    keepMainObject(c.data, c.width, c.height, 14);
    const rel = `props/${p.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel));
    manifest[p.key] = { src: `assets/${rel}`, ...meta };
  }

  // HUD elements cleanly extracted from Sheet 02 bottom-right (complete Health/EXP bar, zero label text!)
  const s2Hud = [
    { key: 'hud_barra_vida', x: 1520, y: 1545, w: 225, h: 100, mainOnly: true },
    { key: 'hud_critical', x: 1752, y: 1540, w: 115, h: 100, mainOnly: false },
    { key: 'hud_sangramento', x: 1872, y: 1540, w: 105, h: 105, mainOnly: true },
    { key: 'hud_level_up', x: 1982, y: 1545, w: 135, h: 95, mainOnly: true },
    { key: 'hud_behelit', x: 2120, y: 1545, w: 80, h: 100, mainOnly: true },
    { key: 'vfx_respingo_sangue', x: 2202, y: 1545, w: 96, h: 100, mainOnly: false },
  ];
  for (const h of s2Hud) {
    const c = cleanDarkPanelRegion(s2.data, s2.width, h.x, h.y, h.w, h.h, [31, 41, 51], 26, 0);
    if (h.mainOnly) keepMainObject(c.data, c.width, c.height, 4);
    const rel = `ui/${h.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel));
    manifest[h.key] = { src: `assets/${rel}`, ...meta };
  }

  // -------------------------------------------------------
  // 3. SHEET 03: Hand-painted Isometric Tiles + Props + VFX
  // -------------------------------------------------------
  const s3 = await loadRaw(path.join(SHEETS_DIR, 'Gemini_Generated_Image_jxqturjxqturjxqt.jpeg'));

  const s3Tiles = [
    { key: 'tile_pedras_castelo', x: 55, y: 245, w: 540, h: 315 },
    { key: 'tile_terra_arrasada', x: 615, y: 245, w: 540, h: 315 },
    { key: 'tile_chao_eclipse', x: 1180, y: 245, w: 540, h: 315 },
    { key: 'tile_lama_amaldicoada', x: 1740, y: 245, w: 540, h: 315 },
  ];
  for (const t of s3Tiles) {
    const rel = `tiles/${t.key}.png`;
    const meta = await extractIsoTile(s3.data, s3.width, t.x, t.y, t.w, t.h, path.join(OUT_DIR, rel));
    manifest[t.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${t.key}: ${meta.width}x${meta.height}`);
  }

  // -------------------------------------------------------
  // 3B. VALE DE GODO SEAMLESS GROUND TILES (Grass, Fairy Meadow, Dirt Path)
  // -------------------------------------------------------
  const mangaTileDir = path.join(SHEETS_DIR, 'manga_rebuild');
  const pradoSrcPath = path.join(mangaTileDir, 'tile_prado_fadas_src.jpg');
  const dirtSrcPath = path.join(mangaTileDir, 'tile_terra_trilha_src.jpg');

  // 1) Fairy Meadow tile (512x512 seamless highland grass with delicate pale wildflowers)
  const pradoOut = path.join(OUT_DIR, 'tiles/tile_prado_fadas.png');
  const pradoInfo = await sharp(pradoSrcPath)
    .resize(512, 512, { kernel: 'lanczos3' })
    .png({ compressionLevel: 8 })
    .toFile(pradoOut);
  manifest.tile_prado_fadas = { src: 'assets/tiles/tile_prado_fadas.png', width: pradoInfo.width, height: pradoInfo.height };
  console.log(`  [OK] tile_prado_fadas: ${pradoInfo.width}x${pradoInfo.height}`);

  // 2) Plain Valley Grass tile (512x512 exact same brushwork & palette, with tiny pale flowers muted into local grass)
  const pradoRaw = await sharp(pradoOut).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const gBuf = Buffer.from(pradoRaw.data);
  const gw = pradoRaw.info.width;
  const gh = pradoRaw.info.height;
  // Detect bright pale ivory/blue flower petals & their 2px halo and replace with shifted grass sample
  const flowerMask = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const p = y * gw + x;
      const i = p * 4;
      const r = gBuf[i], g = gBuf[i + 1], b = gBuf[i + 2];
      const luma = (r + g + b) / 3;
      const isPaleFlower = luma > 132 || (b > g + 8 && luma > 92) || (r > 130 && g > 130 && b > 115);
      if (isPaleFlower) {
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const nx = (x + dx + gw) % gw;
            const ny = (y + dy + gh) % gh;
            flowerMask[ny * gw + nx] = 1;
          }
        }
      }
    }
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const p = y * gw + x;
      if (!flowerMask[p]) continue;
      // Pick a nearby non-flower grass pixel deterministically using toroidal wrap
      let sx = (x + 29) % gw;
      let sy = (y + 17) % gh;
      for (let step = 0; step < 6 && flowerMask[sy * gw + sx]; step++) {
        sx = (sx + 23) % gw;
        sy = (sy + 31) % gh;
      }
      const di = p * 4;
      const si = (sy * gw + sx) * 4;
      gBuf[di] = pradoRaw.data[si];
      gBuf[di + 1] = pradoRaw.data[si + 1];
      gBuf[di + 2] = pradoRaw.data[si + 2];
      gBuf[di + 3] = 255;
    }
  }
  const gramaOut = path.join(OUT_DIR, 'tiles/tile_grama_vale.png');
  const gramaInfo = await sharp(gBuf, { raw: { width: gw, height: gh, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(gramaOut);
  manifest.tile_grama_vale = { src: 'assets/tiles/tile_grama_vale.png', width: gramaInfo.width, height: gramaInfo.height };
  console.log(`  [OK] tile_grama_vale: ${gramaInfo.width}x${gramaInfo.height}`);

  // 3) Dirt Path tile (extract single 1x1 quadrant, make 100% seamlessly tileable across wrap borders)
  const dirtMeta = await sharp(dirtSrcPath).metadata();
  const qW = Math.floor((dirtMeta.width ?? 1024) / 2);
  const qH = Math.floor((dirtMeta.height ?? 1024) / 2);
  const dirtOut = path.join(OUT_DIR, 'tiles/tile_terra_trilha.png');
  const dirtRaw = await sharp(dirtSrcPath)
    .extract({ left: 0, top: 0, width: qW, height: qH })
    .resize(384, 384, { kernel: 'lanczos3' })
    .modulate({ brightness: 0.86, saturation: 0.88 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const seamlessDirt = makeSeamlessTile(dirtRaw.data, dirtRaw.info.width, dirtRaw.info.height, 44);
  const dirtInfo = await sharp(seamlessDirt, {
    raw: { width: dirtRaw.info.width, height: dirtRaw.info.height, channels: 4 },
  })
    .png({ compressionLevel: 8 })
    .toFile(dirtOut);
  manifest.tile_terra_trilha = { src: 'assets/tiles/tile_terra_trilha.png', width: dirtInfo.width, height: dirtInfo.height };
  console.log(`  [OK] tile_terra_trilha: ${dirtInfo.width}x${dirtInfo.height}`);

  const s3Props = [
    { key: 'prop_arvore_morta', x: 65, y: 695, w: 520, h: 295 },
    { key: 'prop_estatua_demoniaca', x: 635, y: 695, w: 500, h: 295 },
    { key: 'prop_lapides_goticas', x: 1200, y: 695, w: 520, h: 295 },
    { key: 'prop_coluna_ruinas', x: 1745, y: 695, w: 520, h: 295 },
  ];
  for (const p of s3Props) {
    const c = cleanDarkPanelRegion(s3.data, s3.width, p.x, p.y, p.w, p.h, [33, 48, 56], 28, 18);
    const rel = `props/${p.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxHeight: 260 });
    manifest[p.key] = { src: `assets/${rel}`, ...meta };
  }

  const s3Vfx = [
    { key: 'vfx_virote_besta', x: 60, y: 1475, w: 430, h: 215 },
    { key: 'vfx_onda_sombria', x: 515, y: 1475, w: 410, h: 215 },
    { key: 'vfx_aura_espinhos', x: 960, y: 1475, w: 410, h: 215 },
    { key: 'vfx_chuva_espadas', x: 1410, y: 1475, w: 410, h: 215 },
    { key: 'vfx_explosao_astral', x: 1850, y: 1475, w: 440, h: 215 },
  ];
  for (const v of s3Vfx) {
    const c = cleanDarkPanelRegion(s3.data, s3.width, v.x, v.y, v.w, v.h, [33, 48, 56], 30, 0);
    const rel = `vfx/${v.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxWidth: 240 });
    manifest[v.key] = { src: `assets/${rel}`, ...meta };
  }

  // -------------------------------------------------------
  // 4. MANGA-ACCURATE NPCS (Godo, Rickert, Erica, Puck, Casca) & Training Dummy
  // -------------------------------------------------------
  const mangaDir = path.join(SHEETS_DIR, 'manga_rebuild');
  const lineup = await loadRaw(path.join(mangaDir, 'npcs_manga_lineup.jpg'));
  const mangaNpcs = [
    { key: 'npc_godo', x: 30, y: 180, w: 266, h: 550, maxH: 162, bgThresh: 235, holeThresh: 246, minHoleArea: 28, flipX: false },
    { key: 'npc_rickert', x: 312, y: 80, w: 292, h: 650, maxH: 170, bgThresh: 235, holeThresh: 246, minHoleArea: 28, flipX: false },
    { key: 'npc_erica', x: 600, y: 185, w: 228, h: 545, maxH: 148, bgThresh: 235, holeThresh: 246, minHoleArea: 28, flipX: false },
    { key: 'npc_puck', x: 804, y: 125, w: 215, h: 280, maxH: 108, bgThresh: 240, holeThresh: 249, minHoleArea: 60, flipX: true },
    { key: 'npc_casca', x: 1030, y: 35, w: 275, h: 700, maxH: 174, bgThresh: 235, holeThresh: 246, minHoleArea: 28, flipX: true },
  ];
  for (const n of mangaNpcs) {
    const c = cleanWhiteBgRegion(lineup.data, lineup.width, n.x, n.y, n.w, n.h, {
      bgThresh: n.bgThresh,
      holeThresh: n.holeThresh,
      minHoleArea: n.minHoleArea,
      removeInteriorHoles: true,
    });
    keepMainObject(c.data, c.width, c.height, 0);
    const rel = `npcs/${n.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), {
      maxHeight: n.maxH,
      flipX: n.flipX,
    });
    manifest[n.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${n.key}: ${meta.width}x${meta.height}`);
  }

  const s4a = await loadRaw(path.join(SHEETS_DIR, '04A_NPCs_Safe_Zone.jpg'));
  const dummy = { key: 'prop_boneco_treino', x: 1030, y: 110, w: 300, h: 600, maxH: 175 };
  {
    const c = cleanWhiteBgRegion(s4a.data, s4a.width, dummy.x, dummy.y, dummy.w, dummy.h, {
      bgThresh: 234,
      holeThresh: 244,
      minHoleArea: 26,
      removeInteriorHoles: true,
    });
    const rel = `npcs/${dummy.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxHeight: dummy.maxH });
    manifest[dummy.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${dummy.key}: ${meta.width}x${meta.height}`);
  }

  // -------------------------------------------------------
  // 5. SHEET 04B: Secondary POIs (White BG, 2x3 grid) + Manga Rebuild Main Landmarks
  // -------------------------------------------------------
  const s4b = await loadRaw(path.join(SHEETS_DIR, '04B_Casa_do_Ferreiro_POIs.jpg'));
  const pois = [
    { key: 'poi_cemiterio_espadas', x: 835, y: 10, w: 410, h: 405, maxW: 390 },
    { key: 'poi_bigorna_bancada', x: 20, y: 430, w: 390, h: 390, maxW: 220 },
    { key: 'poi_ponte_madeira', x: 425, y: 440, w: 400, h: 380, maxW: 320 },
    { key: 'poi_penhasco_rocha', x: 835, y: 430, w: 410, h: 395, maxW: 310 },
  ];
  for (const p of pois) {
    const isBridge = p.key === 'poi_ponte_madeira';
    const c = cleanWhiteBgRegion(s4b.data, s4b.width, p.x, p.y, p.w, p.h, {
      bgThresh: 234,
      holeThresh: isBridge ? 228 : 244,
      minHoleArea: isBridge ? 4 : 22,
      softSmokeTop: !!p.softSmokeTop,
    });
    defringeWhiteMatte(c.data, c.width, c.height, {
      skirtStartYRatio: isBridge ? 0.35 : 0.62,
      skirtFeatherPx: isBridge ? 7 : 4,
      edgeUnmattePx: 2,
      paleTrimThresh: isBridge ? 196 : 218,
    });
    const rel = `pois/${p.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxWidth: p.maxW });
    manifest[p.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${p.key}: ${meta.width}x${meta.height}`);
  }

  // -------------------------------------------------------
  // 5B. BERSERK MANGA REBUILD: Godo's Forge House, Elf Cave, Rickert's Workshop, Erica's Cottage
  // -------------------------------------------------------
  const villageDir = path.join(SHEETS_DIR, 'village_berserk');
  const villagePois = [
    { key: 'poi_casa_forja_godo', dir: mangaDir, file: 'poi_casa_forja_godo_manga.jpg', maxW: 580, softSmokeTop: true, bgThresh: 235, holeThresh: 245, skirtFeatherPx: 3, paleTrimThresh: 222 },
    { key: 'poi_entrada_caverna', dir: mangaDir, file: 'poi_caverna_elfos_manga.jpg', maxW: 520, softSmokeTop: false, bgThresh: 236, holeThresh: 245, skirtFeatherPx: 3, paleTrimThresh: 222 },
    { key: 'poi_oficina_rickert', dir: villageDir, file: 'poi_oficina_rickert.jpg', maxW: 560, softSmokeTop: true, bgThresh: 230, holeThresh: 242, skirtFeatherPx: 18, paleTrimThresh: 188 },
    { key: 'poi_chale_erica', dir: villageDir, file: 'poi_chale_erica.jpg', maxW: 520, softSmokeTop: false, bgThresh: 222, holeThresh: 240, skirtFeatherPx: 18, paleTrimThresh: 188 },
  ];
  for (const vp of villagePois) {
    const rawPoi = await loadRaw(path.join(vp.dir, vp.file));
    const c = cleanWhiteBgRegion(rawPoi.data, rawPoi.width, 0, 0, rawPoi.width, rawPoi.height, {
      bgThresh: vp.bgThresh,
      holeThresh: vp.holeThresh,
      minHoleArea: 32,
      softSmokeTop: vp.softSmokeTop,
      removeInteriorHoles: true,
    });
    keepMainObject(c.data, c.width, c.height, 14);
    defringeWhiteMatte(c.data, c.width, c.height, {
      skirtStartYRatio: 0.48,
      skirtFeatherPx: vp.skirtFeatherPx,
      edgeUnmattePx: 3,
      paleTrimThresh: vp.paleTrimThresh,
    });
    const rel = `pois/${vp.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxWidth: vp.maxW });
    manifest[vp.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${vp.key}: ${meta.width}x${meta.height}`);
  }

  // -------------------------------------------------------
  // 6. SHEET 04C: 3 Missing Lore Item Icons (White BG)
  // -------------------------------------------------------
  const s4c = await loadRaw(path.join(SHEETS_DIR, '04C_Itens_Lore_Extras.jpg'));
  const extraIcons = [
    { key: 'icon_po_de_elfo', x: 40, y: 120, w: 400, h: 520, removeInteriorHoles: false },
    { key: 'icon_pedra_amolar', x: 455, y: 120, w: 430, h: 520 },
    { key: 'icon_capa_rasgada', x: 895, y: 120, w: 420, h: 520 },
  ];
  for (const ic of extraIcons) {
    const c = cleanWhiteBgRegion(s4c.data, s4c.width, ic.x, ic.y, ic.w, ic.h, {
      bgThresh: 234,
      holeThresh: 245,
      minHoleArea: 30,
      removeInteriorHoles: ic.removeInteriorHoles !== false,
    });
    const rel = `icons/${ic.key}.png`;
    const meta = await saveTightPng(c.data, c.width, c.height, path.join(OUT_DIR, rel), { maxHeight: 128 });
    manifest[ic.key] = { src: `assets/${rel}`, ...meta };
    console.log(`  [OK] ${ic.key}: ${meta.width}x${meta.height}`);
  }

  // -------------------------------------------------------
  // 6B. SHEET 04D: Dedicated 4-Frame Grounded Dodge Roll Strip for Guts
  // -------------------------------------------------------
  const s4d = await loadRaw(path.join(SHEETS_DIR, '04D_Espadachim_Rolamento.jpg'));
  const rollCrops = [
    [28, 308, 338, 232],
    [375, 304, 278, 236],
    [668, 308, 348, 232],
    [1012, 218, 308, 330],
  ];
  const rollFrames = [];
  for (const [rx, ry, rw, rh] of rollCrops) {
    const cleaned = cleanWhiteBgRegion(s4d.data, s4d.width, rx, ry, rw, rh, {
      bgThresh: 235,
      holeThresh: 244,
      minHoleArea: 16,
      removeInteriorHoles: true,
    });
    keepMainObject(cleaned.data, cleaned.width, cleaned.height, 8);
    // Uniform scale 0.56 matches Guts's exact body/head proportions in hero_idle (~150px standing height)
    // while Frames 1-3 stay naturally low hugging the ground!
    const scaledW = Math.round(cleaned.width * 0.56);
    const scaledH = Math.round(cleaned.height * 0.56);
    const resized = await sharp(cleaned.data, {
      raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
    })
      .resize(scaledW, scaledH, { kernel: 'lanczos3' })
      .ensureAlpha()
      .raw()
      .toBuffer();
    rollFrames.push({ data: resized, width: scaledW, height: scaledH });
  }
  const rollMeta = await saveAlignedStrip(rollFrames, path.join(OUT_DIR, 'hero/hero_roll.png'));
  manifest.hero_roll = { src: 'assets/hero/hero_roll.png', ...rollMeta };
  console.log(`  [OK] hero_roll: ${rollMeta.frames}f ${rollMeta.frameWidth}x${rollMeta.frameHeight}`);

  // -------------------------------------------------------
  // 6C. SHEET 04E: Upgraded 6-Frame Fluid Run Cycle Strip for Guts
  // -------------------------------------------------------
  const s4e = await loadRaw(path.join(SHEETS_DIR, '04E_Espadachim_Corrida.jpg'));
  const runCrops = [
    [30, 12, 392, 358],
    [492, 12, 378, 358],
    [920, 12, 396, 356],
    [30, 386, 392, 360],
    [492, 386, 378, 360],
    [920, 386, 396, 360],
  ];
  const runFrames = [];
  for (const [rx, ry, rw, rh] of runCrops) {
    const cleaned = cleanWhiteBgRegion(s4e.data, s4e.width, rx, ry, rw, rh, {
      bgThresh: 235,
      holeThresh: 244,
      minHoleArea: 14,
      removeInteriorHoles: true,
    });
    keepMainObject(cleaned.data, cleaned.width, cleaned.height, 8);
    // Scale 0.46 matches Guts's exact body/head proportions in hero_idle (~32px head height)
    const scaledW = Math.round(cleaned.width * 0.46);
    const scaledH = Math.round(cleaned.height * 0.46);
    const resized = await sharp(cleaned.data, {
      raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
    })
      .resize(scaledW, scaledH, { kernel: 'lanczos3' })
      .ensureAlpha()
      .raw()
      .toBuffer();
    runFrames.push({ data: resized, width: scaledW, height: scaledH });
  }
  const runMeta = await saveAlignedStrip(runFrames, path.join(OUT_DIR, 'hero/hero_run.png'));
  manifest.hero_run = { src: 'assets/hero/hero_run.png', ...runMeta };
  console.log(`  [OK] hero_run: ${runMeta.frames}f ${runMeta.frameWidth}x${runMeta.frameHeight}`);

  // -------------------------------------------------------
  // 6D. SHEET 04F: Upgraded 6-Frame 2-Hit Heavy Sword Combo Strip for Guts
  // -------------------------------------------------------
  const s4f = await loadRaw(path.join(SHEETS_DIR, '04F_Espadachim_Ataque_Combo.jpg'));
  const comboCrops = [
    [36, 10, 320, 366],
    [450, 14, 452, 360],
    [900, 32, 434, 344],
    [14, 456, 372, 296],
    [484, 386, 390, 364],
    [932, 382, 348, 370],
  ];
  const comboFrames = [];
  for (let fi = 0; fi < comboCrops.length; fi++) {
    const [rx, ry, rw, rh] = comboCrops[fi];
    const cleaned = cleanWhiteBgRegion(s4f.data, s4f.width, rx, ry, rw, rh, {
      bgThresh: 234,
      holeThresh: 244,
      minHoleArea: 14,
      removeInteriorHoles: true,
    });
    keepMainObject(cleaned.data, cleaned.width, cleaned.height, 14);

    // Convert crimson/pink blood-colored slash arcs & blade smears (on swing frames 1, 2, 4)
    // into clean gleaming silver-steel wind-slash trails while keeping Guts' skin & boots untouched
    if (fi === 1 || fi === 2 || fi === 4) {
      const cw = cleaned.width;
      const ch = cleaned.height;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const i = (y * cw + x) * 4;
          if (cleaned.data[i + 3] < 20) continue;
          // Slash arcs & blade occupy the top band or right half of the frame
          const inSlashRegion = x > cw * 0.52 || y < ch * 0.34;
          if (!inSlashRegion) continue;
          const r = cleaned.data[i];
          const g = cleaned.data[i + 1];
          const b = cleaned.data[i + 2];
          const isCrimson =
            r > 55 && r - g >= 18 && r - b >= 20 && Math.abs(g - b) <= 22 && g < r * 0.8;
          const isPalePink =
            r > 155 && r - g >= 10 && r - b >= 10 && Math.abs(g - b) <= 20;
          if (isCrimson || isPalePink) {
            const boost = isPalePink ? 18 : r > 130 ? 44 : 30;
            const steel = Math.min(246, Math.round(r * 0.68 + g * 0.36 + boost));
            cleaned.data[i] = Math.round(steel * 0.92);
            cleaned.data[i + 1] = Math.round(steel * 0.96);
            cleaned.data[i + 2] = steel;
          }
        }
      }
    }

    // Scale 0.495 matches Guts's exact body/head proportions in hero_idle & hero_attack
    const scaledW = Math.round(cleaned.width * 0.495);
    const scaledH = Math.round(cleaned.height * 0.495);
    const resized = await sharp(cleaned.data, {
      raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
    })
      .resize(scaledW, scaledH, { kernel: 'lanczos3' })
      .ensureAlpha()
      .raw()
      .toBuffer();
    comboFrames.push({ data: resized, width: scaledW, height: scaledH });
  }
  const comboMeta = await saveAlignedStrip(comboFrames, path.join(OUT_DIR, 'hero/hero_attack_combo.png'));
  manifest.hero_attack_combo = { src: 'assets/hero/hero_attack_combo.png', ...comboMeta };
  console.log(`  [OK] hero_attack_combo: ${comboMeta.frames}f ${comboMeta.frameWidth}x${comboMeta.frameHeight}`);

  // -------------------------------------------------------
  // 6E. SHEET 04G: Style-Matched 3-Frame Mechanical Wrist Cannon Strip for Guts
  // -------------------------------------------------------
  const s4gPath = path.join(SHEETS_DIR, '04G_Espadachim_Canhao.jpg');
  if (fs.existsSync(s4gPath)) {
    const s4g = await loadRaw(s4gPath);
    const cannonCrops = [
      // Frame 0: Aim & Trigger Cord Pull
      { rx: 14, ry: 140, rw: 400, rh: 490, maskRects: [] },
      // Frame 1: Explosive Wrist-Cannon Blast (mask out bottom-right corner where Frame 2's cape begins)
      { rx: 406, ry: 160, rw: 576, rh: 470, maskRects: [[496, 235, 80, 235]] },
      // Frame 2: Heavy Recoil & Smoking Wrist-Cannon Barrel (mask out top-left flame tip from Frame 1)
      { rx: 896, ry: 145, rw: 432, rh: 485, maskRects: [[0, 0, 90, 235]] },
    ];
    const cannonFrames = [];
    for (const cfg of cannonCrops) {
      const cleaned = cleanWhiteBgRegion(s4g.data, s4g.width, cfg.rx, cfg.ry, cfg.rw, cfg.rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      for (const [mx, my, mw, mh] of cfg.maskRects) {
        for (let y = my; y < Math.min(cleaned.height, my + mh); y++) {
          for (let x = mx; x < Math.min(cleaned.width, mx + mw); x++) {
            cleaned.data[(y * cleaned.width + x) * 4 + 3] = 0;
          }
        }
      }
      keepMainObject(cleaned.data, cleaned.width, cleaned.height, 20);
      // Scale 0.352 matches Guts's exact body/head proportions in hero_idle (~150px standing height, ~32px head)
      const scaledW = Math.round(cleaned.width * 0.352);
      const scaledH = Math.round(cleaned.height * 0.352);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      cannonFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const cannonMeta = await saveAlignedStrip(cannonFrames, path.join(OUT_DIR, 'hero/hero_cannon.png'));
    manifest.hero_cannon = { src: 'assets/hero/hero_cannon.png', ...cannonMeta };
    console.log(`  [OK] hero_cannon (04G): ${cannonMeta.frames}f ${cannonMeta.frameWidth}x${cannonMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6F. SHEET 04H: Dedicated 3-Frame Cast-Iron Hand-Cannonball Projectile Strip
  // -------------------------------------------------------
  const s4hPath = path.join(SHEETS_DIR, '04H_Bala_Canhao.jpg');
  if (fs.existsSync(s4hPath)) {
    const s4h = await loadRaw(s4hPath);
    const ballCrops = [
      [12, 210, 420, 320],
      [438, 210, 434, 320],
      [874, 210, 456, 320],
    ];
    const ballFrames = [];
    for (const [rx, ry, rw, rh] of ballCrops) {
      const cleaned = cleanWhiteBgRegion(s4h.data, s4h.width, rx, ry, rw, rh, {
        bgThresh: 236,
        holeThresh: 248,
        minHoleArea: 40,
        removeInteriorHoles: false,
      });
      keepMainObject(cleaned.data, cleaned.width, cleaned.height, 26);
      const scaledW = Math.round(cleaned.width * 0.34);
      const scaledH = Math.round(cleaned.height * 0.34);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      ballFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const ballMeta = await saveCenteredStrip(ballFrames, path.join(OUT_DIR, 'vfx/bala_canhao.png'));
    manifest.vfx_bala_canhao = { src: 'assets/vfx/bala_canhao.png', ...ballMeta };
    console.log(`  [OK] vfx_bala_canhao (04H): ${ballMeta.frames}f ${ballMeta.frameWidth}x${ballMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6G. SHEET 04I: 4-Frame Berserker Armor Fury Strip (matching 01_idle_feral armor)
  // -------------------------------------------------------
  const s4iPath = path.join(SHEETS_DIR, '04I_Espadachim_Furia_Berserker.jpg');
  if (fs.existsSync(s4iPath)) {
    const s4i = await loadRaw(s4iPath);
    const rageCrops = [
      // Frame 0: Low feral stance (mask out right-upper corner where Frame 1's cape begins)
      { rx: 8, ry: 175, rw: 334, rh: 430, maskRects: [[322, 0, 12, 338]] },
      // Frame 1: Heavy feral inhale + crimson wisps (mask Frame 0's sword tip bottom-left & Frame 2's cape top-right)
      { rx: 330, ry: 175, rw: 340, rh: 430, maskRects: [[0, 334, 14, 96], [318, 0, 22, 322]] },
      // Frame 2: Snarling peak with blazing visor & cape billowing (mask Frame 1's sword tip bottom-left)
      { rx: 648, ry: 175, rw: 352, rh: 430, maskRects: [[0, 322, 22, 108]] },
      // Frame 3: Exhale recovery returning smoothly to Frame 0
      { rx: 1002, ry: 175, rw: 334, rh: 430, maskRects: [] },
    ];
    const rageFrames = [];
    for (const cfg of rageCrops) {
      const cleaned = cleanWhiteBgRegion(s4i.data, s4i.width, cfg.rx, cfg.ry, cfg.rw, cfg.rh, {
        bgThresh: 232,
        holeThresh: 242,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      for (const [mx, my, mw, mh] of cfg.maskRects) {
        for (let y = my; y < Math.min(cleaned.height, my + mh); y++) {
          for (let x = mx; x < Math.min(cleaned.width, mx + mw); x++) {
            cleaned.data[(y * cleaned.width + x) * 4 + 3] = 0;
          }
        }
      }
      // Un-matte white halo on outer edges & translucent crimson aura wisps so they look crisp on dark terrain
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 14);
      // Uniform scale 0.40 matches Guts's exact body/head proportions in hero_idle (~150px standing height)
      const scaledW = Math.round(cleaned.width * 0.40);
      const scaledH = Math.round(cleaned.height * 0.40);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageMeta = await saveAlignedStrip(rageFrames, path.join(OUT_DIR, 'hero/hero_rage.png'));
    manifest.hero_rage = { src: 'assets/hero/hero_rage.png', ...rageMeta };
    console.log(`  [OK] hero_rage (04I Berserker Armor): ${rageMeta.frames}f ${rageMeta.frameWidth}x${rageMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6H. SHEET 04J: 6-Frame Berserker Armor Run Cycle Strip
  // -------------------------------------------------------
  const s4jPath = path.join(SHEETS_DIR, '04J_Espadachim_Corrida_Berserker.jpg');
  if (fs.existsSync(s4jPath)) {
    const s4j = await loadRaw(s4jPath);
    const rageRunCrops = [
      [20, 30, 415, 330],
      [470, 30, 405, 330],
      [905, 30, 415, 330],
      [20, 400, 415, 340],
      [470, 400, 405, 340],
      [905, 400, 415, 340],
    ];
    const rageRunFrames = [];
    for (const [rx, ry, rw, rh] of rageRunCrops) {
      const cleaned = cleanWhiteBgRegion(s4j.data, s4j.width, rx, ry, rw, rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      keepMainObject(cleaned.data, cleaned.width, cleaned.height, 8);
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      // Scale 0.475 matches hero_run & hero_rage exact body/helmet proportions (~146px ear-to-boots leaning forward)
      const scaledW = Math.round(cleaned.width * 0.475);
      const scaledH = Math.round(cleaned.height * 0.475);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageRunFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageRunMeta = await saveAlignedStrip(rageRunFrames, path.join(OUT_DIR, 'hero/hero_rage_run.png'));
    manifest.hero_rage_run = { src: 'assets/hero/hero_rage_run.png', ...rageRunMeta };
    console.log(`  [OK] hero_rage_run (04J Berserker Armor): ${rageRunMeta.frames}f ${rageRunMeta.frameWidth}x${rageRunMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6I. SHEET 04K: 4-Frame Berserker Armor Grounded Dodge Roll Strip
  // -------------------------------------------------------
  const s4kPath = path.join(SHEETS_DIR, '04K_Espadachim_Rolamento_Berserker.jpg');
  if (fs.existsSync(s4kPath)) {
    const s4k = await loadRaw(s4kPath);
    const rageRollCrops = [
      [4, 295, 352, 285],
      [360, 305, 292, 275],
      [658, 295, 360, 285],
      [1017, 160, 320, 420],
    ];
    const rageRollFrames = [];
    for (const [rx, ry, rw, rh] of rageRollCrops) {
      const cleaned = cleanWhiteBgRegion(s4k.data, s4k.width, rx, ry, rw, rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      keepMainObject(cleaned.data, cleaned.width, cleaned.height, 8);
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      // Uniform scale 0.465 matches hero_roll & hero_rage exact standing guard height (~152px ear-to-boots)
      // while Frames 0-2 stay naturally low hugging the ground (~114px)
      const scaledW = Math.round(cleaned.width * 0.465);
      const scaledH = Math.round(cleaned.height * 0.465);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageRollFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageRollMeta = await saveAlignedStrip(rageRollFrames, path.join(OUT_DIR, 'hero/hero_rage_roll.png'));
    manifest.hero_rage_roll = { src: 'assets/hero/hero_rage_roll.png', ...rageRollMeta };
    console.log(`  [OK] hero_rage_roll (04K Berserker Armor): ${rageRollMeta.frames}f ${rageRollMeta.frameWidth}x${rageRollMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6J. SHEET 04L: 6-Frame Berserker Armor 2-Hit Heavy Sword Combo Strip
  // -------------------------------------------------------
  const s4lPath = path.join(SHEETS_DIR, '04L_Espadachim_Ataque_Combo_Berserker.jpg');
  if (fs.existsSync(s4lPath)) {
    const s4l = await loadRaw(s4lPath);
    const rageComboCrops = [
      [40, 8, 315, 361],
      [452, 8, 450, 361],
      [902, 8, 430, 361],
      [16, 380, 370, 372],
      [485, 380, 390, 372],
      [935, 380, 340, 372],
    ];
    const rageComboFrames = [];
    for (const [rx, ry, rw, rh] of rageComboCrops) {
      const cleaned = cleanWhiteBgRegion(s4l.data, s4l.width, rx, ry, rw, rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 12);
      // Scale 0.53 matches hero_rage & hero_idle body/helmet proportions (~130px visor-to-feet)
      const scaledW = Math.round(cleaned.width * 0.53);
      const scaledH = Math.round(cleaned.height * 0.53);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageComboFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageComboMeta = await saveAlignedStrip(rageComboFrames, path.join(OUT_DIR, 'hero/hero_rage_attack_combo.png'));
    manifest.hero_rage_attack_combo = { src: 'assets/hero/hero_rage_attack_combo.png', ...rageComboMeta };
    console.log(`  [OK] hero_rage_attack_combo (04L Berserker Armor): ${rageComboMeta.frames}f ${rageComboMeta.frameWidth}x${rageComboMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6K. SHEET 04M: 5-Frame Berserker Armor Heavy Cleave & Finisher Strip
  // -------------------------------------------------------
  const s4mPath = path.join(SHEETS_DIR, '04M_Espadachim_Ataque_Pesado_Berserker.jpg');
  if (fs.existsSync(s4mPath)) {
    const s4m = await loadRaw(s4mPath);
    const rageHeavyCrops = [
      [28, 4, 370, 370],
      [434, 4, 370, 370],
      [838, 4, 445, 370],
      [12, 385, 440, 365],
      [456, 385, 555, 365],
    ];
    const rageHeavyFrames = [];
    for (const [rx, ry, rw, rh] of rageHeavyCrops) {
      const cleaned = cleanWhiteBgRegion(s4m.data, s4m.width, rx, ry, rw, rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 12);
      // Scale 0.515 matches hero_rage & hero_attack body/helmet proportions (~132px visor-to-feet)
      const scaledW = Math.round(cleaned.width * 0.515);
      const scaledH = Math.round(cleaned.height * 0.515);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageHeavyFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageHeavyMeta = await saveAlignedStrip(rageHeavyFrames, path.join(OUT_DIR, 'hero/hero_rage_attack.png'));
    manifest.hero_rage_attack = { src: 'assets/hero/hero_rage_attack.png', ...rageHeavyMeta };
    console.log(`  [OK] hero_rage_attack (04M Berserker Armor): ${rageHeavyMeta.frames}f ${rageHeavyMeta.frameWidth}x${rageHeavyMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6L. SHEET 04N: 3-Frame Berserker Armor Mechanical Wrist Cannon Strip
  // -------------------------------------------------------
  const s4nPath = path.join(SHEETS_DIR, '04N_Espadachim_Canhao_Berserker.jpg');
  if (fs.existsSync(s4nPath)) {
    const s4n = await loadRaw(s4nPath);
    const rageCannonCrops = [
      { rx: 24, ry: 155, rw: 384, rh: 470, maskRects: [] },
      { rx: 408, ry: 155, rw: 572, rh: 470, maskRects: [[500, 215, 72, 255]] },
      { rx: 906, ry: 155, rw: 410, rh: 470, maskRects: [[0, 0, 78, 215]] },
    ];
    const rageCannonFrames = [];
    for (const cfg of rageCannonCrops) {
      const cleaned = cleanWhiteBgRegion(s4n.data, s4n.width, cfg.rx, cfg.ry, cfg.rw, cfg.rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      for (const [mx, my, mw, mh] of cfg.maskRects) {
        for (let y = my; y < Math.min(cleaned.height, my + mh); y++) {
          for (let x = mx; x < Math.min(cleaned.width, mx + mw); x++) {
            cleaned.data[(y * cleaned.width + x) * 4 + 3] = 0;
          }
        }
      }
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 14);
      // Scale 0.365 matches hero_rage & hero_cannon body/helmet proportions (~133px visor-to-feet)
      const scaledW = Math.round(cleaned.width * 0.365);
      const scaledH = Math.round(cleaned.height * 0.365);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageCannonFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageCannonMeta = await saveAlignedStrip(rageCannonFrames, path.join(OUT_DIR, 'hero/hero_rage_cannon.png'));
    manifest.hero_rage_cannon = { src: 'assets/hero/hero_rage_cannon.png', ...rageCannonMeta };
    console.log(`  [OK] hero_rage_cannon (04N Berserker Armor): ${rageCannonMeta.frames}f ${rageCannonMeta.frameWidth}x${rageCannonMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6M. SHEET 04O: 3-Frame Normal Guts Arm-Mounted Repeating Crossbow Strip
  // -------------------------------------------------------
  const s4oPath = path.join(SHEETS_DIR, '04O_Espadachim_Besta.jpg');
  if (fs.existsSync(s4oPath)) {
    const s4o = await loadRaw(s4oPath);
    const crossbowCrops = [
      { rx: 28, ry: 160, rw: 404, rh: 462, maskRects: [[390, 225, 14, 237]] },
      { rx: 416, ry: 160, rw: 544, rh: 462, maskRects: [[0, 0, 14, 210], [490, 230, 54, 232]] },
      { rx: 904, ry: 160, rw: 416, rh: 462, maskRects: [[0, 0, 56, 210]] },
    ];
    const crossbowFrames = [];
    for (const cfg of crossbowCrops) {
      const cleaned = cleanWhiteBgRegion(s4o.data, s4o.width, cfg.rx, cfg.ry, cfg.rw, cfg.rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      for (const [mx, my, mw, mh] of cfg.maskRects) {
        for (let y = my; y < Math.min(cleaned.height, my + mh); y++) {
          for (let x = mx; x < Math.min(cleaned.width, mx + mw); x++) {
            cleaned.data[(y * cleaned.width + x) * 4 + 3] = 0;
          }
        }
      }
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 10);
      // Scale 0.365 matches hero_idle & hero_cannon exact body/head proportions
      const scaledW = Math.round(cleaned.width * 0.365);
      const scaledH = Math.round(cleaned.height * 0.365);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      crossbowFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const crossbowMeta = await saveAlignedStrip(crossbowFrames, path.join(OUT_DIR, 'hero/hero_crossbow.png'));
    manifest.hero_crossbow = { src: 'assets/hero/hero_crossbow.png', ...crossbowMeta };
    console.log(`  [OK] hero_crossbow (04O): ${crossbowMeta.frames}f ${crossbowMeta.frameWidth}x${crossbowMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 6N. SHEET 04P: 3-Frame Berserker Armor Arm-Mounted Repeating Crossbow Strip
  // -------------------------------------------------------
  const s4pPath = path.join(SHEETS_DIR, '04P_Espadachim_Besta_Berserker.jpg');
  if (fs.existsSync(s4pPath)) {
    const s4p = await loadRaw(s4pPath);
    const rageCrossbowCrops = [
      { rx: 24, ry: 155, rw: 410, rh: 470, maskRects: [[384, 220, 26, 250]] },
      { rx: 408, ry: 155, rw: 556, rh: 470, maskRects: [[0, 0, 26, 215], [498, 220, 58, 250]] },
      { rx: 904, ry: 155, rw: 422, rh: 470, maskRects: [[0, 0, 62, 215]] },
    ];
    const rageCrossbowFrames = [];
    for (const cfg of rageCrossbowCrops) {
      const cleaned = cleanWhiteBgRegion(s4p.data, s4p.width, cfg.rx, cfg.ry, cfg.rw, cfg.rh, {
        bgThresh: 234,
        holeThresh: 244,
        minHoleArea: 14,
        removeInteriorHoles: true,
      });
      for (const [mx, my, mw, mh] of cfg.maskRects) {
        for (let y = my; y < Math.min(cleaned.height, my + mh); y++) {
          for (let x = mx; x < Math.min(cleaned.width, mx + mw); x++) {
            cleaned.data[(y * cleaned.width + x) * 4 + 3] = 0;
          }
        }
      }
      defringeWhiteMatte(cleaned.data, cleaned.width, cleaned.height, {
        skirtStartYRatio: 1.0,
        skirtFeatherPx: 0,
        edgeUnmattePx: 2,
        paleTrimThresh: 255,
      });
      removeSmallIslands(cleaned.data, cleaned.width, cleaned.height, 10);
      // Scale 0.365 matches hero_rage & hero_rage_cannon exact body/helmet proportions
      const scaledW = Math.round(cleaned.width * 0.365);
      const scaledH = Math.round(cleaned.height * 0.365);
      const resized = await sharp(cleaned.data, {
        raw: { width: cleaned.width, height: cleaned.height, channels: 4 },
      })
        .resize(scaledW, scaledH, { kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      rageCrossbowFrames.push({ data: resized, width: scaledW, height: scaledH });
    }
    const rageCrossbowMeta = await saveAlignedStrip(rageCrossbowFrames, path.join(OUT_DIR, 'hero/hero_rage_crossbow.png'));
    manifest.hero_rage_crossbow = { src: 'assets/hero/hero_rage_crossbow.png', ...rageCrossbowMeta };
    console.log(`  [OK] hero_rage_crossbow (04P Berserker Armor): ${rageCrossbowMeta.frames}f ${rageCrossbowMeta.frameWidth}x${rageCrossbowMeta.frameHeight}`);
  }

  // -------------------------------------------------------
  // 7. Copy clean Weapon Evolutions, Drops, Shadows & Midland Map
  // -------------------------------------------------------
  const copies = [
    // Weapons
    ['icon_espada_ferro', '03_Armas_e_Evolucoes/01_Espada/01_espada_de_ferro.png', 'icons/espada_ferro.png'],
    ['icon_matadora_dragoes', '03_Armas_e_Evolucoes/01_Espada/02_matadora_de_dragoes.png', 'icons/matadora_dragoes.png'],
    ['icon_lamina_eclipse', '03_Armas_e_Evolucoes/01_Espada/03_lamina_do_eclipse.png', 'icons/lamina_eclipse.png'],
    ['icon_besta_mao', '03_Armas_e_Evolucoes/02_Besta/01_besta_de_mao.png', 'icons/besta_mao.png'],
    ['icon_besta_repeticao', '03_Armas_e_Evolucoes/02_Besta/02_besta_de_repeticao.png', 'icons/besta_repeticao.png'],
    ['icon_balista_estilhas', '03_Armas_e_Evolucoes/02_Besta/03_balista_de_estilhas.png', 'icons/balista_estilhas.png'],
    ['icon_braco_canhao', '03_Armas_e_Evolucoes/03_Canhao/01_braco_de_canhao.png', 'icons/braco_canhao.png'],
    ['icon_canhao_duplo', '03_Armas_e_Evolucoes/03_Canhao/02_canhao_duplo.png', 'icons/canhao_duplo.png'],
    ['icon_canhao_fogo_negro', '03_Armas_e_Evolucoes/03_Canhao/03_canhao_de_fogo_negro.png', 'icons/canhao_fogo_negro.png'],
    ['icon_pingente_marca', '03_Armas_e_Evolucoes/05_Reliquia/02_pingente_da_marca.png', 'icons/pingente_marca.png'],
    ['icon_behelit_desperto', '03_Armas_e_Evolucoes/05_Reliquia/03_behelit_desperto.png', 'icons/behelit_desperto.png'],
    // Drops
    ['drop_cristais_exp', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/01_cristais_exp.png', 'icons/cristais_exp.png'],
    ['drop_behelit', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/02_behelit_maldito.png', 'icons/behelit_maldito.png'],
    ['drop_elixir', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/03_elixir_vida.png', 'icons/elixir_vida.png'],
    ['drop_braco_ferro', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/04_braco_de_ferro.png', 'icons/braco_ferro.png'],
    ['drop_marca_sacrificio', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/08_marca_do_sacrificio.png', 'icons/marca_sacrificio.png'],
    ['drop_moedas', '05_Itens_Drops_e_Cenario/Drops_e_Coletaveis/09_moedas_de_ouro.png', 'icons/moedas_ouro.png'],
    // Shadows
    ['sombra_pequena', '07_Extras_Survivor_2.5D/sombra_2.5d_pequena.png', 'ui/sombra_pequena.png'],
    ['sombra_media', '07_Extras_Survivor_2.5D/sombra_2.5d_media.png', 'ui/sombra_media.png'],
    ['sombra_boss', '07_Extras_Survivor_2.5D/sombra_2.5d_boss.png', 'ui/sombra_boss.png'],
    // World map
    ['midland_map', 'mapa/Gemini_Generated_Image_tmwfb0tmwfb0tmwf.jpeg', 'map/midland_world_map.jpg'],
  ];

  for (const [key, srcRel, dstRel] of copies) {
    const meta = await copyFileSafe(path.join(PACK_DIR, srcRel), path.join(OUT_DIR, dstRel));
    manifest[key] = { src: `assets/${dstRel}`, ...meta };
  }

  // -------------------------------------------------------
  // 8. Hand-Painted Manga Mountain River Water & Double-Arch Stone Bridge
  // -------------------------------------------------------
  await generateRiverAndBridgeAssets(OUT_DIR, manifest, PACK_DIR);

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\n=== Done! Wrote ${Object.keys(manifest).length} clean assets to public/assets/manifest.json ===`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
