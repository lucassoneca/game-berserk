import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Make a square RGBA raw texture 100% seamlessly tileable across horizontal & vertical wrap seams.
 */
function makeSeamlessTile(buf, w, h, blendPx = 44) {
  const src = Buffer.from(buf);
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

/**
 * Flood-fill white background removal (including open bridge arch interiors) + crisp white-halo un-matting.
 */
function cleanBridgeWhiteBg(buf, w, h, bgThresh = 236) {
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0;
  let qt = 0;

  const isBg = (i) => {
    const r = buf[i];
    const g = buf[i + 1];
    const b = buf[i + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= bgThresh && maxC - minC < 22;
  };

  const enqueue = (x, y) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (isBg(p * 4)) {
      visited[p] = 1;
      bgMask[p] = 1;
      queue[qt++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x < w - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < h - 1) enqueue(x, y + 1);
  }

  for (let p = 0; p < w * h; p++) {
    if (bgMask[p]) buf[p * 4 + 3] = 0;
  }

  // Also clear tiny trapped white-background gaps between the outer left/right approach flagstones
  const sideMargin = Math.round(w * 0.14);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= sideMargin && x <= w - sideMargin) continue;
      const p = y * w + x;
      if (bgMask[p]) continue;
      const i = p * 4;
      const minC = Math.min(buf[i], buf[i + 1], buf[i + 2]);
      const maxC = Math.max(buf[i], buf[i + 1], buf[i + 2]);
      if (minC >= 224 && maxC - minC < 18) {
        bgMask[p] = 1;
        buf[i + 3] = 0;
      }
    }
  }

  // BFS distance from transparent pixels (2px edge un-matte so zero white fringe remains on dark water/grass!)
  const dist = new Uint8Array(w * h);
  dist.fill(255);
  qh = 0;
  qt = 0;
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p]) {
      dist[p] = 0;
      queue[qt++] = p;
    }
  }
  while (qh < qt) {
    const cur = queue[qh++];
    const d = dist[cur];
    if (d >= 3) continue;
    const x = cur % w;
    const y = (cur - x) / w;
    const nd = d + 1;
    if (x > 0 && dist[cur - 1] > nd) { dist[cur - 1] = nd; queue[qt++] = cur - 1; }
    if (x < w - 1 && dist[cur + 1] > nd) { dist[cur + 1] = nd; queue[qt++] = cur + 1; }
    if (y > 0 && dist[cur - w] > nd) { dist[cur - w] = nd; queue[qt++] = cur - w; }
    if (y < h - 1 && dist[cur + w] > nd) { dist[cur + w] = nd; queue[qt++] = cur + w; }
  }

  for (let p = 0; p < w * h; p++) {
    const d = dist[p];
    if (d === 0 || d > 2) continue;
    const i = p * 4;
    const a0 = buf[i + 3];
    if (a0 === 0) continue;
    const r = buf[i];
    const g = buf[i + 1];
    const b = buf[i + 2];
    const luma = (r + g + b) / 3;
    if (luma > 165) {
      const estA = Math.max(0.14, Math.min(1, (255 - luma) / 115));
      buf[i] = Math.max(0, Math.min(255, Math.round((r - (1 - estA) * 255) / estA)));
      buf[i + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - estA) * 255) / estA)));
      buf[i + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - estA) * 255) / estA)));
      buf[i + 3] = Math.round(a0 * estA);
    }
  }
}

/**
 * 1. Process the hand-painted manga river water source (manga_rebuild/tile_agua_rio_src.jpg)
 * into a 512x512 100% seamlessly tileable texture matching the houses & valley ground.
 */
