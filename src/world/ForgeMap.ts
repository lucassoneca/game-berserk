import { AssetManager } from '../engine/AssetManager';
import { PointLight } from '../engine/Lighting';

export interface CircleCollider {
  x: number;
  y: number;
  radius: number;
}

export interface MapProp {
  id: string;
  spriteKey: string;
  x: number;
  y: number;
  scale: number;
  frame?: number;
  flipX?: boolean;
  shadowKey?: 'sombra_pequena' | 'sombra_media' | 'sombra_boss' | null;
  shadowScale?: number;
  colliderRadius?: number;
  colliderOffsetY?: number;
  sortOffsetY?: number;
  poiLabel?: string;
}

export interface ZoneLabel {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
}

/**
 * Clean, flat, manga-faithful Safe Zone: Vale da Mina de Godo (Antiga Terra das Fadas).
 * Features 3 separate NPC houses (Godo, Rickert, Erica), the Elf Cave where Casca is sheltered,
 * the Hill of Swords, a simple mountain stream & wooden bridge to Midland — with a crisp, flat
 * ground aesthetic free of heavy fog, depth cliffs, or overly bright lighting.
 */
export class ForgeMap {
  readonly width = 3000;
  readonly height = 2100;

  readonly colliders: CircleCollider[] = [];
  readonly props: MapProp[] = [];
  readonly staticLights: PointLight[] = [];
  readonly zones: ZoneLabel[] = [];

  private groundCanvas: HTMLCanvasElement;
  private bankOverlayCanvas: HTMLCanvasElement;
  private readonly bankOverlayX = 1860;
  private readonly bankOverlayW = 620;
  private riverClipPath: Path2D | null = null;
  private waterPattern: CanvasPattern | null = null;
  private flowPattern: CanvasPattern | null = null;
  private waterTime = 0;

  constructor(private assets: AssetManager) {
    this.groundCanvas = document.createElement('canvas');
    this.groundCanvas.width = this.width;
    this.groundCanvas.height = this.height;

    this.bankOverlayCanvas = document.createElement('canvas');
    this.bankOverlayCanvas.width = this.bankOverlayW;
    this.bankOverlayCanvas.height = this.height;

    this.defineZones();
    this.buildRiverGeometry();
    this.buildGroundCache();
    this.buildRiverBankOverlay();
    this.populatePropsAndLights();
  }

  private defineZones(): void {
    this.zones.push(
      {
        id: 'forge',
        name: 'VALE DA MINA DE GODO',
        subtitle: 'ZONA SEGURA • ANTIGA TERRA DAS FADAS',
        x: 1220,
        y: 1140,
        radius: 650,
      },
      {
        id: 'cave',
        name: 'CAVERNA DOS ELFOS',
        subtitle: 'ABRIGO DA CASCA • ANTIGA TERRA DAS FADAS',
        x: 1220,
        y: 480,
        radius: 360,
      },
      {
        id: 'memorial',
        name: 'COLINA DAS ESPADAS',
        subtitle: 'MEMORIAL DO BANDO DO FALCÃO',
        x: 680,
        y: 1800,
        radius: 340,
      },
      {
        id: 'forest',
        name: 'RIO & PONTE DE PEDRA',
        subtitle: 'ESTRADA PARA MIDLAND',
        x: 2420,
        y: 1140,
        radius: 480,
      }
    );
  }

