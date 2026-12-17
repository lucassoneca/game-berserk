import { Camera } from './Camera';
import { VISUAL_CONFIG } from './visualConfig';

export interface PointLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  flickerSpeed?: number;
  flickerAmp?: number;
  phase?: number;
}

/**
 * Post-processing & Atmosphere engine for "Sea of Stars Sombrio" (Berserk: Vale de Godo).
 *
 * Etapa 1:
 * - Pre-rendered, zero-allocation-per-frame color grading (desaturation + cold dusk multiply + subtle S-curve)
 * - Soft dark blue-black vignette (intensifies smoothly outside the Safe Zone)
 * - Cached monochrome film grain tile (0.03–0.05 alpha, fully toggleable)
 * - Dynamic Berserker Rage & low-Sanity visual feedback
 * All parameters live in `src/engine/visualConfig.ts`.
 */
export class LightingSystem {
  private time = 0;

  // Pre-rendered offscreen film grain tile (created once — zero per-frame allocations)
  private grainCanvas: HTMLCanvasElement;
  private grainPattern: CanvasPattern | null = null;

  constructor(_worldW: number, _worldH: number) {
    this.grainCanvas = this.buildGrainTile(VISUAL_CONFIG.filmGrain.tileSize);
  }

  private buildGrainTile(size: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Fast deterministic PRNG (mulberry32) for clean monochrome analog grain
    let seed = 0x51a7b3d9;
    const nextRand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < data.length; i += 4) {
      // Slightly cool-biased neutral monochrome grain centered around mid-gray (128)
      const n = (nextRand() + nextRand() - 1) * 115; // triangular distribution = smoother film grain
      const v = Math.max(0, Math.min(255, Math.round(128 + n)));
      data[i] = Math.max(0, v - 3);
      data[i + 1] = v;
      data[i + 2] = Math.min(255, v + 5);
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  update(dt: number, _worldW: number): void {
    this.time += dt;
  }

  renderWorldGlow(ctx: CanvasRenderingContext2D, lights: PointLight[]): void {
    if (lights.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const flicker =
        VISUAL_CONFIG.lighting.flickerEnabled && light.flickerAmp && light.flickerSpeed
          ? 1 + Math.sin(this.time * light.flickerSpeed + (light.phase ?? 0)) * light.flickerAmp
          : 1;
      const r = light.radius * flicker;
      const alpha = Math.min(0.28, light.intensity * flicker);
      const grad = ctx.createRadialGradient(light.x, light.y, 4, light.x, light.y, r);
      grad.addColorStop(0, light.color.replace('{A}', alpha.toFixed(3)));
      grad.addColorStop(0.45, light.color.replace('{A}', (alpha * 0.28).toFixed(3)));
      grad.addColorStop(1, light.color.replace('{A}', '0'));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Screen-space post-processing pass (runs after world pass, before HUD so UI stays razor-sharp).
   *
   * @param rageRatio 0..1.25 intensity while Berserker Rage is active
   * @param sanityRatio 0..1 current player sanity ratio (low sanity adds dread heartbeat + extra grain)
   * @param hostileRatio 0 (Vale de Godo safe zone) -> 1 (colder/darker road past the bridge toward Midland)
   */
  renderScreenAtmosphere(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rageRatio: number,
    sanityRatio = 1,
    hostileRatio = 0
  ): void {
    const w = camera.viewportW;
    const h = camera.viewportH;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.06;
    const clampedHostile = Math.max(0, Math.min(1, hostileRatio));
    const clampedSanity = Math.max(0, Math.min(1, sanityRatio));

    // =========================================================================
    // 1. COLOR GRADING — Overcast Berserk Dusk (GPU Canvas compositing, 0 CPU pixel loops)
    // =========================================================================
    const cg = VISUAL_CONFIG.colorGrading;
    if (cg.enabled) {
      ctx.save();

      // 1A. Gentle desaturation toward earthy dark-fantasy tones
      if (cg.desaturateAlpha > 0.005) {
        ctx.globalCompositeOperation = 'saturation';
        ctx.globalAlpha = Math.min(0.65, cg.desaturateAlpha + clampedHostile * 0.08);
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, w, h);
      }

      // 1B. Cool overcast steel-blue multiply wash (#2b3440), deepening outside Safe Zone
      const coldAlpha = Math.max(
        0,
        Math.min(0.75, cg.coldMultiplyAlpha + clampedHostile * cg.outOfSafeZoneExtraCold)
      );
      if (coldAlpha > 0.005) {
        const [cr, cgCol, cb] = cg.coldTintRgb;
        const mr = Math.round(255 * (1 - coldAlpha) + cr * coldAlpha);
        const mg = Math.round(255 * (1 - coldAlpha) + cgCol * coldAlpha);
        const mb = Math.round(255 * (1 - coldAlpha) + cb * coldAlpha);
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgb(${mr}, ${mg}, ${mb})`;
        ctx.fillRect(0, 0, w, h);
      }

      // 1C. Subtle S-curve contrast & leaden overcast sky->ground tonal gradient ('soft-light')
      if (cg.contrastOverlayAlpha > 0.005) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = cg.contrastOverlayAlpha;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, VISUAL_CONFIG.palette.mist);
        grad.addColorStop(0.45, '#7e8690');
        grad.addColorStop(1, VISUAL_CONFIG.palette.coldDeep);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    // =========================================================================
    // 2. VIGNETTE — Soft cool blue-black edge framing (keeps center combat crisp)
    // =========================================================================
    const vig = VISUAL_CONFIG.vignette;
    if (vig.enabled) {
      const edgeA = Math.min(0.82, vig.edgeAlpha + clampedHostile * vig.outOfSafeZoneBoost);
      if (edgeA > 0.005) {
        const [vr, vg, vb] = vig.rgb;
        const innerR = Math.min(w, h) * vig.innerRadiusRatio;
        ctx.save();
        const vGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
        vGrad.addColorStop(0, `rgba(${vr}, ${vg}, ${vb}, 0)`);
        vGrad.addColorStop(0.62, `rgba(${vr}, ${vg}, ${vb}, ${(edgeA * 0.32).toFixed(3)})`);
        vGrad.addColorStop(1, `rgba(${vr}, ${vg}, ${vb}, ${edgeA.toFixed(3)})`);
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // =========================================================================
    // 3. BERSERKER RAGE & LOW-SANITY FEEDBACK — Rare crimson accent & heartbeat dread
    // =========================================================================
    const rageCfg = VISUAL_CONFIG.rageAtmosphere;
    if (rageCfg.enabled && rageRatio > 0.01) {
      ctx.save();
      // Subtle warm-blood shift over the cold world while Berserker Rage burns
      if (rageCfg.warmShiftAlpha > 0.005) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = Math.min(0.28, rageCfg.warmShiftAlpha * rageRatio);
        ctx.fillStyle = VISUAL_CONFIG.palette.bloodAccent;
        ctx.fillRect(0, 0, w, h);
      }

      // Pulsing blood-crimson edge vignette (never obscures center combat)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const pulse = 0.78 + Math.sin(this.time * rageCfg.pulseSpeed) * 0.22;
      const peakA = Math.min(0.72, rageCfg.vignetteAlpha * pulse * rageRatio);
      const rVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, outerR);
      rVig.addColorStop(0, 'rgba(142, 31, 31, 0)');
      rVig.addColorStop(0.68, `rgba(142, 31, 31, ${(peakA * 0.42).toFixed(3)})`);
      rVig.addColorStop(1, `rgba(198, 47, 47, ${peakA.toFixed(3)})`);
      ctx.fillStyle = rVig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    const sanCfg = VISUAL_CONFIG.lowSanityAtmosphere;
    let lowSanitySeverity = 0;
    if (sanCfg.enabled && clampedSanity < sanCfg.threshold) {
      lowSanitySeverity = (sanCfg.threshold - clampedSanity) / Math.max(0.01, sanCfg.threshold);
      // Double-thump heartbeat envelope (lub-dub)
      const beatPhase = (this.time * sanCfg.heartbeatHz) % 1;
      const lub = Math.exp(-Math.pow((beatPhase - 0.14) / 0.06, 2));
      const dub = 0.65 * Math.exp(-Math.pow((beatPhase - 0.3) / 0.07, 2));
      const beat = Math.min(1, lub + dub);
      const sanAlpha = lowSanitySeverity * sanCfg.maxPulseAlpha * (0.45 + beat * 0.55);

      if (sanAlpha > 0.008) {
        ctx.save();
        const sVig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, outerR);
        sVig.addColorStop(0, 'rgba(20, 10, 18, 0)');
        sVig.addColorStop(0.72, `rgba(92, 16, 22, ${(sanAlpha * 0.48).toFixed(3)})`);
        sVig.addColorStop(1, `rgba(142, 24, 28, ${sanAlpha.toFixed(3)})`);
        ctx.fillStyle = sVig;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // =========================================================================
    // 4. FILM GRAIN — Cached offscreen noise tile (alpha 0.03–0.05, zero allocation)
    // =========================================================================
    const grainCfg = VISUAL_CONFIG.filmGrain;
    if (grainCfg.enabled) {
      const grainAlpha = Math.min(
        0.16,
        grainCfg.alpha + lowSanitySeverity * grainCfg.lowSanityExtraAlpha
      );
      if (grainAlpha > 0.004) {
        if (!this.grainPattern) {
          this.grainPattern = ctx.createPattern(this.grainCanvas, 'repeat');
        }
        if (this.grainPattern) {
          // Shift cached tile origin deterministically at ~12 Hz so grain feels subtly alive
          const tick = Math.floor(this.time * grainCfg.stepHz);
          const ox = (tick * 47) % this.grainCanvas.width;
          const oy = (tick * 83) % this.grainCanvas.height;

          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = grainAlpha;
          ctx.translate(-ox, -oy);
          ctx.fillStyle = this.grainPattern;
          ctx.fillRect(ox, oy, w + this.grainCanvas.width, h + this.grainCanvas.height);
          ctx.restore();
        }
      }
    }
  }
}