async function processMangaWaterTile(srcPath, outPath) {
  const raw = await sharp(srcPath)
    .resize(512, 512, { kernel: 'lanczos3' })
    .modulate({ brightness: 0.94, saturation: 1.05 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const seamless = makeSeamlessTile(raw.data, raw.info.width, raw.info.height, 48);
  ensureDir(path.dirname(outPath));
  await sharp(seamless, { raw: { width: raw.info.width, height: raw.info.height, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(outPath);

  return { width: raw.info.width, height: raw.info.height };
}

/**
 * 2. Generate a subtle 512x512 seamless transparent flowing-current overlay (tile_agua_corrente.png)
 * that glides smoothly downstream over the stationary hand-painted riverbed & stones of tile_agua_rio.png!
 */
async function generateFlowingCurrentOverlay(outPath) {
  const W = 512;
  const H = 512;
  const rand = mulberry32(31415);
  const parts = [];

  const pushWrapped = (build) => {
    for (const ox of [-W, 0, W]) {
      for (const oy of [-H, 0, H]) {
        parts.push(build(ox, oy));
      }
    }
  };

  const taperedRibbon = (x, y, len, sway, halfW, fill) => {
    const x1 = x + sway;
    const y1 = y + len * 0.34;
    const x2 = x - sway * 0.72;
    const y2 = y + len * 0.68;
    const x3 = x + sway * 0.18;
    const y3 = y + len;
    return `<path d="M ${x.toFixed(1)} ${y.toFixed(1)} C ${(x1 + halfW).toFixed(1)} ${y1.toFixed(1)}, ${(x2 + halfW).toFixed(1)} ${y2.toFixed(1)}, ${x3.toFixed(1)} ${y3.toFixed(1)} C ${(x2 - halfW).toFixed(1)} ${y2.toFixed(1)}, ${(x1 - halfW).toFixed(1)} ${y1.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)} Z" fill="${fill}"/>`;
  };

  // Delicate sunlit painterly water flow ribbons (flowing vertically N -> S)
  for (let i = 0; i < 42; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 42 + rand() * 88;
    const sway = (rand() > 0.5 ? 1 : -1) * (6 + rand() * 12);
    const halfW = 1.0 + rand() * 1.7;
    const alpha = (0.14 + rand() * 0.18).toFixed(2);
    const col = i % 3 === 0 ? `rgba(204,224,228,${alpha})` : `rgba(146,180,188,${alpha})`;
    pushWrapped((ox, oy) => taperedRibbon(x + ox, y + oy, len, sway, halfW, col));
  }

  // Fine dark-ink flowing shadow ripples paired subtly with highlights
  for (let i = 0; i < 24; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 36 + rand() * 68;
    const sway = (rand() > 0.5 ? 1 : -1) * (6 + rand() * 10);
    const halfW = 0.8 + rand() * 1.0;
    const alpha = (0.12 + rand() * 0.12).toFixed(2);
    pushWrapped((ox, oy) => taperedRibbon(x + ox, y + oy, len, sway, halfW, `rgba(14,24,28,${alpha})`));
  }

  // Delicate horizontal wavelet crescents drifting downstream
  for (let i = 0; i < 28; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const rw = 14 + rand() * 26;
    const dip = 2.5 + rand() * 3.5;
    const alpha = (0.16 + rand() * 0.16).toFixed(2);
    pushWrapped((ox, oy) => {
      const cx = x + ox;
      const cy = y + oy;
      return `<path d="M ${(cx - rw / 2).toFixed(1)} ${cy.toFixed(1)} Q ${cx.toFixed(1)} ${(cy + dip).toFixed(1)} ${(cx + rw / 2).toFixed(1)} ${cy.toFixed(1)}" fill="none" stroke="rgba(198,220,225,${alpha})" stroke-width="1.35" stroke-linecap="round"/>`;
    });
  }

  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`
  );
  ensureDir(path.dirname(outPath));
  await sharp(svg).png({ compressionLevel: 8 }).toFile(outPath);
  return { width: W, height: H };
}

/**
 * Piecewise smooth top boundary Y(x) of the front stone parapet & bollards on the 520x200 bridge sprite.
 * Everything below this line belongs to the foreground overlay layer (poi_ponte_madeira_frente.png)
 * so Guts's legs & boots pass cleanly BEHIND the weathered stone parapet wall as he walks across!
 */
function getStoneFrontParapetTopY(x) {
  if (x < 25 || x > 495) return 999; // Ground approach flagstones remain on main walkable layer
  // Left wing bollard (beveled cap corners)
  if (x <= 43) return x < 28 || x > 40 ? 104 : 101;
  // Left wing curved coping wall
  if (x <= 68) {
    const t = (x - 43) / (68 - 43);
    return 104 - t * 10;
  }
  // Left main bollard (beveled cap corners)
  if (x <= 90) return x < 71 || x > 87 ? 86 : 82;
  // Left-to-center arched stone parapet top coping
  if (x <= 250) {
    const t = (x - 90) / (250 - 90);
    return 88 - Math.sin(t * Math.PI * 0.5) * 23;
  }
  // Center bollard (beveled cap corners)
  if (x <= 272) return x < 253 || x > 269 ? 63 : 59;
  // Center-to-right arched stone parapet top coping
  if (x <= 430) {
    const t = (x - 272) / (430 - 272);
    return 65 + (1 - Math.cos(t * Math.PI * 0.5)) * 23;
  }
  // Right main bollard (beveled cap corners)
  if (x <= 452) return x < 433 || x > 449 ? 86 : 82;
  // Right wing curved coping wall
  if (x <= 477) {
    const t = (x - 452) / (477 - 452);
    return 94 + t * 10;
  }
  // Right wing bollard (beveled cap corners)
  return x < 480 || x > 492 ? 104 : 101;
}

/**
 * 3. Process the hand-painted manga medieval double-arch stone bridge (manga_rebuild/poi_ponte_pedra_manga.jpg)
 * into:
 *   - poi_ponte_madeira.png (520x200 full stone bridge with transparent open arches)
 *   - poi_ponte_madeira_frente.png (520x200 foreground stone parapet & bollards for true 2.5D Y-sorting!)
 */
async function processMangaStoneBridge(srcPath, mainOutPath, frontOutPath) {
  // Crop tight around the painted bridge (x=36..1303, y=154..642) and remove white background at full res first
  const full = await sharp(srcPath)
    .extract({ left: 36, top: 154, width: 1267, height: 488 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  cleanBridgeWhiteBg(full.data, full.info.width, full.info.height, 236);

  const W = 520;
  const H = 200;
  const resized = await sharp(full.data, {
    raw: { width: full.info.width, height: full.info.height, channels: 4 },
  })
    .resize(W, H, { kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer();

  ensureDir(path.dirname(mainOutPath));
  await sharp(resized, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(mainOutPath);

  // Extract pixel-aligned foreground parapet & bollards layer (with 1.5px soft top feather)
  const frontBuf = Buffer.alloc(W * H * 4);
  for (let x = 0; x < W; x++) {
    const cutY = getStoneFrontParapetTopY(x);
    for (let y = 0; y < H; y++) {
      if (y < cutY - 1) continue;
      const i = (y * W + x) * 4;
      const a = resized[i + 3];
      if (a === 0) continue;
      const feather = y < cutY + 1 ? Math.max(0, Math.min(1, (y - (cutY - 1)) / 2)) : 1;
      frontBuf[i] = resized[i];
      frontBuf[i + 1] = resized[i + 1];
      frontBuf[i + 2] = resized[i + 2];
      frontBuf[i + 3] = Math.round(a * feather);
    }
  }

  ensureDir(path.dirname(frontOutPath));
  await sharp(frontBuf, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toFile(frontOutPath);

  return {
    mainMeta: { width: W, height: H },
    frontMeta: { width: W, height: H },
  };
}

export async function generateRiverAndBridgeAssets(outDir, manifest, packDir) {
  const mangaDir = path.join(packDir, '00_Sprite_Sheets_Completas', 'manga_rebuild');
  const waterSrc = path.join(mangaDir, 'tile_agua_rio_src.jpg');
  const bridgeSrc = path.join(mangaDir, 'poi_ponte_pedra_manga.jpg');

  const waterMeta = await processMangaWaterTile(waterSrc, path.join(outDir, 'tiles/tile_agua_rio.png'));
  manifest.tile_agua_rio = { src: 'assets/tiles/tile_agua_rio.png', ...waterMeta };
  console.log(`  [OK] tile_agua_rio (manga watercolor): ${waterMeta.width}x${waterMeta.height}`);

  const flowMeta = await generateFlowingCurrentOverlay(path.join(outDir, 'tiles/tile_agua_corrente.png'));
  manifest.tile_agua_corrente = { src: 'assets/tiles/tile_agua_corrente.png', ...flowMeta };
  console.log(`  [OK] tile_agua_corrente (flow overlay): ${flowMeta.width}x${flowMeta.height}`);

  const { mainMeta, frontMeta } = await processMangaStoneBridge(
    bridgeSrc,
    path.join(outDir, 'pois/poi_ponte_madeira.png'),
    path.join(outDir, 'pois/poi_ponte_madeira_frente.png')
  );
  manifest.poi_ponte_madeira = { src: 'assets/pois/poi_ponte_madeira.png', ...mainMeta };
  manifest.poi_ponte_madeira_frente = { src: 'assets/pois/poi_ponte_madeira_frente.png', ...frontMeta };
  console.log(`  [OK] poi_ponte_madeira (manga stone arch): ${mainMeta.width}x${mainMeta.height}`);
  console.log(`  [OK] poi_ponte_madeira_frente (stone parapet): ${frontMeta.width}x${frontMeta.height}`);
}