  /**
   * Build the 3000x2100 ground using hand-drawn Berserk ground tile sprites
   * (tile_grama_vale, tile_prado_fadas, tile_terra_trilha, tile_pedras_castelo, tile_chao_eclipse)
   * with smooth feathered transitions — completely flat, crisp, and cohesive with the buildings & NPCs.
   */
  private buildGroundCache(): void {
    const ctx = this.groundCanvas.getContext('2d');
    if (!ctx) return;

    const tileGrass = this.assets.get('tile_grama_vale')?.image;
    const tileMeadow = this.assets.get('tile_prado_fadas')?.image;
    const tileDirt = this.assets.get('tile_terra_trilha')?.image;
    const tileStone = this.assets.get('tile_pedras_castelo')?.image;
    const tileEclipse = this.assets.get('tile_chao_eclipse')?.image;

    // 1. Base layer: Seamless hand-drawn highland mountain grass sprite
    if (tileGrass) {
      const grassPat = ctx.createPattern(tileGrass, 'repeat');
      if (grassPat) {
        ctx.fillStyle = grassPat;
        ctx.fillRect(0, 0, this.width, this.height);
      }
    } else {
      ctx.fillStyle = '#3f4837';
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Reusable offscreen layer for feathered sprite blending
    const layer = document.createElement('canvas');
    layer.width = this.width;
    layer.height = this.height;
    const lctx = layer.getContext('2d');

    const compositeMaskedPattern = (
      img: HTMLImageElement | undefined,
      drawMask: (mctx: CanvasRenderingContext2D) => void,
      alpha = 1
    ) => {
      if (!img || !lctx) return;
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, this.width, this.height);
      drawMask(lctx);
      lctx.globalCompositeOperation = 'source-in';
      const pat = lctx.createPattern(img, 'repeat');
      if (pat) {
        lctx.fillStyle = pat;
        lctx.fillRect(0, 0, this.width, this.height);
      }
      lctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(layer, 0, 0);
      ctx.restore();
    };

    const paintRadialMask = (
      mctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      rx: number,
      ry: number,
      innerStop = 0.55
    ) => {
      mctx.save();
      mctx.translate(x, y);
      mctx.scale(1, ry / rx);
      const g = mctx.createRadialGradient(0, 0, rx * innerStop, 0, 0, rx);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(0, 0, rx, 0, Math.PI * 2);
      mctx.fill();
      mctx.restore();
    };

    // 2. Ancient Land of the Fairies meadow sprite (wildflowers around Elf Cave & north/east glades)
    compositeMaskedPattern(tileMeadow, (mctx) => {
      paintRadialMask(mctx, 1220, 560, 560, 390, 0.48); // Around Elf Cave & Casca
      paintRadialMask(mctx, 1850, 1460, 360, 260, 0.45); // South-east glade near creek
      paintRadialMask(mctx, 640, 1840, 340, 240, 0.45);  // Hill of Swords wildflowers
      paintRadialMask(mctx, 2500, 1420, 320, 240, 0.45); // Eastern meadow
    });

    // 3. Worn mountain dirt paths & house yards using real tile_terra_trilha sprite
    const trails: Array<[number, number][]> = [
      // Village center -> Elf Cave (North)
      [
        [1220, 1140],
        [1220, 790],
        [1220, 520],
      ],
      // Village center -> Godo's Forge (NW)
      [
        [1220, 1140],
        [1020, 1020],
        [870, 975],
      ],
      // Village center -> Rickert's Workshop (NE)
      [
        [1220, 1140],
        [1430, 1020],
        [1590, 975],
      ],
      // Village center -> Erica's Cottage (SW)
      [
        [1220, 1140],
        [1040, 1360],
        [875, 1565],
      ],
      // Erica's Cottage -> Hill of Swords (SW Ridge)
      [
        [875, 1565],
        [780, 1720],
        [710, 1810],
      ],
      // Village center -> Bridge -> Road to Midland (East)
      [
        [1220, 1140],
        [1760, 1140],
        [2160, 1140],
        [2660, 1140],
      ],
    ];

    compositeMaskedPattern(tileDirt, (mctx) => {
      // Feathered dirt yards under each building & central square
      paintRadialMask(mctx, 1220, 1140, 255, 175, 0.62); // Central village square
      paintRadialMask(mctx, 790, 910, 260, 165, 0.6);    // Godo's Forge yard
      paintRadialMask(mctx, 1660, 900, 250, 160, 0.6);   // Rickert's Workshop yard
      paintRadialMask(mctx, 800, 1510, 230, 150, 0.6);   // Erica's Cottage yard
      paintRadialMask(mctx, 1220, 485, 225, 140, 0.58);  // Elf Cave yard
      paintRadialMask(mctx, 1935, 1090, 145, 95, 0.55);  // Training dummy sparring patch

      // Smooth feathered trails connecting every landmark
      mctx.save();
      mctx.lineCap = 'round';
      mctx.lineJoin = 'round';
      mctx.filter = 'blur(14px)';
      mctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
      mctx.lineWidth = 86;
      for (const path of trails) {
        mctx.beginPath();
        path.forEach(([px, py], i) => (i === 0 ? mctx.moveTo(px, py) : mctx.lineTo(px, py)));
        mctx.stroke();
      }
      mctx.filter = 'none';
      mctx.restore();

      // Earthy riverbank strips flanking the widened mountain river
      mctx.save();
      mctx.lineCap = 'round';
      mctx.filter = 'blur(18px)';
      mctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      mctx.lineWidth = 355;
      mctx.beginPath();
      for (let y = 0; y <= this.height; y += 24) {
        const sx = this.getStreamCenterX(y);
        if (y === 0) mctx.moveTo(sx, y);
        else mctx.lineTo(sx, y);
      }
      mctx.stroke();
      mctx.filter = 'none';
      mctx.restore();
    });

    // 4. Subtle weathered isometric flagstones (tile_pedras_castelo) in the central gathering yard
    if (tileStone && lctx) {
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, this.width, this.height);
      paintRadialMask(lctx, 1220, 1140, 185, 122, 0.45);
      lctx.globalCompositeOperation = 'source-in';
      const tw = 256;
      const th = 128;
      for (let row = 14; row <= 22; row++) {
        const cy = row * (th / 2);
        const xOffset = (row % 2) * (tw / 2);
        for (let col = 3; col <= 6; col++) {
          const cx = col * tw + xOffset;
          lctx.drawImage(tileStone, Math.round(cx - tw / 2), Math.round(cy - th / 2), tw, th);
        }
      }
      lctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.58;
      ctx.drawImage(layer, 0, 0);
      ctx.restore();
    }

