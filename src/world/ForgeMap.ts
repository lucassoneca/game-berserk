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

export class ForgeMap {
  readonly width = 2400;
  readonly height = 1700;

  readonly colliders: CircleCollider[] = [];
  readonly props: MapProp[] = [];
  readonly staticLights: PointLight[] = [];
  readonly zones: ZoneLabel[] = [];

  private groundCanvas: HTMLCanvasElement;
  private waterTime = 0;

  constructor(private assets: AssetManager) {
    this.groundCanvas = document.createElement('canvas');
    this.groundCanvas.width = this.width;
    this.groundCanvas.height = this.height;

    this.defineZones();
    this.buildGroundCache();
    this.populatePropsAndLights();
  }

  private defineZones(): void {
    this.zones.push(
      {
        id: 'forge',
        name: 'O FORJAR DE GODO',
        subtitle: 'ZONA SEGURA • CASA DO FERREIRO',
        x: 910,
        y: 830,
        radius: 390,
      },
      {
        id: 'cave',
        name: 'ENTRADA DA CAVERNA DE MINERAÇÃO',
        subtitle: 'ABRIGO NAS MONTANHAS',
        x: 560,
        y: 380,
        radius: 280,
      },
      {
        id: 'memorial',
        name: 'O CEMITÉRIO DAS ESPADAS',
        subtitle: 'COLINA MEMORIAL',
        x: 610,
        y: 1320,
        radius: 290,
      },
      {
        id: 'forest',
        name: 'CLAREIRA DA FLORESTA & PONTE',
        subtitle: 'TRILHA PARA MIDLAND',
        x: 1790,
        y: 860,
        radius: 370,
      }
    );
  }

