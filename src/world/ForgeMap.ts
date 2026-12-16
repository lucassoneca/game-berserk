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
  private riverClipPath: Path2D | null = null;
  private waterPattern: CanvasPattern | null = null;
  private flowPattern: CanvasPattern | null = null;
  private waterTime = 0;

  constructor(private assets: AssetManager) {
    this.groundCanvas = document.createElement('canvas');
    this.groundCanvas.width = this.width;
    this.groundCanvas.height = this.height;

    this.defineZones();
    this.buildRiverGeometry();
    this.buildGroundCache();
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
    // Subtle organic shoreline wobble so banks never look ruler-straight
    const phase = side < 0 ? 0.4 : 2.7;
    return Math.sin(y * 0.029 + phase) * 5.5 + Math.cos(y * 0.067 - phase) * 3.0;
  }

  private createRiverPath(extraPad = 0): Path2D {
    const path = new Path2D();
    const step = 16;
    for (let y = -step; y <= this.height + step; y += step) {
      const cx = this.getStreamCenterX(y);
      const hw = this.getStreamHalfWidth(y) + extraPad + this.getBankEdgeOffset(y, -1);
      if (y === -step) path.moveTo(cx - hw, y);
      else path.lineTo(cx - hw, y);
    }
    for (let y = this.height + step; y >= -step; y -= step) {
      const cx = this.getStreamCenterX(y);
      const hw = this.getStreamHalfWidth(y) + extraPad + this.getBankEdgeOffset(y, 1);
      path.lineTo(cx + hw, y);
    }
    path.closePath();
    return path;
  }

  private buildRiverGeometry(): void {
    this.riverClipPath = this.createRiverPath(0);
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
    const dampOuter = this.createRiverPath(24);
    const mudRim = this.createRiverPath(9);
    const waterPath = this.riverClipPath ?? this.createRiverPath(0);

    ctx.save();
    // 1) Soft damp-earth moisture stain where soil meets the river
    ctx.save();
    ctx.filter = 'blur(8px)';
    ctx.fillStyle = 'rgba(26, 22, 17, 0.36)';
    ctx.fill(dampOuter);
    ctx.restore();

    // 2) Carved wet clay & mossy earth embankment rim with crisp dark-fantasy ink edge
    ctx.fillStyle = '#3a342a';
    ctx.fill(mudRim);
    ctx.strokeStyle = 'rgba(18, 16, 12, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.stroke(mudRim);

    // 3) Subtle mossy bank grass lip overhanging the wet mud edge
    ctx.strokeStyle = 'rgba(64, 76, 46, 0.55)';
    ctx.lineWidth = 5;
    ctx.setLineDash([18, 14, 9, 12]);
    ctx.stroke(mudRim);
    ctx.setLineDash([]);

    // 4) Deep water fallback bed underneath the live animated tile_agua_rio layer
    ctx.fillStyle = '#223a44';
    ctx.fill(waterPath);
    ctx.restore();
  }

  /**
   * Returns true if a point is inside the mountain river and NOT on the stone arch bridge deck.
   */
  isBlockedByStream(x: number, y: number): boolean {
    // Horizontal stone arch bridge crossing corridor centered at (2160, 1138)
    if (Math.abs(y - 1138) < 38 && Math.abs(x - 2160) < 220) {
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

    // Very minimal, natural hearth warmth (NO bright glowing orbs or purple lights!)
    this.staticLights.push(
      {
        x: 775,
        y: 805,
        radius: 105,
        color: 'rgba(255, 138, 56, {A})',
        intensity: 0.09,
        flickerSpeed: 6.0,
        flickerAmp: 0.08,
        phase: 0,
      },
      {
        x: 1220,
        y: 385,
        radius: 90,
        color: 'rgba(255, 165, 84, {A})',
        intensity: 0.07,
        flickerSpeed: 4.5,
        flickerAmp: 0.06,
        phase: 1.5,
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
    // Foreground stone parapet wall & bollards (Y-sorted at south deck edge so Guts's boots pass cleanly behind it!)
    addProp({
      id: 'wooden_bridge_front',
      spriteKey: 'poi_ponte_madeira_frente',
      x: 2160,
      y: 1272,
      scale: 1.05,
      shadowKey: null,
      sortOffsetY: -86,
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

      // Layer 3: Bank overhang depth shadow & delicate animated shoreline foam
      ctx.strokeStyle = 'rgba(10, 18, 22, 0.58)';
      ctx.lineWidth = 24;
      ctx.stroke(this.riverClipPath);

      ctx.strokeStyle = 'rgba(186, 212, 218, 0.28)';
      ctx.lineWidth = 3.0;
      ctx.setLineDash([20, 16, 10, 22]);
      ctx.lineDashOffset = -this.waterTime * 26;
      ctx.stroke(this.riverClipPath);
      ctx.setLineDash([]);

      // Layer 4: Soft cast shadow beneath the stone bridge arches onto the flowing water
      const bridgeGrad = ctx.createLinearGradient(0, 1145, 0, 1278);
      bridgeGrad.addColorStop(0, 'rgba(8, 14, 18, 0.52)');
      bridgeGrad.addColorStop(0.7, 'rgba(8, 14, 18, 0.34)');
      bridgeGrad.addColorStop(1, 'rgba(8, 14, 18, 0)');
      ctx.fillStyle = bridgeGrad;
      ctx.fillRect(1980, 1145, 360, 133);

      // Layer 5: Subtle animated white-water wake splitting around the central stone cutwater pier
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

    if (this.isBlockedByStream(nx, ny)) {
      const sx = this.getStreamCenterX(ny);
      const hw = this.getStreamHalfWidth(ny) + 9;
      // Keep the player cleanly inside the stone bridge parapet walls if they press up/down while crossing
      if (Math.abs(nx - 2160) < hw - 6 && Math.abs(ny - 1138) < 76) {
        ny = ny < 1138 ? 1138 - 37 : 1138 + 37;
      } else {
        if (nx < sx) nx = sx - hw;
        else nx = sx + hw;
      }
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