    // 5. Ancient Eclipse rune stones (tile_chao_eclipse) subtly tucked right under the Sacrifice Altar
    if (tileEclipse && lctx) {
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, this.width, this.height);
      paintRadialMask(lctx, 2480, 540, 145, 95, 0.45);
      lctx.globalCompositeOperation = 'source-in';
      const tw = 256;
      const th = 128;
      for (let row = 5; row <= 12; row++) {
        const cy = row * (th / 2);
        const xOffset = (row % 2) * (tw / 2);
        for (let col = 8; col <= 11; col++) {
          const cx = col * tw + xOffset;
          lctx.drawImage(tileEclipse, Math.round(cx - tw / 2), Math.round(cy - th / 2), tw, th);
        }
      }
      lctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.drawImage(layer, 0, 0);
      ctx.restore();
    }

    // 6. Carved damp riverbank embankment & recessed bed around the widened river
    this.drawStreamBed(ctx);
  }

  getStreamCenterX(y: number): number {
    const dy = y - 1140;
    return 2160 - dy * 0.045 + Math.sin(dy * 0.0036) * 36;
  }

  getStreamHalfWidth(y: number): number {
    const dy = y - 1140;
    const pool = Math.sin(dy * 0.0052 + 0.9) * 12 + Math.cos(dy * 0.012) * 5;
    // Gently align river width (~224px) to frame the double stone arches & central cutwater pier
    const bridgeFit = Math.exp(-(dy * dy) / (2 * 190 * 190)) * 4;
    return 112 + pool + bridgeFit;
  }

  private getBankEdgeOffset(y: number, side: -1 | 1): number {
    // Multi-frequency organic shoreline wobble so banks curve naturally like a real mountain river
    const phase = side < 0 ? 0.4 : 2.7;
    return (
      Math.sin(y * 0.024 + phase) * 8.5 +
      Math.cos(y * 0.059 - phase * 1.3) * 4.5 +
      Math.sin(y * 0.13 + phase * 2.1) * 2.2
    );
  }

  private getBankX(y: number, side: -1 | 1, extraPad = 0): number {
    const cx = this.getStreamCenterX(y);
    const hw = this.getStreamHalfWidth(y) + extraPad + this.getBankEdgeOffset(y, side);
    return side < 0 ? cx - hw : cx + hw;
  }

  private createRiverPath(extraPad = 0, offsetX = 0): Path2D {
    const path = new Path2D();
    const step = 12;
    for (let y = -step; y <= this.height + step; y += step) {
      const bx = this.getBankX(y, -1, extraPad) - offsetX;
      if (y === -step) path.moveTo(bx, y);
      else path.lineTo(bx, y);
    }
    for (let y = this.height + step; y >= -step; y -= step) {
      const bx = this.getBankX(y, 1, extraPad) - offsetX;
      path.lineTo(bx, y);
    }
    path.closePath();
    return path;
  }

  private buildRiverGeometry(): void {
    // Expand water clip slightly (+14px) so the feathered bank overlay hides the hard clip edge 100%!
    this.riverClipPath = this.createRiverPath(14);
    const waterImg = this.assets.get('tile_agua_rio')?.image;
    const flowImg = this.assets.get('tile_agua_corrente')?.image;
    const gctx = this.groundCanvas.getContext('2d');
    if (waterImg && gctx) {
      this.waterPattern = gctx.createPattern(waterImg, 'repeat');
    }
    if (flowImg && gctx) {
      this.flowPattern = gctx.createPattern(flowImg, 'repeat');
    }
  }

  private drawStreamBed(ctx: CanvasRenderingContext2D): void {
    // Keep the dark fallback bed well inside the water channel (-12px) so groundCanvas
    // preserves 100% painted dirt/grass all the way to the shoreline for buildRiverBankOverlay().
    const innerBed = this.createRiverPath(-12);
    ctx.save();
    ctx.fillStyle = '#203640';
    ctx.fill(innerBed);
    ctx.restore();
  }

  /**
   * Pre-render a natural, organic, feathered riverbank overlay drawn ON TOP of the animated river water:
   * - Softly blends the real groundCanvas dirt/grass texture over the water's edge (eliminates hard vector cut!)
   * - Adds soft damp-earth moisture & gentle shallow-water shading (no flat curb, no dashed highway stripe!)
   * - Scatters hand-inked Berserk-style river rocks, pebbles, and mossy bank grass tufts along both shorelines.
   */
  private buildRiverBankOverlay(): void {
    const ctx = this.bankOverlayCanvas.getContext('2d');
    if (!ctx) return;
    const ox = this.bankOverlayX;
    const ow = this.bankOverlayW;

    ctx.clearRect(0, 0, ow, this.height);

    // 1) Soft blurred shallow-water shadow right along the inner shoreline (fades smoothly into water)
    const innerWaterPath = this.createRiverPath(2, ox);
    const bankOuterPath = this.createRiverPath(28, ox);

    ctx.save();
    ctx.clip(innerWaterPath);
    ctx.filter = 'blur(10px)';
    ctx.strokeStyle = 'rgba(14, 24, 28, 0.52)';
    ctx.lineWidth = 22;
    ctx.stroke(innerWaterPath);
    ctx.filter = 'none';
    ctx.restore();

    // 2) Copy the real painted ground texture (dirt, grass, wildflowers) onto the overlay,
    //    then carve out the river interior with a soft feathered alpha transition so ground melts into water!
    const groundStrip = document.createElement('canvas');
    groundStrip.width = ow;
    groundStrip.height = this.height;
    const gctx = groundStrip.getContext('2d');
    if (gctx) {
      // Grab the exact painted ground around the river
      gctx.drawImage(this.groundCanvas, ox, 0, ow, this.height, 0, 0, ow, this.height);

      // Keep only the shoreline collar (within ~52px outside the water) so we don't overdraw the whole map
      gctx.globalCompositeOperation = 'destination-in';
      const collarPath = this.createRiverPath(52, ox);
      gctx.fillStyle = '#ffffff';
      gctx.fill(collarPath);

      // Softly darken the wet earth right near the waterline (within ~24px) for natural moisture
      gctx.globalCompositeOperation = 'source-atop';
      gctx.filter = 'blur(9px)';
      gctx.fillStyle = 'rgba(22, 18, 13, 0.42)';
      gctx.fill(bankOuterPath);
      gctx.filter = 'none';

      // Carve out the water channel with a smooth 9px blurred feather (no sharp cutout!)
      gctx.globalCompositeOperation = 'destination-out';
      gctx.filter = 'blur(7px)';
      gctx.fillStyle = '#000000';
      gctx.fill(this.createRiverPath(-2, ox));
      gctx.filter = 'none';

      // Second crisp-but-soft inner cutout to guarantee clear water center
      gctx.fill(this.createRiverPath(-7, ox));

      ctx.drawImage(groundStrip, 0, 0);
    }

    // 3) Hand-inked Berserk-style riverbank stones, pebbles, wet mud pockets & overhanging moss/grass tufts
    let seed = 9482713;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const drawInkedRiverRock = (rx: number, ry: number, radX: number, radY: number, rot: number, wet: boolean) => {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rot);

      // Soft water/ground contact shadow
      ctx.fillStyle = wet ? 'rgba(12, 22, 26, 0.45)' : 'rgba(18, 16, 13, 0.35)';
      ctx.beginPath();
      ctx.ellipse(1.5, 2.5, radX * 1.12, radY * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Irregular hand-drawn rock polygon
      ctx.beginPath();
      const pts = 7;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const jitter = 0.82 + rand() * 0.3;
        const px = Math.cos(a) * radX * jitter;
        const py = Math.sin(a) * radY * jitter;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      // Earthy slate-stone gradient matching tile_terra_trilha & bridge stone palette
      const grad = ctx.createLinearGradient(-radX, -radY, radX, radY);
      if (wet) {
        grad.addColorStop(0, '#6a6f67');
        grad.addColorStop(0.55, '#4d524c');
        grad.addColorStop(1, '#313837');
      } else {
        grad.addColorStop(0, '#857d70');
        grad.addColorStop(0.55, '#645d52');
        grad.addColorStop(1, '#433e36');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle top highlight & dark ink outline
      ctx.strokeStyle = 'rgba(20, 18, 15, 0.82)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Occasional tiny moss patch on larger shoreline stones
      if (radX > 7 && rand() < 0.45) {
        ctx.fillStyle = 'rgba(72, 88, 52, 0.65)';
        ctx.beginPath();
        ctx.ellipse(-radX * 0.25, -radY * 0.25, radX * 0.42, radY * 0.32, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawBankGrassTuft = (gx: number, gy: number, leanDir: number) => {
      ctx.save();
      ctx.lineCap = 'round';
      const blades = 3 + Math.floor(rand() * 3);
      for (let b = 0; b < blades; b++) {
        const bx = gx + (rand() - 0.5) * 9;
        const by = gy + (rand() - 0.5) * 5;
        const h = 6 + rand() * 7;
        const lean = leanDir * (2 + rand() * 4.5) + (rand() - 0.5) * 3;
        ctx.strokeStyle = b % 2 === 0 ? '#3a462c' : '#53613e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + lean * 0.4, by - h * 0.6, bx + lean, by - h);
        ctx.stroke();
      }
      ctx.restore();
    };

    // Walk along both shorelines and dress them organically with stones, gravel & overhanging grass tufts
    for (const side of [-1, 1] as const) {
      for (let y = 18; y < this.height - 18; y += 16 + Math.floor(rand() * 14)) {
        // Keep the stone bridge deck entrance & arch abutments clean (y: 1085..1255)
        if (y > 1085 && y < 1255) continue;

        const edgeX = this.getBankX(y, side, 0) - ox;

        // Shoreline rocks & cobbles nestled right at the water-earth transition
        if (rand() < 0.72) {
          const inset = (rand() - 0.42) * 16; // straddles waterline naturally
          const rx = edgeX + side * inset;
          const ry = y + (rand() - 0.5) * 10;
          const radX = 4.5 + rand() * 8.5;
          const radY = radX * (0.58 + rand() * 0.28);
          drawInkedRiverRock(rx, ry, radX, radY, (rand() - 0.5) * 0.8, inset < 3);

          // Tiny companion pebbles around larger stones
          if (radX > 8) {
            for (let k = 0; k < 2; k++) {
              const px = rx + (rand() - 0.5) * 18;
              const py = ry + (rand() - 0.5) * 12;
              drawInkedRiverRock(px, py, 2.5 + rand() * 3, 2 + rand() * 2.2, rand(), inset < 4);
            }
          }
        }

        // Overhanging mossy grass tufts peeking from the bank edge toward the water
        if (rand() < 0.68) {
          const gx = edgeX + side * (5 + rand() * 14);
          const gy = y + (rand() - 0.5) * 12;
          drawBankGrassTuft(gx, gy, -side);
        }
      }
    }
  }

  /**
   * Exact arched geometry of the double-arch stone bridge centered at (2160, 1272), scale 1.05.
   * Returns world-space Y bands for the walkable cobblestone deck and the solid north/south parapet walls.
   */
  private getBridgeGeometry(x: number): {
    inBridgeX: boolean;
    deckTop: number;
    deckBot: number;
    northWallTop: number;
    southWallBot: number;
  } {
    const halfSpan = 232;
    const dx = Math.abs(x - 2160);
    const u = Math.min(1, dx / halfSpan);
    const archDrop = u * u * 36;
    return {
      inBridgeX: dx <= halfSpan,
      northWallTop: 1072 + archDrop,
      deckTop: 1108 + archDrop,
      deckBot: 1152 + archDrop,
      southWallBot: 1206 + archDrop,
    };
  }

  /**
   * Returns true if a point is inside the mountain river and NOT on the walkable stone bridge deck.
   */
  isBlockedByStream(x: number, y: number): boolean {
    const bg = this.getBridgeGeometry(x);
    if (bg.inBridgeX && y >= bg.deckTop - 2 && y <= bg.deckBot + 2) {
      return false;
    }
    const sx = this.getStreamCenterX(y);
    const hw = this.getStreamHalfWidth(y);
    return Math.abs(x - sx) < hw + 8;
  }

  private populatePropsAndLights(): void {
    const addProp = (p: MapProp) => {
      this.props.push(p);
      if (p.colliderRadius && p.colliderRadius > 0) {
        this.colliders.push({
          x: p.x,
          y: p.y + (p.colliderOffsetY ?? 0),
          radius: p.colliderRadius,
        });
      }
    };

    // ===== 1. THREE SEPARATE NPC HOUSES (Godo, Rickert, Erica) =====
    // Negative sortOffsetY aligns Y-sorting with each house's front doorway/steps
    // so NPCs & Guts standing in front ALWAYS render cleanly on top of the house!

    // 1A. Casa & Forja de Godo (NW)
    addProp({
      id: 'godo_forge_house',
      spriteKey: 'poi_casa_forja_godo',
      x: 760,
      y: 920,
      scale: 0.96,
      shadowKey: null,
      colliderRadius: 145,
      colliderOffsetY: -95,
      sortOffsetY: -95,
      poiLabel: 'Casa & Forja de Godo',
    });

    // 1B. Oficina do Rickert (NE — ~920px east of Godo's Forge)
    addProp({
      id: 'rickert_workshop',
      spriteKey: 'poi_oficina_rickert',
      x: 1680,
      y: 910,
      scale: 0.94,
      shadowKey: null,
      colliderRadius: 140,
      colliderOffsetY: -90,
      sortOffsetY: -88,
      poiLabel: 'Oficina do Rickert',
    });

    // 1C. Chalé da Erica (SW — ~600px south of Godo's Forge)
    addProp({
      id: 'erica_cottage',
      spriteKey: 'poi_chale_erica',
      x: 780,
      y: 1520,
      scale: 0.94,
      shadowKey: null,
      colliderRadius: 132,
      colliderOffsetY: -88,
      sortOffsetY: -88,
      poiLabel: 'Chalé da Erica',
    });

    // ===== 2. CAVERNA DOS ELFOS — ANTIGA TERRA DAS FADAS (North — Abrigo da Casca) =====
    addProp({
      id: 'elf_cave',
      spriteKey: 'poi_entrada_caverna',
      x: 1220,
      y: 465,
      scale: 0.98,
      shadowKey: null,
      colliderRadius: 125,
      colliderOffsetY: -90,
      sortOffsetY: -85,
      poiLabel: 'Caverna dos Elfos',
    });

    // Pixel-aligned warm refuge lights ("refúgio quente num mundo hostil"):
    // Carve warm golden pools (#ffb35c / #ffe3b3) out of the cold dusk lightmap at every furnace, lantern & window!
    this.staticLights.push(
      // 1A. Godo's Forge glowing stone furnace hearth (main warm sanctuary anchor)
      {
        x: 765,
        y: 716,
        radius: 175,
        punchRadius: 340,
        punchStrength: 1.05,
        color: 'rgba(255, 179, 92, {A})',
        coreRgb: [255, 227, 179],
        punchRgb: [255, 162, 74],
        intensity: 0.24,
        flickerSpeed: 4.8,
        flickerAmp: 0.08,
        phase: 0.0,
      },
      // 1B. Godo's Forge yard anvil bounce light (spills warm firelight forward across Godo & anvil)
      {
        x: 845,
        y: 840,
        radius: 130,
        punchRadius: 270,
        punchStrength: 0.72,
        color: 'rgba(255, 179, 92, {A})',
        coreRgb: [255, 214, 150],
        punchRgb: [255, 168, 84],
        intensity: 0.1,
        flickerSpeed: 4.6,
        flickerAmp: 0.06,
        phase: 0.6,
      },
      // 1C. Godo's Forge upstairs warm lit window
      {
        x: 611,
        y: 614,
        radius: 75,
        punchRadius: 155,
        punchStrength: 0.72,
        color: 'rgba(255, 210, 128, {A})',
        coreRgb: [255, 232, 186],
        punchRgb: [255, 184, 102],
        intensity: 0.14,
        flickerSpeed: 2.9,
        flickerAmp: 0.04,
        phase: 1.4,
      },
      // 1D. Godo's Forge lower wall window
      {
        x: 585,
        y: 715,
        radius: 64,
        punchRadius: 135,
        punchStrength: 0.64,
        color: 'rgba(255, 206, 122, {A})',
        coreRgb: [255, 228, 178],
        punchRgb: [255, 182, 98],
        intensity: 0.11,
        flickerSpeed: 3.1,
        flickerAmp: 0.04,
        phase: 2.2,
      },
      // 2A. Rickert's Workshop hanging lantern (illuminates workbench & crossbow blueprints!)
      {
        x: 1516,
        y: 717,
        radius: 135,
        punchRadius: 280,
        punchStrength: 0.96,
        color: 'rgba(255, 188, 98, {A})',
        coreRgb: [255, 232, 185],
        punchRgb: [255, 179, 92],
        intensity: 0.21,
        flickerSpeed: 4.2,
        flickerAmp: 0.07,
        phase: 2.7,
      },
      // 2B. Rickert's Workshop warm candlelit window
      {
        x: 1688,
        y: 742,
        radius: 110,
        punchRadius: 230,
        punchStrength: 0.85,
        color: 'rgba(255, 194, 106, {A})',
        coreRgb: [255, 232, 184],
        punchRgb: [255, 180, 96],
        intensity: 0.16,
        flickerSpeed: 3.5,
        flickerAmp: 0.05,
        phase: 3.5,
      },
      // 3A. Erica's Cottage large warm hearth window
      {
        x: 869,
        y: 1342,
        radius: 130,
        punchRadius: 265,
        punchStrength: 0.92,
        color: 'rgba(255, 198, 112, {A})',
        coreRgb: [255, 234, 188],
        punchRgb: [255, 184, 100],
        intensity: 0.18,
        flickerSpeed: 3.2,
        flickerAmp: 0.05,
        phase: 0.9,
      },
      // 3B. Erica's Cottage front door hanging lantern
      {
        x: 743,
        y: 1359,
        radius: 118,
        punchRadius: 250,
        punchStrength: 0.9,
        color: 'rgba(255, 186, 98, {A})',
        coreRgb: [255, 230, 182],
        punchRgb: [255, 178, 92],
        intensity: 0.19,
        flickerSpeed: 4.4,
        flickerAmp: 0.07,
        phase: 1.9,
      },
      // 4A. Elf Cave interior hearth glow (sheltering Casca inside the mine mouth)
      {
        x: 1248,
        y: 292,
        radius: 135,
        punchRadius: 270,
        punchStrength: 0.9,
        color: 'rgba(255, 168, 86, {A})',
        coreRgb: [255, 224, 172],
        punchRgb: [255, 164, 82],
        intensity: 0.17,
        flickerSpeed: 3.9,
        flickerAmp: 0.07,
        phase: 1.5,
      },
      // 4B. Elf Cave entrance soft warm spill over Casca
      {
        x: 1222,
        y: 445,
        radius: 115,
        punchRadius: 235,
        punchStrength: 0.68,
        color: 'rgba(255, 190, 118, {A})',
        coreRgb: [248, 224, 188],
        punchRgb: [238, 184, 122],
        intensity: 0.08,
        flickerSpeed: 2.8,
        flickerAmp: 0.04,
        phase: 3.1,
      },
      // 4C. Subtle ancient fairy wildflower luminescence beside Elf Cave (cool pale elf-cyan)
      {
        x: 1125,
        y: 432,
        radius: 75,
        punchRadius: 155,
        punchStrength: 0.42,
        color: 'rgba(138, 224, 240, {A})',
        coreRgb: [192, 242, 250],
        punchRgb: [120, 206, 226],
        intensity: 0.08,
        flickerSpeed: 2.2,
        flickerAmp: 0.08,
        phase: 4.1,
      }
    );

    // ===== 3. COLINA DAS ESPADAS / MEMORIAL DO BANDO DO FALCÃO (South-West) =====
    addProp({
      id: 'memorial_sword_rock',
      spriteKey: 'poi_cemiterio_espadas',
      x: 640,
      y: 1850,
      scale: 1.0,
      shadowKey: 'sombra_boss',
      shadowScale: 1.05,
      colliderRadius: 88,
      colliderOffsetY: -36,
      poiLabel: 'Colina das Espadas',
    });

    addProp({
      id: 'memorial_swords_cluster_1',
      spriteKey: 'vfx_chuva_espadas',
      x: 495,
      y: 1920,
      scale: 0.56,
      shadowKey: null,
    });
    addProp({
      id: 'memorial_swords_cluster_2',
      spriteKey: 'vfx_chuva_espadas',
      x: 800,
      y: 1790,
      scale: 0.5,
      flipX: true,
      shadowKey: null,
    });
    addProp({
      id: 'memorial_tombstones_1',
      spriteKey: 'prop_lapides_goticas',
      x: 440,
      y: 1775,
      scale: 0.5,
      shadowKey: 'sombra_media',
      colliderRadius: 36,
    });

    // ===== 4. PONTE DE PEDRA & ESTRADA PARA MIDLAND (East) =====
    // Full double-arch medieval stone bridge (renders over animated river water, under Guts)
    addProp({
      id: 'wooden_bridge',
      spriteKey: 'poi_ponte_madeira',
      x: 2160,
      y: 1272,
      scale: 1.05,
      shadowKey: null,
      sortOffsetY: -450,
    });
    // Foreground stone parapet wall & bollards (Y-sorted just below the deck so Guts's boots pass cleanly behind it!)
    addProp({
      id: 'wooden_bridge_front',
      spriteKey: 'poi_ponte_madeira_frente',
      x: 2160,
      y: 1272,
      scale: 1.05,
      shadowKey: null,
      sortOffsetY: -80,
    });

    // Simple rustic barricades marking the exit road border
    const barricades: Array<[number, number, boolean]> = [
      [2710, 995, false],
      [2720, 1295, true],
    ];
    barricades.forEach(([bx, by, flip], idx) => {
      addProp({
        id: `barricade_${idx}`,
        spriteKey: 'prop_barricada',
        x: bx,
        y: by,
        scale: 0.72,
        flipX: flip,
        shadowKey: 'sombra_media',
        shadowScale: 0.85,
        colliderRadius: 36,
      });
    });

    // ===== 5. SIMPLE PERIMETER TREES (Clean flat framing, no busy cliff clutter) =====
    const trees: Array<[number, number, number, boolean]> = [
      [260, 420, 0.88, false],
      [230, 880, 0.86, true],
      [250, 1380, 0.9, false],
      [260, 1840, 0.88, true],
      [680, 290, 0.85, false],
      [1720, 310, 0.88, true],
      [2040, 480, 0.84, false],
      [2460, 360, 0.88, true],
      [2760, 620, 0.9, false],
      [2750, 1620, 0.9, true],
      [2440, 1820, 0.86, false],
      [1820, 1860, 0.86, true],
      [1340, 1890, 0.84, false],
    ];
    trees.forEach(([tx, ty, sc, flip], idx) => {
      addProp({
        id: `valley_tree_${idx}`,
        spriteKey: 'prop_arvore_morta',
        x: tx,
        y: ty,
        scale: sc,
        flipX: flip,
        shadowKey: 'sombra_boss',
        shadowScale: 0.75,
        colliderRadius: 28,
        colliderOffsetY: -10,
      });
    });
  }

  update(dt: number): void {
    this.waterTime += dt;
  }

  renderGround(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.groundCanvas, 0, 0);

    // Live animated hand-painted manga river water clipped to the organic channel
    if (this.riverClipPath) {
      ctx.save();
      ctx.clip(this.riverClipPath);

      // Layer 1: Stationary hand-painted manga watercolor riverbed & submerged ink-drawn stones
      // (stays anchored so riverbed rocks never slide downstream!)
      const waterImg = this.assets.get('tile_agua_rio')?.image;
      if (waterImg) {
        if (!this.waterPattern) {
          this.waterPattern = ctx.createPattern(waterImg, 'repeat');
        }
        if (this.waterPattern) {
          ctx.fillStyle = this.waterPattern;
          ctx.fillRect(1900, 0, 560, this.height);
        }
      }

      // Layer 2: Flowing translucent surface water currents gliding smoothly N -> S over the riverbed
      const flowImg = this.assets.get('tile_agua_corrente')?.image;
      if (flowImg) {
        if (!this.flowPattern) {
          this.flowPattern = ctx.createPattern(flowImg, 'repeat');
        }
        if (this.flowPattern) {
          const scrollY1 = (this.waterTime * 46) % 512;
          const swayX1 = Math.sin(this.waterTime * 0.7) * 4;
          ctx.save();
          ctx.globalAlpha = 0.72;
          ctx.translate(swayX1, scrollY1);
          ctx.fillStyle = this.flowPattern;
          ctx.fillRect(1860, -512, 640, this.height + 1024);
          ctx.restore();

          const scrollY2 = (this.waterTime * 27 + 230) % 512;
          const swayX2 = 165 + Math.cos(this.waterTime * 0.55) * 6;
          ctx.save();
          ctx.globalAlpha = 0.42;
          ctx.translate(swayX2, scrollY2);
          ctx.fillStyle = this.flowPattern;
          ctx.fillRect(1700, -512, 760, this.height + 1024);
          ctx.restore();
        }
      }

      // Layer 3: Soft cast shadow beneath the stone bridge arches onto the flowing water
      const bridgeGrad = ctx.createLinearGradient(0, 1145, 0, 1278);
      bridgeGrad.addColorStop(0, 'rgba(8, 14, 18, 0.52)');
      bridgeGrad.addColorStop(0.7, 'rgba(8, 14, 18, 0.34)');
      bridgeGrad.addColorStop(1, 'rgba(8, 14, 18, 0)');
      ctx.fillStyle = bridgeGrad;
      ctx.fillRect(1980, 1145, 360, 133);

      // Layer 4: Subtle animated white-water wake splitting around the central stone cutwater pier
      const wakePhase = (this.waterTime * 1.6) % 1;
      ctx.strokeStyle = `rgba(196, 220, 226, ${(0.38 * (1 - wakePhase * 0.55)).toFixed(2)})`;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2136 - wakePhase * 8, 1254 + wakePhase * 16);
      ctx.quadraticCurveTo(2160, 1272 + wakePhase * 18, 2184 + wakePhase * 8, 1254 + wakePhase * 16);
      ctx.stroke();

      ctx.restore();
    }

    // Natural feathered riverbank overlay (painted dirt/grass melting into water + hand-inked shore stones & reeds)
    ctx.drawImage(this.bankOverlayCanvas, this.bankOverlayX, 0);
  }

  /**
   * Resolve circle collision against simple valley bounds, widened river, stone bridge parapets, and solid props.
   */
  resolveMovement(x: number, y: number, radius: number): { x: number; y: number } {
    let nx = Math.max(180, Math.min(this.width - 180, x));
    let ny = Math.max(220, Math.min(this.height - 160, y));

    for (const col of this.colliders) {
      const dx = nx - col.x;
      const dy = ny - col.y;
      const minDist = radius + col.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        nx += (dx / dist) * push;
        ny += (dy / dist) * push;
      }
    }

    // 1) Solid arched stone bridge parapet walls (North wall & South wall) using minimum-penetration push
    const bridgeHalfSpan = 232;
    const bridgeLeft = 2160 - bridgeHalfSpan;
    const bridgeRight = 2160 + bridgeHalfSpan;

    if (nx + radius > bridgeLeft && nx - radius < bridgeRight) {
      const clampedX = Math.max(bridgeLeft, Math.min(bridgeRight, nx));
      const bg = this.getBridgeGeometry(clampedX);

      // Helper to resolve collision against an arched solid wall band [wallTop..wallBot]
      const resolveWallBand = (wallTop: number, wallBot: number) => {
        if (ny + radius > wallTop && ny - radius < wallBot) {
          const penTop = ny + radius - wallTop;      // push north (up)
          const penBot = wallBot - (ny - radius);    // push south (down)
          const penLeft = nx + radius - bridgeLeft;  // push west (left)
          const penRight = bridgeRight - (nx - radius); // push east (right)
          const minPen = Math.min(penTop, penBot, penLeft, penRight);
          if (minPen === penTop) ny = wallTop - radius;
          else if (minPen === penBot) ny = wallBot + radius;
          else if (minPen === penLeft) nx = bridgeLeft - radius;
          else nx = bridgeRight + radius;
        }
      };

      // North stone parapet wall: solid masonry from northWallTop..deckTop (adjusted by player foot radius)
      // Note: player's foot pivot is at ny; deckTop..deckBot is the exact allowed foot corridor.
      resolveWallBand(bg.northWallTop, bg.deckTop - radius + 4);
      // South stone parapet wall & lower arch masonry: solid from deckBot..southWallBot
      resolveWallBand(bg.deckBot + radius - 4, bg.southWallBot);
    }

    // 2) River water collision everywhere outside the walkable cobblestone deck
    const bgNow = this.getBridgeGeometry(nx);
    const onBridgeDeck =
      bgNow.inBridgeX && ny >= bgNow.deckTop - 2 && ny <= bgNow.deckBot + 2;

    if (!onBridgeDeck && this.isBlockedByStream(nx, ny)) {
      const sx = this.getStreamCenterX(ny);
      const hw = this.getStreamHalfWidth(ny) + 9 + radius * 0.4;
      if (nx < sx) nx = sx - hw;
      else nx = sx + hw;
    }

    // 3) Final guard: while crossing over the river channel on the bridge, stay strictly inside the cobblestone deck
    const sxFinal = this.getStreamCenterX(ny);
    const hwFinal = this.getStreamHalfWidth(ny) + 6;
    if (onBridgeDeck && Math.abs(nx - sxFinal) < hwFinal && bgNow.inBridgeX) {
      ny = Math.max(bgNow.deckTop + 4, Math.min(bgNow.deckBot - 4, ny));
    }

    return { x: nx, y: ny };
  }

  getActiveZone(x: number, y: number): ZoneLabel {
    let best = this.zones[0];
    let bestScore = Infinity;
    for (const z of this.zones) {
      const d = Math.hypot(x - z.x, y - z.y) / z.radius;
      if (d < bestScore) {
        bestScore = d;
        best = z;
      }
    }
    return best;
  }
}
