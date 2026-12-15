export interface AssetEntry {
  src: string;
  width: number;
  height: number;
  frames?: number;
  frameWidth?: number;
  frameHeight?: number;
}

export type AssetManifest = Record<string, AssetEntry>;

export interface LoadedAsset extends AssetEntry {
  image: HTMLImageElement;
}

export class AssetManager {
  private assets = new Map<string, LoadedAsset>();
  private flashCanvas: HTMLCanvasElement;
  private flashCtx: CanvasRenderingContext2D;

  constructor() {
    this.flashCanvas = document.createElement('canvas');
    this.flashCanvas.width = 512;
    this.flashCanvas.height = 512;
    const ctx = this.flashCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for Hit Flash buffer');
    this.flashCtx = ctx;
  }

  async loadAll(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const res = await fetch('assets/manifest.json');
    if (!res.ok) {
      throw new Error(`Failed to load assets/manifest.json (${res.status})`);
    }
    const manifest: AssetManifest = await res.json();
    const entries = Object.entries(manifest);
    let loaded = 0;

    await Promise.all(
      entries.map(
        ([key, meta]) =>
          new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              this.assets.set(key, { ...meta, image: img });
              loaded++;
              onProgress?.(loaded, entries.length);
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load sprite: ${meta.src}`));
            img.src = meta.src;
          })
      )
    );
  }

  get(key: string): LoadedAsset | undefined {
    return this.assets.get(key);
  }

  mustGet(key: string): LoadedAsset {
    const asset = this.assets.get(key);
    if (!asset) {
      throw new Error(`Missing asset key: ${key}`);
    }
    return asset;
  }

  /**
   * Draw a sprite or strip frame anchored at bottom-center (x, y) in world coordinates.
   * Supports horizontal flip, rotation, scale, opacity, and real-time white hit-flash.
   */
  drawBottomCenter(
    ctx: CanvasRenderingContext2D,
    key: string,
    x: number,
    y: number,
    opts?: {
      frame?: number;
      scale?: number;
      scaleX?: number;
      scaleY?: number;
      flipX?: boolean;
      alpha?: number;
      whiteFlash?: number;
      tint?: string;
      rotation?: number;
      pivotYOffset?: number;
    }
  ): void {
    const asset = this.assets.get(key);
    if (!asset) return;

    const frames = asset.frames ?? 1;
    const fw = asset.frameWidth ?? asset.width;
    const fh = asset.frameHeight ?? asset.height;
    const frameIdx = Math.max(0, Math.min(frames - 1, Math.floor(opts?.frame ?? 0)));
    const sx = frameIdx * fw;
    const sy = 0;

    const baseScale = opts?.scale ?? 1;
    const scX = (opts?.scaleX ?? baseScale) * (opts?.flipX ? -1 : 1);
    const scY = opts?.scaleY ?? baseScale;
    const pivotYOffset = opts?.pivotYOffset ?? 0;

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y + pivotYOffset));
    if (opts?.rotation) ctx.rotate(opts.rotation);
    ctx.scale(scX, scY);
    if (opts?.alpha !== undefined) ctx.globalAlpha *= opts.alpha;

    ctx.drawImage(asset.image, sx, sy, fw, fh, -fw / 2, -fh, fw, fh);

    const flash = opts?.whiteFlash ?? 0;
    if (flash > 0.01) {
      if (this.flashCanvas.width < fw || this.flashCanvas.height < fh) {
        this.flashCanvas.width = Math.max(this.flashCanvas.width, fw);
        this.flashCanvas.height = Math.max(this.flashCanvas.height, fh);
      }
      const fctx = this.flashCtx;
      fctx.clearRect(0, 0, fw, fh);
      fctx.globalCompositeOperation = 'source-over';
      fctx.drawImage(asset.image, sx, sy, fw, fh, 0, 0, fw, fh);
      fctx.globalCompositeOperation = 'source-atop';
      fctx.fillStyle = opts?.tint ?? '#ffffff';
      fctx.fillRect(0, 0, fw, fh);
      fctx.globalCompositeOperation = 'source-over';

      ctx.globalAlpha *= Math.min(1, flash);
      ctx.drawImage(this.flashCanvas, 0, 0, fw, fh, -fw / 2, -fh, fw, fh);
    }

    ctx.restore();
  }
}