  /**
   * Pre-render the entire 2400x1700 isometric 2:1 ground layer using the hand-painted Sheet 03 tiles,
   * dirt trails, dark valley cliff edges, and mountain stream bed.
   */
  private buildGroundCache(): void {
    const ctx = this.groundCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#14171a';
    ctx.fillRect(0, 0, this.width, this.height);

    const tileStone = this.assets.get('tile_pedras_castelo')?.image;
    const tileEarth = this.assets.get('tile_terra_arrasada')?.image;
    const tileMud = this.assets.get('tile_lama_amaldicoada')?.image;
    const tileEclipse = this.assets.get('tile_chao_eclipse')?.image;

    const tw = 256;
    const th = 128;

    // Staggered isometric diamond tiling covering the entire valley
    for (let row = -1; row <= Math.ceil(this.height / (th / 2)) + 2; row++) {
      const cy = row * (th / 2);
      const xOffset = (row % 2) * (tw / 2);
      for (let col = -1; col <= Math.ceil(this.width / tw) + 2; col++) {
        const cx = col * tw + xOffset;
        const tileImg = this.pickGroundTile(cx, cy, tileStone, tileEarth, tileMud, tileEclipse);
        if (tileImg) {
          ctx.drawImage(tileImg, Math.round(cx - tw / 2), Math.round(cy - th / 2), tw, th);
        }
      }
    }

    // Subtle organic blending dirt/moss/darkness overlays so the ground looks cohesive like Path of Exile 2
    const paintSoftPatch = (x: number, y: number, rx: number, ry: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Warm forge ash & soot around Godo's courtyard
    paintSoftPatch(880, 770, 290, 180, 'rgba(38, 22, 14, 0.34)');
    // Dark damp shadow near Cave Mouth
    paintSoftPatch(540, 340, 260, 170, 'rgba(10, 12, 16, 0.52)');
    // Mossy shadow around Memorial Hill
    paintSoftPatch(600, 1340, 280, 175, 'rgba(20, 26, 22, 0.42)');
    // Crimson/dark earth tint under the hidden Sacrifice Altar
    paintSoftPatch(1920, 440, 180, 110, 'rgba(55, 10, 16, 0.38)');

    // Mountain Stream Bed flowing through the Eastern Clearing (crossed by bridge at x=1560, y=870)
    this.drawStreamBed(ctx);

    // Subtle worn foot-trails connecting Forge <-> Cave, Forge <-> Memorial, Forge <-> Bridge <-> Midland Exit
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(72, 58, 44, 0.34)';
    ctx.lineWidth = 76;
    const trails: Array<[number, number][]> = [
      [
        [920, 860],
        [750, 620],
        [610, 440],
      ],
      [
        [900, 920],
        [780, 1140],
        [660, 1290],
      ],
      [
        [1020, 870],
        [1320, 880],
        [1560, 870],
        [1840, 860],
        [2040, 845],
      ],
    ];
    for (const path of trails) {
      ctx.beginPath();
      path.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
    ctx.restore();

    // Darken perimeter border edges naturally into the mountain fog
    const edgeGrad = ctx.createRadialGradient(
      this.width * 0.48,
      this.height * 0.5,
      Math.min(this.width, this.height) * 0.38,
      this.width * 0.5,
      this.height * 0.5,
      this.width * 0.62
    );
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(0.75, 'rgba(7,9,12,0.45)');
    edgeGrad.addColorStop(1, 'rgba(5,6,9,0.92)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private pickGroundTile(
    x: number,
    y: number,
    stone?: HTMLImageElement,
    earth?: HTMLImageElement,
    mud?: HTMLImageElement,
    eclipse?: HTMLImageElement
  ): HTMLImageElement | undefined {
    // Hidden Sacrifice Altar sanctuary patch
    if (Math.hypot((x - 1920) * 0.85, (y - 440) * 1.25) < 165 && eclipse) {
      return eclipse;
    }
    // Godo's Forge cobbled patio
    if (Math.hypot((x - 890) * 0.72, (y - 835) * 1.05) < 310 && stone) {
      return stone;
    }
    // Eastern forest & riverbank muddy grass
    if (x > 1360 && mud) {
      // Mix occasional earth tiles along the forest trail
      if (Math.abs(y - 865) < 95 && earth) return earth;
      return mud;
    }
    // Western & northern rocky scorched mountain earth
    return earth ?? mud ?? stone;
  }

  private getStreamCenterX(y: number): number {
    return 1650 - (y - 200) * 0.14 + Math.sin(y * 0.0065) * 42;
  }

  private drawStreamBed(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = 0; y <= this.height; y += 30) {
      const sx = this.getStreamCenterX(y);
      if (y === 0) ctx.moveTo(sx, y);
      else ctx.lineTo(sx, y);
    }
    // Outer wet bank
    ctx.strokeStyle = 'rgba(20, 26, 28, 0.85)';
    ctx.lineWidth = 148;
    ctx.stroke();

    // Deep murky mountain stream water
    ctx.strokeStyle = '#15242c';
    ctx.lineWidth = 104;
    ctx.stroke();

    // Inner reflective channel
    ctx.strokeStyle = '#1d3440';
    ctx.lineWidth = 66;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Returns true if a point is inside the mountain stream and NOT on the wooden bridge.
   */
  isBlockedByStream(x: number, y: number): boolean {
    // Wooden bridge crossing zone around (1560, 870)
    if (Math.abs(y - 865) < 62 && Math.abs(x - 1560) < 145) {
      return false;
    }
    const sx = this.getStreamCenterX(y);
    return Math.abs(x - sx) < 46;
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

    // ===== 1. O FORJAR DE GODO (Center-West) =====
    addProp({
      id: 'godo_forge_house',
      spriteKey: 'poi_casa_forja_godo',
      x: 700,
      y: 790,
      scale: 0.96,
      shadowKey: null,
      colliderRadius: 112,
      colliderOffsetY: -45,
      sortOffsetY: -12,
      poiLabel: 'Casa & Forja de Godo',
    });

    addProp({
      id: 'forge_anvil_rack',
      spriteKey: 'poi_bigorna_bancada',
      x: 985,
      y: 775,
      scale: 0.78,
      shadowKey: 'sombra_media',
      shadowScale: 1.05,
      colliderRadius: 48,
      colliderOffsetY: -16,
    });

    // Warm Forge Hearth Light + Anvil Light
    this.staticLights.push(
      {
        x: 780,
        y: 710,
        radius: 260,
        color: 'rgba(255, 118, 42, {A})',
        intensity: 0.42,
        flickerSpeed: 7.5,
        flickerAmp: 0.14,
        phase: 0,
      },
      {
        x: 980,
        y: 745,
        radius: 140,
        color: 'rgba(255, 150, 72, {A})',
        intensity: 0.22,
        flickerSpeed: 5.2,
        flickerAmp: 0.1,
        phase: 1.4,
      },
      // Erica's warm lantern glow
      {
        x: 735,
        y: 835,
        radius: 130,
        color: 'rgba(255, 188, 95, {A})',
        intensity: 0.25,
        flickerSpeed: 4.5,
        flickerAmp: 0.08,
        phase: 2.3,
      }
    );

    // ===== 2. ENTRADA DA CAVERNA DE MINERAÇÃO (North-West) =====
    addProp({
      id: 'mining_cave',
      spriteKey: 'poi_entrada_caverna',
      x: 530,
      y: 365,
      scale: 0.98,
      shadowKey: null,
      colliderRadius: 105,
      colliderOffsetY: -55,
      sortOffsetY: -20,
      poiLabel: 'Caverna de Mineração',
    });

    // Bone Braziers flanking the Cave Mouth and Courtyard
    const braziers: Array<[number, number]> = [
      [385, 430],
      [695, 425],
      [1150, 690],
      [1180, 980],
      [1410, 785],
      [1725, 955],
    ];
    braziers.forEach(([bx, by], idx) => {
      addProp({
        id: `brazier_${idx}`,
        spriteKey: 'prop_pilar_tocha',
        x: bx,
        y: by,
        scale: 0.72,
        shadowKey: 'sombra_pequena',
        shadowScale: 0.85,
        colliderRadius: 20,
      });
      this.staticLights.push({
        x: bx,
        y: by - 68,
        radius: 165,
        color: idx >= 4 ? 'rgba(182, 95, 255, {A})' : 'rgba(255, 120, 56, {A})',
        intensity: 0.3,
        flickerSpeed: 6.4 + idx * 0.5,
        flickerAmp: 0.13,
        phase: idx * 1.1,
      });
    });

    // ===== 3. O CEMITÉRIO DAS ESPADAS / MEMORIAL HILL (South-West) =====
    addProp({
      id: 'memorial_sword_rock',
      spriteKey: 'poi_cemiterio_espadas',
      x: 580,
      y: 1345,
      scale: 0.95,
      shadowKey: 'sombra_boss',
      shadowScale: 1.1,
      colliderRadius: 88,
      colliderOffsetY: -35,
      poiLabel: 'Cemitério das Espadas',
    });

    addProp({
      id: 'memorial_tombstones_1',
      spriteKey: 'prop_lapides_goticas',
      x: 390,
      y: 1270,
      scale: 0.55,
      shadowKey: 'sombra_media',
      colliderRadius: 42,
    });
    addProp({
      id: 'memorial_tombstones_2',
      spriteKey: 'prop_lapides_goticas',
      x: 785,
      y: 1390,
      scale: 0.52,
      flipX: true,
      shadowKey: 'sombra_media',
      colliderRadius: 40,
    });
    addProp({
      id: 'memorial_swords_cluster_1',
      spriteKey: 'vfx_chuva_espadas',
      x: 470,
      y: 1435,
      scale: 0.56,
      shadowKey: null,
    });
    addProp({
      id: 'memorial_swords_cluster_2',
      spriteKey: 'vfx_chuva_espadas',
      x: 720,
      y: 1245,
      scale: 0.48,
      flipX: true,
      shadowKey: null,
    });
    addProp({
      id: 'memorial_statue',
      spriteKey: 'prop_estatua_demoniaca',
      x: 350,
      y: 1085,
      scale: 0.56,
      shadowKey: 'sombra_media',
      colliderRadius: 36,
    });

    // ===== 4. PONTE DE MADEIRA & CLAREIRA LESTE =====
    // Drawn flat under characters via sortOffsetY = -180 so Guts walks ON TOP of the bridge!
    addProp({
      id: 'wooden_bridge',
      spriteKey: 'poi_ponte_madeira',
      x: 1565,
      y: 945,
      scale: 0.96,
      shadowKey: null,
      sortOffsetY: -450,
    });

    // Ruined columns framing the Eastern Clearing & Trail to Midland
    addProp({
      id: 'ruin_col_1',
      spriteKey: 'prop_coluna_ruinas',
      x: 1850,
      y: 675,
      scale: 0.56,
      shadowKey: 'sombra_media',
      colliderRadius: 36,
    });
    addProp({
      id: 'ruin_col_2',
      spriteKey: 'prop_coluna_ruinas',
      x: 1940,
      y: 1095,
      scale: 0.54,
      flipX: true,
      shadowKey: 'sombra_media',
      colliderRadius: 36,
    });

    // Barricades along valley chokepoints
    const barricades: Array<[number, number, boolean]> = [
      [840, 445, false],
      [1290, 560, true],
      [1310, 1140, false],
      [2085, 725, false],
      [2095, 980, true],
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
        shadowScale: 0.9,
        colliderRadius: 38,
      });
    });

    // ===== 5. TWISTED DEAD TREES & JAGGED MOUNTAIN CLIFFS (PERIMETER ENCLAVE) =====
    const trees: Array<[number, number, number, boolean]> = [
      [255, 620, 0.88, false],
      [285, 900, 0.82, true],
      [245, 1340, 0.9, false],
      [980, 320, 0.85, true],
      [1230, 360, 0.88, false],
      [1425, 470, 0.78, true],
      [1785, 320, 0.84, false],
      [2120, 480, 0.9, true],
      [1765, 1245, 0.86, false],
      [2045, 1280, 0.92, true],
      [1320, 1370, 0.84, false],
      [1045, 1455, 0.86, true],
    ];
    trees.forEach(([tx, ty, sc, flip], idx) => {
      addProp({
        id: `dead_tree_${idx}`,
        spriteKey: 'prop_arvore_morta',
        x: tx,
        y: ty,
        scale: sc,
        flipX: flip,
        shadowKey: 'sombra_boss',
        shadowScale: 0.85,
        colliderRadius: 30,
        colliderOffsetY: -10,
      });
    });

    // Jagged dark mountain cliffs forming the enclosed valley walls
    const cliffs: Array<[number, number, number, boolean]> = [
      [215, 290, 0.96, false],
      [810, 240, 0.92, true],
      [1110, 235, 0.88, false],
      [1480, 235, 0.92, true],
      [2190, 310, 0.98, false],
      [2230, 620, 0.92, true],
      [2225, 1140, 0.96, false],
      [2165, 1475, 0.98, true],
      [1700, 1560, 0.94, false],
      [1210, 1585, 0.96, true],
      [740, 1580, 0.92, false],
      [260, 1520, 0.98, true],
      [165, 1120, 0.95, false],
      [160, 740, 0.96, true],
    ];
    cliffs.forEach(([cx, cy, sc, flip], idx) => {
      addProp({
        id: `cliff_${idx}`,
        spriteKey: 'poi_penhasco_rocha',
        x: cx,
        y: cy,
        scale: sc,
        flipX: flip,
        shadowKey: null,
        colliderRadius: 82 * sc,
        colliderOffsetY: -26,
      });
    });
  }

  update(dt: number): void {
    this.waterTime += dt;
  }

  renderGround(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.groundCanvas, 0, 0);

    // Subtle animated murky stream ripples
    ctx.save();
    ctx.strokeStyle = 'rgba(135, 178, 198, 0.16)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 18; i++) {
      const y = ((i * 98 + this.waterTime * 36) % (this.height - 60)) + 30;
      // Don't draw ripples over the wooden bridge planks
      if (Math.abs(y - 865) < 55) continue;
      const sx = this.getStreamCenterX(y) + Math.sin(i * 2.1 + this.waterTime) * 18;
      ctx.beginPath();
      ctx.moveTo(sx - 6, y - 10);
      ctx.quadraticCurveTo(sx + 4, y, sx - 5, y + 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Resolve circle collision against valley boundaries, mountain stream, and solid props.
   */
  resolveMovement(x: number, y: number, radius: number): { x: number; y: number } {
    let nx = Math.max(195, Math.min(this.width - 195, x));
    let ny = Math.max(255, Math.min(this.height - 175, y));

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

    // Stream collision outside wooden bridge
    if (this.isBlockedByStream(nx, ny)) {
      const sx = this.getStreamCenterX(ny);
      if (nx < sx) nx = sx - 47;
      else nx = sx + 47;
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
